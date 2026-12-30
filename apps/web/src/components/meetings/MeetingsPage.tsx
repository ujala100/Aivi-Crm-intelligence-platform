import { useState } from "react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";

const meetings = [
  { title: "Discovery conversation", account: "Northstar Group", time: "10:00", kind: "Meeting" },
  { title: "Product walkthrough", account: "Cedarline Systems", time: "13:30", kind: "Demo" },
  { title: "Decision review", account: "Brightpath Network", time: "16:00", kind: "Meeting" },
];

export function MeetingsPage() {
  const workspace = useCurrentWorkspace();
  const [view, setView] = useState<"Agenda" | "Week">("Agenda");
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">Calendar and conversations</p><h2 className="mt-1 text-2xl font-semibold">Meetings</h2></header>
      <p className="w-fit rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">Sample data · TODO(api) · {WORKSPACE_LABELS[workspace].productName}</p>
      <section className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">This week</h2><p className="mt-1 text-sm text-muted-foreground">Sample conversations and product walkthroughs.</p></div><div className="flex gap-1 rounded-full border border-border/60 bg-background/50 p-1">{(["Agenda", "Week"] as const).map((item) => <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)} className={`rounded-full px-3 py-1.5 text-xs ${view === item ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{item}</button>)}</div></div>
        <div className="mt-4 divide-y divide-border/70">{meetings.map((meeting) => <article key={meeting.title} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{meeting.title}</p><p className="mt-1 text-sm text-muted-foreground">{meeting.account} · {meeting.kind}</p></div><time className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">{view === "Agenda" ? `Today · ${meeting.time}` : `Week view · ${meeting.time}`}</time></article>)}</div>
      </section>
    </div>
  );
}
