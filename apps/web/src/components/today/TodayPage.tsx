import { useState, type SubmitEvent } from "react";
import type { Workspace } from "@aivi/shared";
import { ArrowRightIcon, CalendarClockIcon, PhoneCallIcon } from "lucide-react";
import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { ApiError, useApiClient } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import { formatDate } from "@/components/pipeline/format";
import { isStalled } from "@/components/pipeline/filters";
import { DialButton } from "@/components/pipeline/DialButton";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { NO_LEAD_FILTERS } from "@/components/pipeline/leadFilters";
import { useLeadsPage } from "@/components/pipeline/useLeadsPage";
import { useAccountPage } from "@/components/pipeline/useLiveAccounts";
import { useSampleAccounts } from "@/components/pipeline/useSampleAccounts";
import type { Account } from "@/components/pipeline/types";

type QueueTab = "overdue" | "today" | "upcoming" | "stalled";
const queueLabels: Record<QueueTab, string> = { overdue: "Overdue", today: "Due today", upcoming: "Upcoming", stalled: "Stalled 7+ days" };
const panel = "rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm";

function greeting(hour: number) {
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function QueueCard({ account, overdue, workspace, onLog }: { account: Account; overdue: boolean; workspace: Workspace; onLog: (account: Account) => void }) {
  const location = [account.city, account.state_region].filter(Boolean).join(", ");
  return <article className="grid gap-3 rounded-xl border border-border bg-background p-4 sm:grid-cols-[1fr_auto] sm:items-center">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2"><Badge variant={overdue ? "red" : "blue"}>{overdue ? "Overdue" : "Callback"}</Badge>
        {account.next_callback_at && <time className="text-xs text-muted-foreground" dateTime={account.next_callback_at}>{formatDate(account.next_callback_at)}</time>}
        {account.stage_key && <span className="text-xs text-muted-foreground">{account.city ? `${location} · ` : ""}{account.stage_key.replaceAll("_", " ")}</span>}
      </div>
      <h3 className="mt-2 truncate text-sm font-semibold">{account.name}</h3>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{account.primary_contact_name ?? "Contact not listed"}{account.primary_contact_role ? ` · ${account.primary_contact_role}` : ""}</p>
      <p className="mt-1 text-xs text-muted-foreground">{WORKSPACE_LABELS[workspace].accountNoun}{location ? ` · ${location}` : ""}</p>
    </div>
    <div className="flex items-center gap-2">
      <DialButton name={account.name} phone={account.primary_phone} />
      <Button size="sm" onClick={() => onLog(account)}><PhoneCallIcon className="size-3.5" />Log call</Button>
    </div>
  </article>;
}

export function TodayPage() {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const sampleMode = isSampleMode();
  const [tab, setTab] = useState<QueueTab>("overdue");
  const [loggingAccount, setLoggingAccount] = useState<Account | null>(null);
  const [outcome, setOutcome] = useState("connected");
  const [notes, setNotes] = useState("");
  const now = new Date();
  const istHour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }).format(now));
  const dateLine = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const overdue = useLeadsPage(workspace, { ...NO_LEAD_FILTERS, callback: "overdue" }, 1, 30);
  const dueToday = useLeadsPage(workspace, { ...NO_LEAD_FILTERS, callback: "today" }, 1, 30);
  const upcoming = useLeadsPage(workspace, { ...NO_LEAD_FILTERS, callback: "upcoming" }, 1, 30);
  const sample = useSampleAccounts(workspace, { enabled: sampleMode });
  const stalledQuery = useAccountPage(workspace, { rotting: "true", sort: "last_activity_desc", page: 1, limit: 30 }, !sampleMode);
  const stalledAccounts = sampleMode
    ? sample.data?.accounts.filter((account) => isStalled(account, now))
    : stalledQuery.accounts;
  const queues: Record<Exclude<QueueTab, "stalled">, Account[] | undefined> = {
    overdue: overdue.accounts,
    today: dueToday.accounts,
    upcoming: upcoming.accounts
  };
  const counts: Record<QueueTab, number | undefined> = {
    overdue: overdue.total,
    today: dueToday.total,
    upcoming: upcoming.total,
    stalled: sampleMode ? stalledAccounts?.length : stalledQuery.total
  };
  const activeAccounts = tab === "stalled" ? stalledAccounts : queues[tab];
  const loading = tab === "stalled" ? !stalledAccounts && !stalledQuery.isError :
    tab === "overdue" ? overdue.accounts === undefined : tab === "today" ? dueToday.accounts === undefined : upcoming.accounts === undefined;
  const error = tab === "stalled" ? (stalledQuery.error instanceof ApiError ? stalledQuery.error.message : undefined) :
    tab === "overdue" ? overdue.error : tab === "today" ? dueToday.error : upcoming.error;

  const saveCall = useMutation({
    mutationFn: async () => {
      if (!loggingAccount) throw new Error("Choose a lead before logging a call.");
      return api.post(`/accounts/${loggingAccount.account_id}/calls`, {
        contact_name: loggingAccount.primary_contact_name ?? undefined,
        phone_dialed: loggingAccount.primary_phone ?? undefined,
        direction: "outbound",
        channel: "call",
        outcome,
        duration_sec: 0,
        notes: notes.trim() || undefined
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.accounts(user.uid, workspace) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.analyticsSummary(user.uid, workspace) })
      ]);
      toast.success("Call logged.");
      setLoggingAccount(null);
      setNotes("");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "The call could not be logged.")
  });

  const submitCall = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sampleMode) return;
    saveCall.mutate();
  };
  const activeCount = (overdue.total ?? 0) + (dueToday.total ?? 0) + (upcoming.total ?? 0);
  const firstName = user.fullName.trim().split(/\s+/)[0] || "there";
  const nextAccount = dueToday.accounts?.[0] ?? overdue.accounts?.[0] ?? upcoming.accounts?.[0];

  return <div className="space-y-5 pb-8">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">AIVI {WORKSPACE_LABELS[workspace].productName} · Daily call queue</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{greeting(istHour)}, {firstName}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{dateLine} · {activeCount} callbacks and tasks in your queue</p>
        <p className="mt-2 text-sm text-muted-foreground">{overdue.total ?? "—"} callbacks overdue, {dueToday.total ?? "—"} due by tonight. Start with the overdue follow-ups below.</p>
      </div>
      {sampleMode && <Badge variant="amber">Sample data · call logs are not saved in sample mode</Badge>}
    </header>

    <section className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <Card className={`${panel} space-y-4`}>
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted-foreground">Next callback</p><h2 className="mt-1 text-xl font-semibold">{nextAccount?.name ?? "Queue is clear"}</h2><p className="mt-1 text-sm text-muted-foreground">{nextAccount?.primary_contact_name ?? "No callback is waiting."}</p></div><CalendarClockIcon className="size-5 text-primary" /></div>
        {nextAccount && <><p className="text-sm text-muted-foreground">{nextAccount.next_callback_at ? formatDate(nextAccount.next_callback_at) : "No date"} · {WORKSPACE_LABELS[workspace].accountNoun}</p><div className="flex flex-wrap gap-2"><Button onClick={() => setLoggingAccount(nextAccount)}><PhoneCallIcon className="size-4" />Log callback</Button><Button asChild variant="outline"><Link to="../leads">Open lead list <ArrowRightIcon className="size-3.5" /></Link></Button></div></>}
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Card className={`${panel} col-span-2`}><div className="flex items-center justify-between"><div><p className="text-sm font-medium">Today’s call target</p><p className="mt-1 text-xs text-muted-foreground">Sample values · TODO(api): team call target</p></div></div><p className="mt-3 text-2xl font-semibold tabular-nums">4 of 225 calls logged</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full w-[8%] rounded-full bg-primary" /></div></Card>
        <Card className={panel}><p className="text-xs text-muted-foreground">Overdue</p><p className="mt-2 text-3xl font-semibold tabular-nums text-destructive">{overdue.total ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">Needs a call</p></Card>
        <Card className={panel}><p className="text-xs text-muted-foreground">Stalled 7+ days</p><p className="mt-2 text-3xl font-semibold tabular-nums">{counts.stalled ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">Needs re-engagement</p></Card>
      </div>
    </section>

    <section className={`${panel} space-y-4`}>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Callbacks &amp; tasks</h2><p className="mt-1 text-xs text-muted-foreground">Prioritized using current workspace callback dates.</p></div><div className="flex flex-wrap gap-2" role="tablist" aria-label="Callback queues">{(Object.keys(queueLabels) as QueueTab[]).map((key) => <Button key={key} role="tab" aria-selected={tab === key} size="sm" variant={tab === key ? "default" : "outline"} onClick={() => setTab(key)}>{queueLabels[key]} <span className="ml-1 tabular-nums">{counts[key] ?? "—"}</span></Button>)}</div></div>
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {loading ? <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-muted" /> : activeAccounts?.length ? <div className="grid gap-3 md:grid-cols-2">{activeAccounts.slice(0, 6).map((account) => <QueueCard key={account.account_id} account={account} overdue={tab === "overdue"} workspace={workspace} onLog={setLoggingAccount} />)}</div> : !error && <div className="rounded-xl bg-muted/60 p-6 text-center"><p className="font-medium">All caught up</p><p className="mt-1 text-sm text-muted-foreground">There are no {queueLabels[tab].toLowerCase()} in this queue.</p></div>}
      {activeAccounts && activeAccounts.length > 6 && <Button asChild variant="outline"><Link to="../leads">View all {WORKSPACE_LABELS[workspace].accountNoun.toLowerCase()}s</Link></Button>}
    </section>

    <section className={`${panel} space-y-3`}>
      <div className="flex items-center justify-between"><div><h2 className="text-lg font-semibold">Next up</h2><p className="mt-1 text-xs text-muted-foreground">{upcoming.total ?? "—"} future callbacks in this workspace</p></div><Button variant="outline" onClick={() => setTab("upcoming")}>Show upcoming</Button></div>
      {(upcoming.accounts ?? []).slice(0, 3).map((account) => <QueueCard key={account.account_id} account={account} overdue={false} workspace={workspace} onLog={setLoggingAccount} />)}
      {upcoming.accounts?.length === 0 && <p className="rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">No upcoming callbacks are scheduled.</p>}
    </section>

    <Dialog open={loggingAccount !== null} onOpenChange={(open) => { if (!open) { setLoggingAccount(null); setNotes(""); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Log call</DialogTitle><DialogDescription>{loggingAccount?.name ?? "Select a lead"} · {loggingAccount?.primary_contact_name ?? "Contact not listed"}</DialogDescription></DialogHeader>
        {sampleMode && <Badge variant="amber">Sample data · TODO(api): call logs are not saved</Badge>}
        <form onSubmit={submitCall} className="space-y-4">
          <label className="block space-y-1 text-sm font-medium">Outcome<Input required value={outcome} onChange={(event) => setOutcome(event.target.value)} placeholder="Connected, voicemail, no answer…" /></label>
          <label className="block space-y-1 text-sm font-medium">Notes<textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={4000} placeholder="Add a short call note" className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40" /></label>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setLoggingAccount(null)}>Cancel</Button><Button type="submit" disabled={sampleMode || saveCall.isPending}>{saveCall.isPending ? "Saving…" : "Save call"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
