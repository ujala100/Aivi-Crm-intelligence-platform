import { STAGES } from "@aivi/shared";
import { useState } from "react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";

const queue = [
  { name: "Northstar Group", owner: "A. Patel", due: "09:30", stage: 2 },
  { name: "Cedarline Systems", owner: "M. Rao", due: "11:00", stage: 4 },
  { name: "Brightpath Network", owner: "S. Kumar", due: "14:30", stage: 3 },
];
const tabs = ["Due today", "Overdue", "Upcoming"] as const;

export function TodayPage() {
  const workspace = useCurrentWorkspace();
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]>("Due today");
  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm text-muted-foreground">Your daily workspace</p>
        <h2 className="mt-1 text-2xl font-semibold">Today</h2>
      </header>
      <p className="w-fit rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">Sample data · TODO(api) · {WORKSPACE_LABELS[workspace].productName}</p>
      <section className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-semibold">Follow-up queue</h2><p className="mt-1 text-sm text-muted-foreground">A sample view of the work planned for your day.</p></div>
          <div role="tablist" aria-label="Follow-up queue" className="flex rounded-full border border-border/60 bg-background/50 p-1">
            {tabs.map((tab) => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)} className={`rounded-full px-3 py-1.5 text-xs ${activeTab === tab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{tab}</button>)}
          </div>
        </div>
        <div className="mt-4 divide-y divide-border/70">
          {queue.map((item) => <article key={item.name} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-medium">{item.name}</p><p className="mt-1 text-xs text-muted-foreground">{item.owner} · {STAGES.find((stage) => stage.code === item.stage)?.labels[workspace]}</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">{activeTab} · {item.due}</span></article>)}
        </div>
      </section>
    </div>
  );
}
