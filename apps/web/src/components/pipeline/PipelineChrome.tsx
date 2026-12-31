import { useState, type ReactNode } from "react";
import { PRICING_SLABS, STAGES, type StageCode, type Workspace } from "@aivi/shared";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { formatInr } from "./format";

export interface PipelineStageTotal { stage: StageCode; count: number; totalValueInr: number }
export type PipelineView = "board" | "all" | "closed";

export function PipelineChrome({ workspace, total, openValue, stageTotals, search, onSearch, view, onView, sample = false, children }: {
  workspace: Workspace; total?: number; openValue?: number; stageTotals?: PipelineStageTotal[];
  search: string; onSearch: (value: string) => void; view: PipelineView; onView: (value: PipelineView) => void;
  sample?: boolean; children: ReactNode;
}) {
  const [valuesOpen, setValuesOpen] = useState(false);
  const accountNoun = WORKSPACE_LABELS[workspace].accountNoun;
  const stages = STAGES.filter(({ code }) => code >= 1 && code <= 7);
  const labels = ["Start", "Follow-up", "Email Sent", "Scheduling Demo", "Scheduled Demo", "MOU Sent", "Follow-up MOU"];
  return <div className="space-y-5">
    <header className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">AIVI {WORKSPACE_LABELS[workspace].productName}</p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl font-semibold tracking-tight text-foreground">Pipeline</h1>
          <p className="text-sm text-muted-foreground">{total === undefined ? "Loading leads…" : `${total.toLocaleString("en-IN")} active ${total === 1 ? "lead" : "leads"}`} · {openValue === undefined ? "—" : formatInr(openValue)} open value</p></div>
        {sample && <Badge variant="amber">Sample data · TODO(api): live note and filter fields</Badge>}
      </div>
    </header>
    <div className="flex flex-wrap items-center gap-2">
      <div role="tablist" aria-label="Pipeline views" className="inline-flex rounded-xl border border-border bg-card p-1 shadow-sm">
        {([["board", "Board"], ["all", "All deals"], ["closed", "Won & lost"]] as const).map(([value, label]) =>
          <Button key={value} role="tab" aria-selected={view === value} size="sm" variant={view === value ? "default" : "ghost"} onClick={() => onView(value)}>{label}</Button>)}
      </div>
      <Input aria-label="Search pipeline" placeholder={`Search ${accountNoun.toLowerCase()}, city, rep...`} value={search} onChange={(event) => onSearch(event.target.value)} className="h-9 min-w-56 flex-1 rounded-full bg-card" />
      <select aria-label="All sources" className="h-9 rounded-full border border-border bg-card px-3 text-sm text-foreground"><option>All sources</option><option>Direct</option><option>Partner</option></select>
      <select aria-label="All states" className="h-9 rounded-full border border-border bg-card px-3 text-sm text-foreground"><option>All states</option><option disabled>TODO(api)</option></select>
      <select aria-label="All partners" className="h-9 rounded-full border border-border bg-card px-3 text-sm text-foreground"><option>All partners</option><option disabled>TODO(api)</option></select>
    </div>
    <Card className="overflow-hidden border-border bg-card">
      <button type="button" aria-expanded={valuesOpen} onClick={() => setValuesOpen(!valuesOpen)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-foreground">How values work <span aria-hidden="true">{valuesOpen ? "−" : "+"}</span></button>
      {valuesOpen && <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">Deal values use the saved account value. Available {workspace === "campus" ? "college" : "account"} plan prices: {PRICING_SLABS[workspace].map(({ label, amountInr }) => `${label} ${formatInr(amountInr)}`).join(" · ")}.</p>}
    </Card>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
      {stages.map((stage, index) => { const row = stageTotals?.find((item) => item.stage === stage.code); return <Card key={stage.code} className="border-border bg-card p-3 shadow-sm">
        <p className="truncate text-xs font-medium text-muted-foreground">{labels[index] ?? stage.labels[workspace]}</p>
        <div className="mt-2 flex items-baseline justify-between gap-1"><span className="text-lg font-semibold tabular-nums text-foreground">{row?.count ?? "—"}</span><span className="truncate text-xs tabular-nums text-muted-foreground">{row ? formatInr(row.totalValueInr) : "—"}</span></div>
      </Card>; })}
    </div>
    {children}
    <span className="sr-only">{accountNoun} pipeline</span>
  </div>;
}
