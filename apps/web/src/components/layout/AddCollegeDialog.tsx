import { useState } from "react";
import type { Workspace } from "@aivi/shared";
import { Building2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { WORKSPACE_LABELS } from "./workspaceLabels";

export function AddCollegeDialog({ open, onOpenChange, workspace }: { open: boolean; onOpenChange: (open: boolean) => void; workspace: Workspace }) {
  const [name, setName] = useState("");
  const labels = WORKSPACE_LABELS[workspace];
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-md rounded-2xl border-border bg-card">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Building2Icon className="size-5 text-primary" />{labels.addAccount}</DialogTitle>
        <DialogDescription>Add a new {labels.accountNoun.toLowerCase()} to {labels.productName}.</DialogDescription>
      </DialogHeader>
      <form onSubmit={(event) => { event.preventDefault(); }} className="space-y-4 pt-2">
        <label className="block space-y-1.5 text-sm font-medium">
          <span>{labels.accountNoun} name</span>
          <input autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder={workspace === "campus" ? "e.g. VIT Vellore" : "e.g. FinPulse Technologies"} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" />
        </label>
        <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">TODO(api): account creation will be enabled when the create-account API is available.</p>
        <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled title="TODO(api): create-account endpoint pending">Add {labels.accountNoun}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
