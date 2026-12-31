import { CalendarDaysIcon, Clock3Icon, PhoneOffIcon, UserRoundIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface CallLogRow {
  id: string;
  account_id: string;
  rep_uid?: string;
  contact_name?: string | null;
  channel?: string;
  outcome?: string;
  duration_sec?: number;
  notes?: string | null;
  next_callback_at?: string | null;
  created_at?: string;
}

function stamp(iso?: string) {
  if (!iso) return "Date unavailable";
  const date = new Date(iso);
  return Number.isNaN(date.valueOf()) ? "Date unavailable" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export function LastCallCard({ call, repName, onViewAllCalls, compact = false }: { call: CallLogRow | null; repName: string; onViewAllCalls?: () => void; compact?: boolean }) {
  if (!call) return <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-center"><span className="mx-auto mb-2 grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground"><PhoneOffIcon className="size-5" /></span><p className="font-medium">No calls yet</p><p className="mt-1 text-sm text-muted-foreground">Log a call to start this account’s history.</p></div>;
  return <article className="space-y-3 rounded-2xl border border-border bg-card p-4">
    <header className="flex items-center justify-between gap-3"><p className="text-xs font-medium text-muted-foreground">Latest call</p><Badge variant={/connected|demo/i.test(call.outcome ?? "") ? "green" : "neutral"}>{call.outcome || call.channel || "Call"}</Badge></header>
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5 text-foreground"><UserRoundIcon className="size-3.5" />{repName} · {call.contact_name || "Contact not listed"}</span><span className="inline-flex items-center gap-1.5"><CalendarDaysIcon className="size-3.5" />{stamp(call.created_at)}</span><span className="inline-flex items-center gap-1.5"><Clock3Icon className="size-3.5" />{Math.floor((call.duration_sec ?? 0) / 60)}m {(call.duration_sec ?? 0) % 60}s</span></div>
    <div className={`rounded-xl bg-muted/70 p-3 ${compact ? "line-clamp-3" : ""}`}><p className="text-xs font-medium text-muted-foreground">Call notes</p><p className="mt-1 whitespace-pre-wrap text-sm">{call.notes || "No notes recorded."}</p></div>
    {call.next_callback_at && <p className="text-xs text-muted-foreground">Next callback · {stamp(call.next_callback_at)}</p>}
    {onViewAllCalls && <div className="flex justify-end"><Button variant="link" size="sm" onClick={onViewAllCalls}>View call history</Button></div>}
  </article>;
}
