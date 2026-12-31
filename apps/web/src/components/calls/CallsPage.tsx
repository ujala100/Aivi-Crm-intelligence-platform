import { useMemo, useState } from "react";
import { CalendarDaysIcon, ListFilterIcon, PhoneCallIcon, SearchIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { NO_LEAD_FILTERS } from "@/components/pipeline/leadFilters";
import { useLeadsPage } from "@/components/pipeline/useLeadsPage";
import type { Account } from "@/components/pipeline/types";
import { queryKeys } from "@/lib/queryKeys";
import { useApiClient } from "@/lib/apiClient";
import { useSignedInSession } from "@/lib/session";
import { LastCallCard, type CallLogRow } from "./LastCallCard";
import { LogCallSheet } from "./LogCallSheet";

const FILTERS = NO_LEAD_FILTERS;
const PAGE_SIZE = 200;
const PERIODS = [1, 7, 30, 90] as const;
const dateLabel = (value?: string) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Date unavailable";

export function CallsPage() {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const api = useApiClient();
  const sample = isSampleMode();
  const [period, setPeriod] = useState<number>(30);
  const [search, setSearch] = useState("");
  const [outcome, setOutcome] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [logOpen, setLogOpen] = useState(false);
  const page = useLeadsPage(workspace, FILTERS, 1, PAGE_SIZE);
  const accounts = page.accounts ?? [];
  const selected = accounts.find((account) => account.account_id === selectedId) ?? accounts[0] ?? null;
  const callsQuery = useQuery({
    queryKey: selected ? queryKeys.accountCalls(user.uid, workspace, selected.account_id) : ["calls", user.uid, workspace, "none"],
    queryFn: async ({ signal }) => (await api.get<{ calls: CallLogRow[] }>(`/accounts/${selected!.account_id}/calls`, { query: { workspace }, signal })).data.calls,
    enabled: Boolean(selected && !sample)
  });
  const accountMap = useMemo(() => new Map(accounts.map((account) => [account.account_id, account])), [accounts]);
  const cutoff = Date.now() - period * 86_400_000;
  const allCalls = (callsQuery.data ?? []).filter((call) => !call.created_at || new Date(call.created_at).valueOf() >= cutoff);
  const rows = allCalls.filter((call) => {
    const account = accountMap.get(call.account_id);
    return (!outcome || call.outcome === outcome) && [account?.name, call.contact_name, call.rep_uid, call.notes, call.outcome, call.channel].join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  });
  const connected = allCalls.filter((call) => /connected|demo agreed/i.test(call.outcome ?? "")).length;
  const outcomes = [...new Set((callsQuery.data ?? []).map((call) => call.outcome).filter((value): value is string => Boolean(value)))];
  const repName = (uid?: string) => uid === user.uid ? "You" : uid ? "Assigned rep" : "Rep unavailable";
  const latest = rows[0] ?? null;

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">AIVI {WORKSPACE_LABELS[workspace].productName} · Activity</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Call log</h1><p className="mt-1 text-sm text-muted-foreground">Review conversations and follow-up actions for your {WORKSPACE_LABELS[workspace].accountNoun.toLowerCase()}s.</p></div><div className="flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor="call-period">Call period</label><select id="call-period" aria-label="Call period" className="h-10 rounded-xl border border-border bg-card px-3 text-sm" value={period} onChange={(event) => setPeriod(Number(event.target.value))}>{PERIODS.map((days) => <option key={days} value={days}>{days === 1 ? "Today" : `Last ${days} days`}</option>)}</select><Button onClick={() => setLogOpen(true)} disabled={!selected}><PhoneCallIcon className="size-4" />Log call</Button></div></header>
    {sample && <Badge variant="amber">Sample data · call history is not available in sample mode (TODO(api))</Badge>}
    <Card className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><label htmlFor="call-account" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Account</label><select id="call-account" aria-label="Call history account" className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm" value={selected?.account_id ?? ""} onChange={(event) => setSelectedId(event.target.value)}><option value="" disabled>{page.isSample ? "Choose a sample account" : "Choose an account"}</option>{accounts.map((account) => <option value={account.account_id} key={account.account_id}>{account.name} · {[account.city, account.state_region].filter(Boolean).join(", ")}</option>)}</select><p className="mt-1 text-xs text-muted-foreground">Call history is loaded for the selected account using the existing account calls API.</p></div>{selected && <div className="rounded-xl bg-muted/60 px-4 py-2"><p className="text-xs text-muted-foreground">Selected {WORKSPACE_LABELS[workspace].accountNoun.toLowerCase()}</p><p className="max-w-60 truncate text-sm font-semibold">{selected.name}</p></div>}</Card>
    <section aria-label="Call summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Calls logged", allCalls.length, "Selected period"], ["Connected", connected, allCalls.length ? `${Math.round(connected * 100 / allCalls.length)}% connection rate` : "No calls in this period"], ["No answer", allCalls.filter((call) => /no answer|missed/i.test(call.outcome ?? "")).length, "Call attempts"], ["Demos agreed", allCalls.filter((call) => /demo agreed/i.test(call.outcome ?? "")).length, "Call outcomes"]].map(([label, count, note]) => <Card key={String(label)} className="p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="my-2 text-3xl font-semibold tabular-nums">{count}</p><p className="text-xs text-muted-foreground">{note}</p></Card>)}</section>
    {latest && <section className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)]"><div><h2 className="mb-2 text-lg font-semibold">Last call</h2><LastCallCard call={latest} repName={repName(latest.rep_uid)} compact /></div><Card className="flex flex-col justify-between gap-4 p-5"><div><div className="flex items-center gap-2 text-primary"><CalendarDaysIcon className="size-4" /><p className="text-xs font-semibold uppercase tracking-wider">Follow-up reminder</p></div><h3 className="mt-3 text-lg font-semibold">{latest.next_callback_at ? dateLabel(latest.next_callback_at) : "No callback scheduled"}</h3><p className="mt-1 text-sm text-muted-foreground">{latest.notes || "Add call notes and set a callback date when logging the next conversation."}</p></div><Button variant="outline" onClick={() => setLogOpen(true)}><PhoneCallIcon className="size-4" />Log another call</Button></Card></section>}
    <section className="overflow-hidden rounded-2xl border border-border bg-card"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4"><div><h2 className="text-lg font-semibold">Call history</h2><p className="text-sm text-muted-foreground">{rows.length} {rows.length === 1 ? "call" : "calls"} · {period === 1 ? "today" : `last ${period} days`}</p></div><Badge variant="neutral"><ListFilterIcon className="mr-1 size-3.5" />{selected?.name ?? "No account selected"}</Badge></header><div className="flex flex-wrap gap-2 border-b border-border p-4"><div className="relative min-w-56 flex-1"><SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" type="search" placeholder="Find a contact, outcome or note" aria-label="Search calls" value={search} onChange={(event) => setSearch(event.target.value)} /></div><label className="sr-only" htmlFor="call-outcome">Call outcome</label><select id="call-outcome" aria-label="Call outcome" className="h-10 rounded-xl border border-border bg-background px-3 text-sm" value={outcome} onChange={(event) => setOutcome(event.target.value)}><option value="">All calls</option>{outcomes.map((value) => <option key={value}>{value}</option>)}</select></div>
      {callsQuery.isLoading && !sample ? <div aria-busy="true" className="space-y-3 p-4">{[0, 1, 2].map((item) => <div key={item} className="h-14 animate-pulse rounded-xl bg-muted" />)}</div> : callsQuery.isError ? <div role="alert" className="m-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Call history could not load. Try selecting this account again.</div> : sample ? <div className="p-8 text-center"><p className="font-medium">Sample data · no call history loaded</p><p className="mt-1 text-sm text-muted-foreground">The sample API does not provide call history yet (TODO(api)). You can preview the call logging form.</p></div> : !rows.length ? <div className="p-8 text-center"><p className="font-medium">{callsQuery.data?.length ? "No calls match those filters." : "No calls have been logged for this account."}</p><p className="mt-1 text-sm text-muted-foreground">{callsQuery.data?.length ? "Try a different search or outcome." : "Log a call to keep the team’s follow-up history current."}</p>{!callsQuery.data?.length && <Button className="mt-4" onClick={() => setLogOpen(true)}><PhoneCallIcon className="size-4" />Log first call</Button>}</div> : <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{["Date and time", "Employee", "Contact", "Outcome", "Discussion / next step", "Actions"].map((heading) => <th key={heading} className="px-4 py-3 font-medium">{heading}</th>)}</tr></thead><tbody>{rows.map((call) => <tr key={call.id} className="border-t border-border align-top"><td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{dateLabel(call.created_at)}</td><td className="px-4 py-3">{repName(call.rep_uid)}</td><td className="px-4 py-3"><p className="font-medium">{call.contact_name || selected?.name}</p><p className="text-xs text-muted-foreground">{selected?.name}</p></td><td className="px-4 py-3"><Badge variant={/connected|demo/i.test(call.outcome ?? "") ? "green" : "neutral"}>{call.outcome || call.channel || "Call"}</Badge></td><td className="max-w-sm px-4 py-3"><p className="line-clamp-3">{call.notes || "No notes recorded."}</p>{call.next_callback_at && <p className="mt-1 text-xs text-muted-foreground">Callback · {dateLabel(call.next_callback_at)}</p>}</td><td className="px-4 py-3"><Button size="sm" variant="outline" onClick={() => setLogOpen(true)}>Log call</Button></td></tr>)}</tbody></table></div>}
    </section>
    <LogCallSheet account={selected as Account | null} workspace={workspace} open={logOpen} onOpenChange={setLogOpen} onCallLogged={() => undefined} />
  </div>;
}
