import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyPageShell({ title, description, icon: Icon, children }: { title: string; description: string; icon: LucideIcon; children?: ReactNode }) {
  return <div className="space-y-5">
    <section className="rounded-2xl border border-border bg-card/75 p-6 shadow-sm backdrop-blur-sm sm:p-8">
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" aria-hidden /></span>
        <div><h2 className="text-xl font-semibold tracking-tight">{title}</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p></div>
      </div>
    </section>
    <section className="grid min-h-72 place-items-center rounded-2xl border border-dashed border-border bg-card/70 p-8 text-center shadow-sm backdrop-blur-sm">
      {children ?? <div><Icon className="mx-auto size-8 text-muted-foreground" aria-hidden /><p className="mt-3 text-sm text-muted-foreground">This workspace page is ready for its next workflow.</p></div>}
    </section>
  </div>;
}
