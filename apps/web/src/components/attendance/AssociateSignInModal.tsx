import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function AssociateSignInModal({ open, saving, error, onOpenChange, onConfirm }: { open: boolean; saving: boolean; error: string | null; onOpenChange: (open: boolean) => void; onConfirm: () => void }) {
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-md rounded-3xl border-border/60 bg-card/95 backdrop-blur-xl"><DialogHeader><DialogTitle>Start your workday</DialogTitle><DialogDescription>Sign in to record today’s attendance. Your workday will be tracked in India Standard Time.</DialogDescription></DialogHeader>{error && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}<div className="flex justify-end"><Button onClick={onConfirm} disabled={saving}>{saving ? "Signing in…" : "Confirm sign in"}</Button></div></DialogContent></Dialog>;
}
