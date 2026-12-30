import { PhoneCallIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAccounts } from "@/components/pipeline/useAccounts";
import { LeadDrawer } from "@/components/leads/LeadDrawer";
import { LogCallSheet } from "./LogCallSheet";
import type { Account } from "@/components/pipeline/types";
import { useApiClient } from "@/lib/apiClient";

const filters = ["All activity", "Connected", "Follow-up"] as const;
interface CallRecord { id: string | number; account_id: string; channel: string; outcome: string; notes: string | null; created_at: string; next_callback_at: string | null; }
interface CallsResponse { calls: CallRecord[]; }
export function CallsPage() {
  const workspace = useCurrentWorkspace();
  const { data, isError, retry, isSample } = useAccounts(workspace);
  const api = useApiClient();
  const [filter, setFilter] = useState<(typeof filters)[number]>("All activity");
  const [selected, setSelected] = useState<Account | null>(null);
  const [calling, setCalling] = useState<Account | null>(null);
  const accounts = data?.accounts.slice(0, 12) ?? [];
  const accountsById = useMemo(() => new Map(accounts.map((account) => [account.account_id, account])), [accounts]);
  const calls = useQueries({ queries: accounts.map((account) => ({ queryKey: ["account-calls", account.account_id], queryFn: async ({ signal }: { signal: AbortSignal }) => (await api.get<CallsResponse>(`/accounts/${account.account_id}/calls`, { signal })).data.calls, enabled: !isSample })) });
  const activity = useMemo(() => {
    if (isSample) return accounts.slice(0, 4).map((account, index) => ({ id: account.account_id, account, outcome: index % 2 === 0 ? "answered" : "follow_up", channel: "phone", notes: index % 2 === 0 ? "Discovery conversation" : "Scheduled follow-up", created_at: new Date(Date.now() - (index + 1) * 3_600_000).toISOString(), next_callback_at: null, sample: true }));
    return calls.flatMap((query) => query.data ?? []).map((call) => ({ ...call, account: accountsById.get(call.account_id), sample: false })).filter((call) => call.account).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [accounts, accountsById, calls, isSample]);
  const visibleActivity = activity.filter((call) => filter === "All activity" || (filter === "Connected" ? ["answered", "connected"].includes(call.outcome) : Boolean(call.next_callback_at) || ["follow_up", "no_answer", "voicemail", "busy"].includes(call.outcome)));
  const connectedCount = activity.filter((call) => ["answered", "connected"].includes(call.outcome)).length;
  const followUpCount = activity.filter((call) => Boolean(call.next_callback_at) || ["follow_up", "no_answer", "voicemail", "busy"].includes(call.outcome)).length;
  const loadingCalls = !isSample && calls.some((query) => query.isPending);
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">Calls and conversation history</p><h2 className="mt-1 text-2xl font-semibold">Calls</h2><p className="mt-1 text-sm text-muted-foreground">Review recent outreach and plan the next touchpoint.</p></header>
      {isSample && <Badge variant="amber">Sample data · TODO(api)</Badge>}
      {isError && <div role="alert" className="rounded-2xl border border-destructive/20 bg-card/60 p-5 text-sm">Call sample data could not load. <Button variant="link" onClick={() => void retry()}>Try again</Button></div>}
      <div className="grid gap-3 sm:grid-cols-3"><article className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl"><p className="text-xs text-muted-foreground">Accounts reviewed</p><p className="mt-2 text-2xl font-semibold">{accounts.length}</p></article><article className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl"><p className="text-xs text-muted-foreground">Connected</p><p className="mt-2 text-2xl font-semibold">{connectedCount}</p></article><article className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl"><p className="text-xs text-muted-foreground">Follow-up needed</p><p className="mt-2 text-2xl font-semibold">{followUpCount}</p></article></div>
      <section className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Recent activity</h3><p className="mt-1 text-sm text-muted-foreground">Call history for accounts in this workspace.</p></div><div className="flex flex-wrap gap-1 rounded-full border border-border/60 bg-background/50 p-1">{filters.map((item) => <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`rounded-full px-3 py-1.5 text-xs ${filter === item ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{item}</button>)}</div></div>
        {loadingCalls ? <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading call history…</p> : <div className="mt-4 divide-y divide-border/70">{visibleActivity.map((call) => <article key={call.id} className="flex flex-wrap items-center gap-3 py-4"><span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><PhoneCallIcon className="size-4" /></span><button type="button" className="min-w-40 flex-1 text-left" onClick={() => call.account && setSelected(call.account)}><p className="text-sm font-medium">{call.account?.name}</p><p className="mt-1 text-xs text-muted-foreground">{call.notes || `${call.channel} call`}{call.sample ? " · Sample activity" : ""}</p></button><span className="rounded-full bg-secondary px-3 py-1 text-xs capitalize text-secondary-foreground">{call.outcome.replaceAll("_", " ")}</span><time className="text-xs text-muted-foreground" dateTime={call.created_at}>{new Date(call.created_at).toLocaleString()}</time>{call.account && <Button size="sm" variant="outline" onClick={() => setCalling(call.account!)}>Log call</Button>}</article>)}</div>}
        {!loadingCalls && !visibleActivity.length && <p className="py-8 text-center text-sm text-muted-foreground">No calls match this filter.</p>}
      </section>
      <LeadDrawer account={selected} open={!!selected} onOpenChange={(open) => !open && setSelected(null)} onLogCall={(account) => { setSelected(null); setCalling(account); }} />
      <LogCallSheet account={calling} open={!!calling} onOpenChange={(open) => !open && setCalling(null)} />
    </div>
  );
}
