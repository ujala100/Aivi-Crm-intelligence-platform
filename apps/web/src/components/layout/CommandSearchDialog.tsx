import { useMemo, useState } from "react";
import { ArrowRightIcon, SearchIcon } from "lucide-react";
import { useNavigate } from "react-router";
import type { Workspace } from "@aivi/shared";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSignedInSession } from "@/lib/session";
import { getNavLabel, getVisibleNavItems } from "./navigation";

interface CommandSearchDialogProps { open: boolean; onOpenChange: (open: boolean) => void; workspace: Workspace; }

export function CommandSearchDialog({ open, onOpenChange, workspace }: CommandSearchDialogProps) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { user } = useSignedInSession();
  const pages = useMemo(() => getVisibleNavItems(user.role).map((item) => ({ item, label: getNavLabel(item, workspace) })).filter(({ label }) => label.toLowerCase().includes(query.trim().toLowerCase())), [query, user.role, workspace]);
  const selectPage = (id: string) => {
    onOpenChange(false);
    setQuery("");
    void navigate(`/${workspace}/${id}`);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg overflow-hidden rounded-2xl border-border/70 bg-popover/95 p-0 shadow-xl backdrop-blur-xl">
        <DialogHeader className="sr-only"><DialogTitle>Quick search</DialogTitle><DialogDescription>Find a workspace page.</DialogDescription></DialogHeader>
        <label className="flex items-center gap-3 border-b border-border/70 px-4 py-4">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pages…" aria-label="Search pages" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          <kbd className="rounded-md border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">ESC</kbd>
        </label>
        <div className="max-h-80 overflow-y-auto p-2">
          {pages.length ? pages.map(({ item, label }) => <button key={item.id} type="button" onClick={() => selectPage(item.id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><item.icon className="size-4 text-primary" aria-hidden /><span className="flex-1">{label}</span><ArrowRightIcon className="size-4 text-muted-foreground" aria-hidden /></button>) : <p className="p-5 text-center text-sm text-muted-foreground">No matching pages.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
