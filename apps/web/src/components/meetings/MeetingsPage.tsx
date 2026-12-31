import { useMemo, useState, type FormEvent } from "react";
import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon, VideoIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { NO_LEAD_FILTERS } from "@/components/pipeline/leadFilters";
import { useChangeStage } from "@/components/pipeline/useLiveAccounts";
import { useLeadsPage } from "@/components/pipeline/useLeadsPage";
import type { Account } from "@/components/pipeline/types";
import { toast } from "@/components/ui/toast";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";

interface CalendarEvent { id: string; accountId?: string; title: string; start: string; link?: string | null; kind: "demo" | "meeting"; sample?: boolean }
interface LocalEvent extends CalendarEvent { sample: true }
const PAGE_FILTERS = NO_LEAD_FILTERS;
const DAYS = 7;
const nowInIst = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const dateAt = (date: string, offset: number) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + offset); return value.toISOString().slice(0, 10); };
const dayLabel = (date: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00+05:30`));
const mondayOf = (date: string) => dateAt(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % DAYS));
const dateTimeInput = (iso: string) => { const date = new Date(iso); const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date); const get = (key: string) => parts.find((part) => part.type === key)?.value ?? "00"; return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`; };
const fromDateTimeInput = (value: string) => new Date(`${value}:00+05:30`).toISOString();
const eventTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const eventDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

