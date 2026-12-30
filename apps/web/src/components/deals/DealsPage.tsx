import { PRICING_SLABS, STAGES } from "@aivi/shared";
import { useMemo, useState } from "react";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { useAccounts } from "@/components/pipeline/useAccounts";

const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
export function DealsPage() {
  const workspace = useCurrentWorkspace();
  const { data, isError, retry } = useAccounts(workspace);
  const [stage, setStage] = useState<number | null>(null);
  const deals = useMemo(() => (data?.accounts ?? []).filter((account) => [6, 7, 8, 9, 10].includes(account.stage) && (stage === null || account.stage === stage)), [data, stage]);
  const slabs = PRICING_SLABS[workspace];
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">Commercial progress</p><h2 className="mt-1 text-2xl font-semibold">{WORKSPACE_LABELS[workspace].dealsLabel}</h2><p className="mt-1 text-sm text-muted-foreground">Monitor proposals, signed agreements, and active plans.</p></header>
      <Badge variant="amber">Sample data · TODO(api)</Badge>
      <section className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">Agreement pipeline</h3><p className="mt-1 text-sm text-muted-foreground">Stages follow this workspace’s shared sales model.</p></div><label className="grid gap-1 text-xs font-medium text-muted-foreground">Filter stage<select aria-label="Filter stage" value={stage ?? "all"} onChange={(event) => setStage(event.target.value === "all" ? null : Number(event.target.value))} className="rounded-xl border border-border bg-background/60 px-3 py-2 text-foreground"><option value="all">All closing stages</option>{STAGES.filter((item) => item.code >= 6).map((item) => <option key={item.code} value={item.code}>{item.labels[workspace]}</option>)}</select></label></div>
        {isError ? <p role="alert" className="mt-5 text-sm text-destructive">Sample accounts did not load. <button type="button" className="underline" onClick={() => void retry()}>Try again</button></p> : <div className="mt-4 divide-y divide-border/70">{deals.map((deal) => <article key={deal.account_id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{deal.name}</p><p className="mt-1 text-sm text-muted-foreground">{STAGES.find((item) => item.code === deal.stage)?.labels[workspace]}</p></div><div className="text-right"><p className="font-semibold tabular-nums">{money(Number(deal.deal_value_inr))}</p><p className="mt-1 text-xs text-muted-foreground">{slabs.find((item) => item.key === deal.pricing_slab)?.label ?? "Plan not selected"}</p></div></article>)}{!deals.length && <p className="py-8 text-center text-sm text-muted-foreground">No sample deals in this stage.</p>}</div>}
      </section>
    </div>
  );
}
