import { STAGES, type Workspace } from "@aivi/shared";
import { useState } from "react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";

const items = [
  { account: "Cedarline Systems", owner: "M. Rao", stage: 5 as const, timing: "Today · 13:30" },
  { account: "Northstar Group", owner: "A. Patel", stage: 4 as const, timing: "Tomorrow · 10:00" },
  { account: "Brightpath Network", owner: "S. Kumar", stage: 5 as const, timing: "Fri · 15:00" },
];
const stageName = (code: number, workspace: Workspace) => STAGES.find((stage) => stage.code === code)?.labels[workspace] ?? "";

export function DemosPage() {
  const workspace = useCurrentWorkspace();
  const [filter, setFilter] = useState<"All" | "Scheduled" | "To schedule">("All");
  const shown = items.filter((item) => filter === "All" || (filter === "Scheduled" ? item.stage === 5 : item.stage === 4));
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">Product walkthroughs and outcomes</p><h2 className="mt-1 text-2xl font-semibold">Demos</h2></header>
      <p className="w-fit rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">Sample data · TODO(api) · {WORKSPACE_LABELS[workspace].productName}</p>
      <section className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Demo pipeline</h2><p className="mt-1 text-sm text-muted-foreground">Track scheduled walkthroughs and accounts ready to book.</p></div><div className="flex flex-wrap gap-2">{(["All", "Scheduled", "To schedule"] as const).map((option) => <button key={option} type="button" aria-pressed={filter === option} onClick={() => setFilter(option)} className={`rounded-full border px-3 py-1.5 text-xs ${filter === option ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}>{option}</button>)}</div></div>
        <div className="mt-4 divide-y divide-border/70">{shown.map((item) => <article key={item.account} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{item.account}</p><p className="mt-1 text-sm text-muted-foreground">{item.owner} · {stageName(item.stage, workspace)}</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">{item.timing}</span></article>)}</div>
        {!shown.length && <p className="py-6 text-center text-sm text-muted-foreground">No sample demos in this view.</p>}
      </section>
    </div>
  );
}