function calendarUrl(event: CalendarEvent) {
  const start = new Date(event.start);
  const finish = new Date(start.getTime() + 45 * 60_000);
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: event.title, dates: `${stamp(start)}/${stamp(finish)}`, details: event.link ?? "" })}`;
}

function EventActions({ event }: { event: CalendarEvent }) {
  return <div className="flex flex-wrap gap-2">{event.link && <Button asChild size="sm"><a href={event.link} target="_blank" rel="noreferrer"><VideoIcon />Join {event.kind}</a></Button>}<Button asChild variant="outline" size="sm"><a href={calendarUrl(event)} target="_blank" rel="noreferrer"><CalendarDaysIcon />Google Calendar</a></Button></div>;
}

function EventList({ events, accounts }: { events: CalendarEvent[]; accounts: Account[] }) {
  if (!events.length) return <p className="pt-3 text-sm text-muted-foreground">No meetings this week.</p>;
  return <div className="divide-y divide-border">{events.map((event) => { const account = event.accountId ? accounts.find((row) => row.account_id === event.accountId) : undefined; return <article className="flex flex-wrap items-center justify-between gap-4 py-3" key={event.id}><div className="flex min-w-0 items-start gap-3"><span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary">{event.kind === "demo" ? <VideoIcon className="size-4" /> : <CalendarDaysIcon className="size-4" />}</span><div className="min-w-0"><p className="truncate text-sm font-semibold">{event.title}</p><p className="text-xs text-muted-foreground">{dayLabel(eventDay(event.start))} · {eventTime(event.start)} IST{account ? ` · ${account.name}` : ""}</p>{event.sample && <p className="mt-1 text-xs text-amber-700">Sample data · TODO(api)</p>}</div></div><EventActions event={event} /></article>; })}</div>;
}

export function MeetingsPage() {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const queryClient = useQueryClient();
  const sample = isSampleMode();
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(nowInIst());
  const [agenda, setAgenda] = useState(false);
  const [localEvents, setLocalEvents] = useState<LocalEvent[]>([]);
  const accountsQuery = useLeadsPage(workspace, PAGE_FILTERS, 1, 200);
  const accounts = accountsQuery.accounts ?? [];
  const kind = params.get("new");
  const isDemo = kind === "demo";
  const initialAccount = accounts.find((account) => account.account_id === params.get("lead"));
  const scheduledDemos = accounts.filter((account) => account.stage === 5 && account.demo_scheduled_at).map((account): CalendarEvent => ({ id: `demo-${account.account_id}`, accountId: account.account_id, title: `${account.name} · demo`, start: account.demo_scheduled_at!, link: account.demo_link, kind: "demo", sample }));
  const events = useMemo(() => [...scheduledDemos, ...localEvents], [accounts, localEvents, sample]);
  const monday = mondayOf(date);
  const week = Array.from({ length: DAYS }, (_, index) => dateAt(monday, index));
  const visible = events.filter((event) => week.includes(eventDay(event.start))).sort((left, right) => left.start.localeCompare(right.start));
  const hours = [...new Set([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, ...visible.map((event) => Number(eventTime(event.start).slice(0, 2)))])].sort((left, right) => left - right);
  const nextEvent = events.filter((event) => new Date(event.start).getTime() >= Date.now()).sort((left, right) => left.start.localeCompare(right.start))[0];
  const changeStage = useChangeStage();
  const newDemoAccounts = accounts.filter((account) => account.stage >= 1 && account.stage < 5);
  const createLocalEvent = (event: LocalEvent) => setLocalEvents((current) => [...current, event]);

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    const form = new FormData(formEvent.currentTarget);
    const titleValue = String(form.get("title") ?? "").trim();
    const startValue = String(form.get("start") ?? "");
    const linkValue = String(form.get("link") ?? "").trim() || null;
    if (!startValue) return;
    const start = fromDateTimeInput(startValue);
    if (isDemo && !sample) {
      const account = accounts.find((row) => row.account_id === titleValue);
      if (!account) return;
      try {
        await changeStage.mutateAsync({ account, stage: 5, details: { demo_scheduled_at: start, ...(linkValue ? { demo_link: linkValue } : {}) } });
        await queryClient.invalidateQueries({ queryKey: queryKeys.accounts(user.uid, workspace) });
        toast.success(`Demo scheduled · ${account.name}`);
      } catch {
        toast.error("The demo could not be scheduled. Refresh and try again.");
        return;
      }
    } else {
      const account = isDemo ? accounts.find((row) => row.account_id === titleValue) : undefined;
      const title = isDemo ? `${account?.name ?? "Demo"} · demo` : titleValue;
      createLocalEvent({ id: `sample-${Date.now()}`, accountId: account?.account_id, title, start, link: linkValue, kind: isDemo ? "demo" : "meeting", sample: true });
      toast.success(isDemo ? "Sample demo added for this session." : "Sample meeting added for this session.");
    }
    setDate(eventDay(start));
    setParams({});
  };

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">AIVI {WORKSPACE_LABELS[workspace].productName} · Calendar</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Meetings</h1><p className="mt-1 text-sm text-muted-foreground">Your {WORKSPACE_LABELS[workspace].accountNoun.toLowerCase()} conversations and scheduled demos · Asia/Kolkata</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setParams({ new: "demo" })}><VideoIcon />New demo</Button><Button onClick={() => setParams({ new: "meeting" })}><PlusIcon />New meeting</Button></div></header>
    {(sample || kind === "meeting") && <Badge variant="amber">Sample data · meeting schedules are session-only (TODO(api))</Badge>}
    {kind && <form key={`${kind}-${params.get("lead") ?? ""}`} className="space-y-4 rounded-2xl border border-border bg-card p-5" onSubmit={(event) => void submit(event)}><div><h2 className="font-semibold">{isDemo ? "Schedule demo" : "New meeting"} · 45 minutes</h2><p className="mt-1 text-sm text-muted-foreground">{isDemo && !sample ? "Scheduling moves the selected lead to Scheduled Demo." : "This preview is kept in this session; meeting API support is TODO(api)."}</p></div><div className="grid gap-3 md:grid-cols-3">{isDemo ? <label className="space-y-1 text-xs font-medium text-muted-foreground">{WORKSPACE_LABELS[workspace].accountNoun}<select className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground" required name="title" aria-label={WORKSPACE_LABELS[workspace].accountNoun} defaultValue={initialAccount && initialAccount.stage < 5 ? initialAccount.account_id : ""}><option value="">Choose an account</option>{newDemoAccounts.map((account) => <option value={account.account_id} key={account.account_id}>{account.name} · {account.city ?? "Location not listed"}</option>)}</select></label> : <label className="space-y-1 text-xs font-medium text-muted-foreground">Title<Input name="title" required minLength={2} placeholder="Meeting title" aria-label="Title" /></label>}<label className="space-y-1 text-xs font-medium text-muted-foreground">Start time in IST<Input required type="datetime-local" name="start" aria-label="Start time in IST" min={`${nowInIst()}T00:00`} defaultValue={dateTimeInput(`${date}T10:00:00+05:30`)} /></label><label className="space-y-1 text-xs font-medium text-muted-foreground">Video link<Input name="link" type="url" pattern="https://.+" placeholder="https://…" aria-label="Video link" /></label></div><div className="flex flex-wrap items-center gap-2"><Button type="submit" disabled={changeStage.isPending || (isDemo && newDemoAccounts.length === 0)}>{changeStage.isPending ? "Scheduling…" : "Schedule"}</Button><Button type="button" variant="outline" onClick={() => setParams({})}>Cancel</Button>{isDemo && !sample && newDemoAccounts.length === 0 && <p className="text-xs text-muted-foreground">No eligible accounts are available for a new demo.</p>}</div></form>}
    <Card className="flex flex-wrap items-center justify-between gap-4 p-5"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary"><VideoIcon className="size-5" /></span><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Next meeting</p><p className="mt-1 font-semibold">{nextEvent?.title ?? "No upcoming meetings"}</p>{nextEvent && <p className="mt-1 text-sm text-muted-foreground">{dayLabel(eventDay(nextEvent.start))} · {eventTime(nextEvent.start)} IST</p>}</div></div>{nextEvent ? <EventActions event={nextEvent} /> : <Button variant="outline" onClick={() => setParams({ new: "meeting" })}>Schedule meeting</Button>}</Card>
    {accountsQuery.error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">Account schedule data could not load.</p>}
    <section className="overflow-hidden rounded-2xl border border-border bg-card"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4"><div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={() => setDate(nowInIst())}>Today</Button><Button size="icon" variant="outline" aria-label="Previous week" onClick={() => setDate(dateAt(date, -7))}><ChevronLeftIcon /></Button><Button size="icon" variant="outline" aria-label="Next week" onClick={() => setDate(dateAt(date, 7))}><ChevronRightIcon /></Button><Input className="w-auto" aria-label="Go to date" type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} /></div><div className="flex gap-2"><Button size="sm" variant={!agenda ? "default" : "outline"} aria-pressed={!agenda} onClick={() => setAgenda(false)}>Week</Button><Button size="sm" variant={agenda ? "default" : "outline"} aria-pressed={agenda} onClick={() => setAgenda(true)}>Agenda</Button></div></header>
      {!agenda && <div className="max-h-[510px] overflow-auto"><table className="w-full min-w-[930px] table-fixed text-xs"><thead className="sticky top-0 z-10"><tr><th className="w-16 bg-muted p-3">IST</th>{week.map((day) => <th key={day} className={`bg-muted p-3 ${day === nowInIst() ? "text-primary" : ""}`}>{dayLabel(day)}</th>)}</tr></thead><tbody>{hours.map((hour) => <tr key={hour}><th className="align-top py-3 font-medium text-muted-foreground">{String(hour).padStart(2, "0")}:00</th>{week.map((day) => <td key={day} className={`h-20 border border-border p-1 align-top ${day === nowInIst() ? "bg-primary/5" : ""}`}>{visible.filter((event) => eventDay(event.start) === day && Number(eventTime(event.start).slice(0, 2)) === hour).map((event) => <button type="button" key={event.id} onClick={() => setAgenda(true)} className="mb-1 block w-full rounded-lg border border-primary/20 bg-secondary p-2 text-left hover:border-primary/50"><span className="block font-medium text-primary">{eventTime(event.start)}</span><span className="line-clamp-2">{event.title}</span></button>)}</td>)}</tr>)}</tbody></table></div>}
      <div className="p-5"><h2 className="border-b border-border pb-3 font-semibold">Agenda · {dayLabel(monday)} – {dayLabel(week.at(-1) ?? monday)}</h2><EventList events={visible} accounts={accounts} /></div>
    </section>
    {sample && <p className="text-xs text-muted-foreground">Demo times come from sample account records. New meeting actions are stored only for this session · TODO(api).</p>}
  </div>;
}
