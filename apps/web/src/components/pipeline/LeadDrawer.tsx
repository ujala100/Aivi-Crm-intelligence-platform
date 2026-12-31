import { useState, type SubmitEvent } from "react";
import { PhoneCallIcon, XIcon } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { formatDate, formatInr, formatPhone, formatPlan } from "./format";
import { STAGE_STYLES } from "./stageStyles";
import { STAGES, type Workspace } from "@aivi/shared";
import { useApiClient, ApiError } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import { isSampleMode } from "./dataMode";
import type { Account } from "./types";

interface CallRow { id: string; channel?: string; outcome?: string; notes?: string | null; contact_name?: string | null; duration_sec?: number; created_at?: string }
interface ActivityRow { id: string; action?: string; action_type?: string; created_at?: string; details?: unknown }
interface AccountDetail { account: Account; recentCalls: CallRow[]; recentActivity: ActivityRow[] }
type DrawerTab = "overview" | "contacts" | "calls" | "activity";

export function LeadDrawer({ account, workspace, onClose }: { account: Account | null; workspace: Workspace; onClose: () => void }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const { user } = useSignedInSession();
  const sample = isSampleMode();
  const [tab, setTab] = useState<DrawerTab>("overview");
  const [logOpen, setLogOpen] = useState(false);
  const [outcome, setOutcome] = useState("connected");
  const [notes, setNotes] = useState("");
  const detail = useQuery({
    queryKey: queryKeys.account(user.uid, workspace, account?.account_id ?? ""),
    queryFn: async ({ signal }) => (await api.get<AccountDetail>(`/accounts/${account!.account_id}`, { query: { workspace }, signal })).data,
    enabled: Boolean(account && !sample)
  });
  const current = detail.data?.account ?? account;
  const calls = detail.data?.recentCalls ?? [];
  const activity = detail.data?.recentActivity ?? [];
  const logCall = useMutation({
    mutationFn: () => api.post(`/accounts/${current!.account_id}/calls`, {
      contact_name: current?.primary_contact_name ?? undefined,
      phone_dialed: current?.primary_phone ?? undefined,
      direction: "outbound", channel: "call", outcome, duration_sec: 0, notes: notes.trim() || undefined
    }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.account(user.uid, workspace, current!.account_id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.accounts(user.uid, workspace) })
      ]);
      toast.success("Call logged."); setLogOpen(false); setNotes("");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "The call could not be logged.")
  });
  const save = (event: SubmitEvent<HTMLFormElement>) => { event.preventDefault(); if (!sample) logCall.mutate(); };
  if (!account || !current) return null;
  const location = [current.city, current.state_region].filter(Boolean).join(", ") || "Location not listed";
  const stageLabel = STAGES[current.stage]?.labels[workspace] ?? "Unknown stage";

  return <>
    <div className="fixed inset-0 z-40 bg-foreground/25 backdrop-blur-[2px]" onClick={onClose} />
    <aside role="dialog" aria-modal="true" aria-label={`${current.name} details`} className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-border bg-card text-card-foreground shadow-2xl">
      <header className="flex items-start justify-between gap-4 border-b border-border p-5">
        <div className="min-w-0"><h2 className="truncate text-xl font-semibold">{current.name}</h2><p className="mt-1 text-sm text-muted-foreground">{location}</p><div className="mt-2 flex flex-wrap items-center gap-2"><Badge variant={STAGE_STYLES[current.stage].badge}>{stageLabel}</Badge><span className="text-xs text-muted-foreground">{current.assigned_rep_uid ? current.assigned_rep_uid === user.uid ? "You" : "Assigned rep" : "Unassigned"}</span></div></div>
        <div className="flex shrink-0 items-center gap-2"><Button size="sm" onClick={() => setLogOpen(true)}><PhoneCallIcon className="size-3.5" />Log call</Button><Button variant="ghost" size="icon" aria-label="Close drawer" onClick={onClose}><XIcon /></Button></div>
      </header>
      <nav role="tablist" aria-label="Lead details" className="flex gap-1 overflow-x-auto border-b border-border px-4 py-2">{([ ["overview", "Overview"], ["contacts", "Contacts"], ["calls", "Call history"], ["activity", "Activity"] ] as const).map(([id, label]) => <Button key={id} role="tab" aria-selected={tab === id} size="sm" variant={tab === id ? "secondary" : "ghost"} onClick={() => setTab(id)}>{label}</Button>)}</nav>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        {sample && <Badge variant="amber">Sample data · recent call and activity history TODO(api)</Badge>}
        {detail.isError && !sample && <p role="alert" className="text-sm text-destructive">{detail.error instanceof Error ? detail.error.message : "Lead details could not load."}</p>}
        {detail.isLoading && !sample ? <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-muted" /> : <>
          {tab === "overview" && <div className="grid gap-3 sm:grid-cols-2">{[
            ["Deal value", formatInr(Number(current.deal_value_inr))], ["Plan", formatPlan(workspace, current.pricing_slab)],
            ["Channel partner", current.channel_partner || "Not listed"], ["Next callback", current.next_callback_at ? formatDate(current.next_callback_at) : "Not scheduled"],
            ["Contact", current.primary_contact_name ?? "Not listed"], ["Phone", formatPhone(current.primary_phone)],
            ["Email", current.primary_email ?? "Not listed"], ["Website", current.website_domain ?? current.website_url ?? "Not listed"]
          ].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-background p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm font-medium">{value}</p></div>)}</div>}
          {tab === "contacts" && <section className="space-y-3"><h3 className="font-semibold">Primary contact</h3>{current.primary_contact_name || current.primary_email || current.primary_phone ? <div className="rounded-xl border border-border bg-background p-4"><p className="font-medium">{current.primary_contact_name ?? "Contact"}</p><p className="text-sm text-muted-foreground">{current.primary_contact_role ?? "Role not listed"}</p><p className="mt-2 text-sm">{current.primary_email ?? "Email not listed"}</p><p className="text-sm">{formatPhone(current.primary_phone)}</p></div> : <p className="text-sm text-muted-foreground">No contact details are saved.</p>}<p className="text-xs text-muted-foreground">Additional contact management · TODO(api)</p></section>}
          {tab === "calls" && <section className="space-y-3"><h3 className="font-semibold">Call history</h3>{calls.length ? calls.map((call) => <article key={call.id} className="rounded-xl border border-border bg-background p-4"><div className="flex justify-between gap-3"><p className="font-medium">{call.outcome ?? call.channel ?? "Call"}</p><time className="text-xs text-muted-foreground">{call.created_at ? formatDate(call.created_at) : "Date unavailable"}</time></div><p className="mt-1 text-sm text-muted-foreground">{call.contact_name ?? "Contact not listed"}{call.duration_sec ? ` · ${Math.floor(call.duration_sec / 60)}m ${call.duration_sec % 60}s` : ""}</p><p className="mt-2 text-sm">{call.notes ?? "No notes recorded."}</p></article>) : <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">{sample ? "Sample data · no call history loaded (TODO(api))" : detail.isError ? "Call history could not load." : "No calls logged yet."}</p>}</section>}
          {tab === "activity" && <section className="space-y-3"><h3 className="font-semibold">Recent activity</h3>{activity.length ? activity.map((item) => <article key={item.id} className="rounded-xl border border-border bg-background p-4"><p className="font-medium">{item.action ?? item.action_type ?? "Account updated"}</p><time className="text-xs text-muted-foreground">{item.created_at ? formatDate(item.created_at) : "Date unavailable"}</time></article>) : <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">{sample ? "Sample data · activity history TODO(api)" : "No recent activity available."}</p>}</section>}
        </>}
      </div>
    </aside>
    <Dialog open={logOpen} onOpenChange={setLogOpen}><DialogContent><DialogHeader><DialogTitle>Log call</DialogTitle><DialogDescription>{current.name} · {current.primary_contact_name ?? "Contact not listed"}</DialogDescription></DialogHeader>{sample && <Badge variant="amber">Sample data · calls are not saved</Badge>}<form onSubmit={save} className="space-y-4"><label className="block space-y-1 text-sm font-medium">Outcome<Input required value={outcome} onChange={(event) => setOutcome(event.target.value)} /></label><label className="block space-y-1 text-sm font-medium">Notes<textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={4000} className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" /></label><DialogFooter><Button type="button" variant="outline" onClick={() => setLogOpen(false)}>Cancel</Button><Button type="submit" disabled={sample || logCall.isPending}>{logCall.isPending ? "Saving…" : "Save call"}</Button></DialogFooter></form></DialogContent></Dialog>
  </>;
}
