import { STAGES } from "@aivi/shared";
import { useState } from "react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";

const guides = [
  { title: "Opening a first conversation", stage: 1, text: "Start with the prospect’s current priorities, then agree on one useful next step." },
  { title: "Preparing a walkthrough", stage: 4, text: "Confirm who will attend, what they want to evaluate, and how success will be measured." },
  { title: "Following up on a proposal", stage: 6, text: "Recap the shared decision points and offer a clear time to resolve open questions." },
];

export function PlaybookPage() {
  const workspace = useCurrentWorkspace();
  const [open, setOpen] = useState<string | null>(guides[0]?.title ?? null);
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">{WORKSPACE_LABELS[workspace].productName} · sales guide</p><h2 className="mt-1 text-2xl font-semibold">Playbook</h2><p className="mt-1 text-sm text-muted-foreground">Conversation prompts organized around your pipeline.</p></header>
      <p className="w-fit rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">Sample data · TODO(api) · example scripts</p>
      <section className="space-y-3 rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl"><h2 className="font-semibold">Conversation guides</h2>{guides.map((guide) => <article key={guide.title} className="overflow-hidden rounded-xl border border-border/60 bg-card/40"><button type="button" aria-expanded={open === guide.title} onClick={() => setOpen(open === guide.title ? null : guide.title)} className="flex w-full items-center justify-between gap-3 p-4 text-left"><span><span className="block text-sm font-medium">{guide.title}</span><span className="mt-1 block text-xs text-muted-foreground">{STAGES.find((stage) => stage.code === guide.stage)?.labels[workspace]}</span></span><span className="text-primary">{open === guide.title ? "−" : "+"}</span></button>{open === guide.title && <p className="border-t border-border/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground">{guide.text}</p>}</article>)}</section>
    </div>
  );
}
