import { useEffect, useState, type FormEvent } from "react";
import { CalendarClockIcon, PhoneCallIcon, XIcon } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Workspace } from "@aivi/shared";
import type { Account } from "@/components/pipeline/types";
import { useApiClient, ApiError } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

const OUTCOMES = ["Connected", "No answer", "Call back", "Demo agreed", "Not interested"];

export function LogCallSheet({ account, workspace, open, onOpenChange, onCallLogged }: { account: Account | null; workspace: Workspace; open: boolean; onOpenChange: (open: boolean) => void; onCallLogged: (accountId: string) => void }) {
  const api = useApiClient();
  const client = useQueryClient();
  const { user } = useSignedInSession();
  const sample = isSampleMode();
  const [contact, setContact] = useState("");
  const [outcome, setOutcome] = useState("Connected");
  const [duration, setDuration] = useState("4");
  const [notes, setNotes] = useState("");
  const [callback, setCallback] = useState("");
  useEffect(() => { if (open && account) { setContact(account.primary_contact_name ?? ""); setOutcome("Connected"); setDuration("4"); setNotes(""); setCallback(""); } }, [open, account?.account_id]);
  const mutation = useMutation({
    mutationFn: () => api.post(`/accounts/${account!.account_id}/calls`, { contact_name: contact.trim() || undefined, phone_dialed: account?.primary_phone ?? undefined, direction: "outbound", channel: "call", outcome, duration_sec: Math.max(0, (Number.parseInt(duration, 10) || 0) * 60), notes: notes.trim() || undefined, next_callback_at: callback ? new Date(`${callback}T12:00:00`).toISOString() : undefined }),
    onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: queryKeys.accountCalls(user.uid, workspace, account!.account_id) }), client.invalidateQueries({ queryKey: queryKeys.account(user.uid, workspace, account!.account_id) }), client.invalidateQueries({ queryKey: queryKeys.accounts(user.uid, workspace) })]); toast.success("Call logged."); onCallLogged(account!.account_id); onOpenChange(false); },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "The call could not be logged.")
  });
  const submit = (event: FormEvent) => { event.preventDefault(); if (!sample && account) mutation.mutate(); };
  if (!open || !account) return null;
  return <div className="fixed inset-0 z-[60] flex justify-end" onKeyDown={(event) => { if (event.key === "Escape") onOpenChange(false); }}>
    <button type="button" aria-label="Close call log" className="absolute inset-0 bg-foreground/30 backdrop-blur-sm" onClick={() => onOpenChange(false)} />
    <aside role="dialog" aria-modal="true" aria-labelledby="log-call-title" className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-2xl">
      <header className="flex items-start justify-between gap-4 border-b border-border p-5"><div><p className="text-xs font-medium uppercase tracking-wider text-primary">Call log</p><h2 id="log-call-title" className="mt-1 text-xl font-semibold">Log a call</h2><p className="mt-1 text-sm text-muted-foreground">{account.name}</p></div><Button variant="ghost" size="icon" aria-label="Close call log" onClick={() => onOpenChange(false)}><XIcon /></Button></header>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col"><div className="flex-1 space-y-4 overflow-y-auto p-5">{sample && <Badge variant="amber">Sample data · call logs aren’t saved (TODO(api))</Badge>}
        <label className="block space-y-1.5 text-sm font-medium">Contact<Input value={contact} onChange={(event) => setContact(event.target.value)} placeholder="Contact name" maxLength={160} /></label>
        <label className="block space-y-1.5 text-sm font-medium">Outcome<select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={outcome} onChange={(event) => setOutcome(event.target.value)}>{OUTCOMES.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="block space-y-1.5 text-sm font-medium">Duration (minutes)<Input type="number" min="0" max="1440" value={duration} onChange={(event) => setDuration(event.target.value)} /></label>
        <label className="block space-y-1.5 text-sm font-medium">Discussion and next steps<textarea className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What was discussed? What happens next?" maxLength={4000} /></label>
        <label className="block space-y-1.5 text-sm font-medium"><span className="inline-flex items-center gap-2"><CalendarClockIcon className="size-4 text-muted-foreground" />Next callback</span><Input type="datetime-local" value={callback} onChange={(event) => setCallback(event.target.value)} /></label>
      </div><footer className="flex justify-end gap-2 border-t border-border p-4"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={sample || mutation.isPending}><PhoneCallIcon className="size-4" />{mutation.isPending ? "Saving…" : "Save call"}</Button></footer></form>
    </aside>
  </div>;
}
