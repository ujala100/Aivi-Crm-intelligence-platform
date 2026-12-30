import { PRICING_SLABS } from "@aivi/shared";
import { useState } from "react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";

const sections = ["Workspace", "Notifications", "Profile"] as const;
export function SettingsPage() {
  const workspace = useCurrentWorkspace();
  const [active, setActive] = useState<(typeof sections)[number]>("Workspace");
  const labels = WORKSPACE_LABELS[workspace];
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">Your workspace preferences</p><h2 className="mt-1 text-2xl font-semibold">Settings</h2></header>
      <Badge variant="amber">Sample data · TODO(api)</Badge>
      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto rounded-2xl border border-border/60 bg-card/50 p-2 lg:flex-col">{sections.map((section) => <button key={section} type="button" aria-pressed={active === section} onClick={() => setActive(section)} className={`shrink-0 rounded-xl px-3 py-2.5 text-left text-sm ${active === section ? "bg-nav-active font-medium text-nav-active-foreground shadow-sm" : "text-muted-foreground hover:bg-accent"}`}>{section}</button>)}</nav>
        <section className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl"><h3 className="font-semibold">{active} settings</h3><p className="mt-1 text-sm text-muted-foreground">Sample configuration for {labels.productName}.</p>{active === "Workspace" ? <><div className="mt-4 rounded-xl border border-border/60 bg-background/40 p-4"><p className="text-xs text-muted-foreground">Account terminology</p><p className="mt-1 text-sm font-medium">{labels.accountNoun}</p></div><div className="mt-4"><h4 className="text-sm font-medium">Available plans</h4><div className="mt-2 grid gap-2 sm:grid-cols-2">{PRICING_SLABS[workspace].map((plan) => <div key={plan.key} className="rounded-xl border border-border/60 bg-background/40 p-3"><p className="text-sm font-medium">{plan.label}</p><p className="mt-1 text-xs text-muted-foreground">{plan.description}</p><p className="mt-2 text-sm font-semibold">₹{plan.amountInr.toLocaleString("en-IN")}</p></div>)}</div></div></> : <div className="mt-4 rounded-xl border border-border/60 bg-background/40 p-4 text-sm text-muted-foreground">Preferences are a visual preview and are not saved yet.</div>}</section>
      </div>
    </div>
  );
}
