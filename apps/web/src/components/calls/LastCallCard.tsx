import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "@/lib/apiClient";
import type { Account } from "@/components/pipeline/types";

interface CallRecord { id: string | number; channel: string; outcome: string; notes: string | null; created_at: string; }
interface CallsResponse { calls: CallRecord[]; }

export function LastCallCard({ account }: { account: Account }) {
  const api = useApiClient();
  const query = useQuery({ queryKey: ["account-calls", account.account_id], queryFn: async ({ signal }) => (await api.get<CallsResponse>(`/accounts/${account.account_id}/calls`, { signal })).data });
  const lastCall = query.data?.calls[0];
  return <section className="rounded-2xl border border-border/60 bg-background/50 p-4" aria-label="Last call">
    <h3 className="text-sm font-semibold">Last call</h3>
    {query.isPending ? <p className="mt-2 text-sm text-muted-foreground">Loading call history…</p> : query.isError ? <p className="mt-2 text-sm text-muted-foreground">Call history is unavailable.</p> : lastCall ? <div className="mt-2"><p className="text-sm font-medium capitalize">{lastCall.outcome.replaceAll("_", " ")} · {lastCall.channel}</p><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{lastCall.notes || "No notes recorded."}</p><time className="mt-2 block text-xs text-muted-foreground" dateTime={lastCall.created_at}>{new Date(lastCall.created_at).toLocaleString()}</time></div> : <p className="mt-2 text-sm text-muted-foreground">No calls logged yet.</p>}
  </section>;
}
