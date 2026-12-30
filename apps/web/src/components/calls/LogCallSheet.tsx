import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApiClient } from "@/lib/apiClient";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Account } from "@/components/pipeline/types";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";

export function LogCallSheet({ account, open, onOpenChange, onCallLogged }: { account: Account | null; open: boolean; onOpenChange: (open: boolean) => void; onCallLogged?: () => void }) {
  const api = useApiClient();
  const client = useQueryClient();
  const { user } = useSignedInSession();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account) return;
    const fields = new FormData(event.currentTarget);
    setSaving(true); setError("");
    try {
      await api.post(`/accounts/${account.account_id}/calls`, { direction: "outbound", channel: "phone", outcome: String(fields.get("outcome")), duration_sec: Number(fields.get("duration")) || 0, notes: String(fields.get("notes") || "") });
      await client.invalidateQueries({ queryKey: ["account-calls", account.account_id] });
      await client.invalidateQueries({ queryKey: queryKeys.workspace(user.uid, account.workspace) });
      onOpenChange(false); onCallLogged?.();
    } catch { setError("The call could not be saved. Check your connection and try again."); }
    finally { setSaving(false); }
  }
  return <Sheet open={open} onOpenChange={onOpenChange}><SheetContent className="w-full max-w-md gap-5 p-6 sm:max-w-md"><SheetTitle>Log a call</SheetTitle><SheetDescription>{account?.name ?? "Choose an account"}</SheetDescription><form className="grid gap-4" onSubmit={(event) => void submit(event)}><label className="grid gap-1.5 text-sm font-medium">Outcome<select name="outcome" className="h-10 rounded-xl border border-border bg-background px-3" defaultValue="answered"><option value="answered">Connected</option><option value="voicemail">Voicemail</option><option value="no_answer">No answer</option><option value="busy">Busy</option></select></label><label className="grid gap-1.5 text-sm font-medium">Duration (seconds)<input name="duration" type="number" min="0" defaultValue="0" className="h-10 rounded-xl border border-border bg-background px-3" /></label><label className="grid gap-1.5 text-sm font-medium">Notes<textarea name="notes" rows={4} className="rounded-xl border border-border bg-background p-3" placeholder="What did you discuss?" /></label>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" disabled={!account || saving}>{saving ? "Saving…" : "Save call"}</Button></form></SheetContent></Sheet>;
}
