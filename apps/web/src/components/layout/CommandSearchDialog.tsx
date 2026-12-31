import { useEffect, useMemo, useState } from "react";
import type { Workspace } from "@aivi/shared";
import { ArrowRightIcon, SearchIcon } from "lucide-react";
import { useNavigate } from "react-router";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSignedInSession } from "@/lib/session";
import { canSeeNavItem, NAV_ITEMS } from "./navigation";
import { WORKSPACE_LABELS } from "./workspaceLabels";

export function CommandSearchDialog({ open, onOpenChange, workspace }: { open: boolean; onOpenChange: (open: boolean) => void; workspace: Workspace }) {
  const { user } = useSignedInSession();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpenChange, open]);
  useEffect(() => { if (open) setQuery(""); }, [open]);
  const items = useMemo(() => NAV_ITEMS.filter((item) => canSeeNavItem(item, user.role)).map((item) => ({
    ...item,
    label: item.id === "leads" ? (workspace === "campus" ? "Colleges" : "Accounts") : item.label
  })).filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase())), [query, user.role, workspace]);
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-lg overflow-hidden rounded-2xl border-border bg-card p-0">
      <DialogHeader className="sr-only"><DialogTitle>Quick search</DialogTitle><DialogDescription>Jump to a page in {WORKSPACE_LABELS[workspace].productName}.</DialogDescription></DialogHeader>
      <div className="flex items-center gap-3 border-b border-border px-4 py-3"><SearchIcon className="size-4 text-muted-foreground" aria-hidden /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pages..." aria-label="Search pages" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" /><kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">ESC</kbd></div>
      <div className="max-h-80 overflow-y-auto p-2">
        {items.map((item) => <button key={item.id} type="button" onClick={() => { onOpenChange(false); void navigate(`/${workspace}/${item.id}`); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><item.icon className="size-4 text-primary" aria-hidden /><span className="flex-1">{item.label}</span><ArrowRightIcon className="size-4 text-muted-foreground" /></button>)}
        {!items.length && <p className="p-5 text-center text-sm text-muted-foreground">No matching pages.</p>}
      </div>
    </DialogContent>
  </Dialog>;
}
