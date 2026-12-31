import { useMemo, useState } from "react";
import { STAGES, type StageCode, type Workspace } from "@aivi/shared";
import { ExternalLinkIcon, FileTextIcon, PhoneCallIcon } from "lucide-react";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LeadDrawer } from "@/components/pipeline/LeadDrawer";
import { formatInr, formatPlanName, formatRep } from "@/components/pipeline/format";
import { STAGE_STYLES } from "@/components/pipeline/stageStyles";
import type { Account } from "@/components/pipeline/types";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { useStageAccounts } from "@/components/pipeline/useLiveAccounts";
import { useSampleAccounts } from "@/components/pipeline/useSampleAccounts";

const DEAL_STAGES: readonly StageCode[] = [6, 7, 8, 9, 10];

type DealFilter = "ALL" | "pending" | "won" | StageCode;

function agreementName(workspace: Workspace): "MOU" | "MSA" {
  return workspace === "campus" ? "MOU" : "MSA";
}

function documentUrl(account: Account, workspace: Workspace): string {
  return account.mou_doc_url ?? `https://docs.revenue-os.local/${agreementName(workspace)}-${account.account_id}.pdf`;
}

export function DealsPage() {
  const workspace = useCurrentWorkspace();
  const sample = isSampleMode();
  const [filter, setFilter] = useState<DealFilter>("ALL");
  const [selected, setSelected] = useState<Account | null>(null);
  const sampleData = useSampleAccounts(workspace, { enabled: sample });
  const stage6 = useStageAccounts(workspace, 6, { sort: "deal_value_desc" }, !sample);
  const stage7 = useStageAccounts(workspace, 7, { sort: "deal_value_desc" }, !sample);
  const stage8 = useStageAccounts(workspace, 8, { sort: "deal_value_desc" }, !sample);
  const stage9 = useStageAccounts(workspace, 9, { sort: "deal_value_desc" }, !sample);
  const stage10 = useStageAccounts(workspace, 10, { sort: "deal_value_desc" }, !sample);
  const stageQueries = [stage6, stage7, stage8, stage9, stage10];
  const repNames = useMemo(() => new Map(sampleData.data?.reps.map((rep) => [rep.uid, rep.fullName])), [sampleData.data]);

  const deals = useMemo(() => {
    const accounts = sample
      ? (sampleData.data?.accounts ?? []).filter((account) => account.stage >= 6)
      : stageQueries.flatMap((query) => query.accounts ?? []);
    return accounts
      .filter((account) =>
        filter === "ALL"
          ? true
          : filter === "pending"
            ? account.stage <= 7
            : filter === "won"
              ? account.stage >= 8
              : account.stage === filter
      )
      .sort((left, right) => right.stage - left.stage);
  }, [filter, sample, sampleData.data, stage6.accounts, stage7.accounts, stage8.accounts, stage9.accounts, stage10.accounts]);

  const allDeals = useMemo(() => {
    if (sample) return (sampleData.data?.accounts ?? []).filter((account) => account.stage >= 6);
    return stageQueries.flatMap((query) => query.accounts ?? []);
  }, [sample, sampleData.data, stage6.accounts, stage7.accounts, stage8.accounts, stage9.accounts, stage10.accounts]);
  const totalValue = allDeals.reduce((sum, account) => sum + Number(account.deal_value_inr), 0);
  const inProgress = allDeals.filter((account) => account.stage === 6 || account.stage === 7);
  const won = allDeals.filter((account) => account.stage >= 8);
  const loading = sample ? !sampleData.data : stageQueries.some((query) => query.isLoading);
  const error = sample
    ? sampleData.isError
    : stageQueries.some((query) => query.isError);
  const agreement = agreementName(workspace);
  const pageTitle = workspace === "campus" ? "Deals & MOU" : "Deals & MSA";

  const retry = () => {
    if (sample) void sampleData.retry();
    else stageQueries.forEach((query) => void query.refetch());
  };

  return (
    <div className="space-y-4">
      <header>
        <p className="text-xs font-medium text-muted-foreground">
          {WORKSPACE_LABELS[workspace].productName} · Agreements and closed sales
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{pageTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          See which agreements are waiting on client signatures versus our onboarding team.
        </p>
      </header>

      {sample && <Badge variant="amber">Sample data · agreement document links and API details TODO(api)</Badge>}
      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm">
          <span>Deal data could not be loaded.</span>
          <Button size="sm" variant="outline" onClick={retry}>Try again</Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[20px] bg-gradient-to-br from-primary to-primary-hover p-5 text-primary-foreground shadow-sm">
          <p className="text-xs font-medium text-primary-foreground/80">Combined value</p>
          <p className="mt-2 text-3xl font-bold leading-none tabular-nums">{formatInr(totalValue)}</p>
          <p className="mt-2 text-xs text-primary-foreground/80 tabular-nums">{allDeals.length} opportunities</p>
        </div>
        <div className="rounded-[20px] border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">In progress</p>
          <p className="mt-2 text-4xl font-bold leading-none tabular-nums">{inProgress.length}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {formatInr(inProgress.reduce((sum, account) => sum + Number(account.deal_value_inr), 0))} potential
          </p>
        </div>
        <div className="rounded-[20px] border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Won &amp; pilot</p>
          <p className="mt-2 text-4xl font-bold leading-none text-emerald-700 tabular-nums">{won.length}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {formatInr(won.reduce((sum, account) => sum + Number(account.deal_value_inr), 0))} signed &amp; pilot value
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([
          ["ALL", "All deals"],
          ["pending", "In progress"],
          ["won", "Won & pilot"]
        ] as const).map(([value, label]) => (
          <Button key={value} size="sm" variant={filter === value ? "default" : "outline"} onClick={() => setFilter(value)}>
            {label}
          </Button>
        ))}
        <select
          aria-label="Agreement stage"
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
          value={typeof filter === "number" ? filter : ""}
          onChange={(event) => setFilter(event.target.value ? Number(event.target.value) as StageCode : "ALL")}
        >
          <option value="">All stages</option>
          {DEAL_STAGES.map((stage) => <option key={stage} value={stage}>{STAGES.find((definition) => definition.code === stage)?.labels[workspace]}</option>)}
        </select>
      </div>

      <h2 className="font-semibold">Agreements · {loading ? "…" : deals.length}</h2>
      <div className="overflow-hidden rounded-[20px] border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/60 text-xs font-medium text-muted-foreground">
              <tr>
                {["Account", "Stage", "Plan", "Rep", "Next callback", "Document", "Action"].map((heading) => (
                  <th key={heading} className={`px-4 py-3 font-medium ${heading === "Action" ? "text-right" : ""}`}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Loading agreements…</td></tr>
              ) : deals.length === 0 ? (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No deals in Agreements and closed sales.</td></tr>
              ) : deals.map((account) => {
                const stage = STAGES.find((definition) => definition.code === account.stage)!;
                const pending = account.stage <= 7;
                return (
                  <tr key={account.account_id} className="cursor-pointer transition-colors hover:bg-muted/60" onClick={() => setSelected(account)}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{account.name}</p>
                      <p className="text-xs text-muted-foreground">{[account.city, account.state_region].filter(Boolean).join(", ") || "Location not listed"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={STAGE_STYLES[account.stage].badge}>{stage.labels[workspace]}</Badge>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {pending ? "Signed agreement pending" : "Pilot kickoff & onboarding"} · <span className="font-medium text-foreground">{pending ? `Client (${account.primary_contact_name ?? "Stakeholder"})` : `Our team (${formatRep(repNames, account.assigned_rep_uid)})`}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-primary tabular-nums">{formatInr(Number(account.deal_value_inr))}</p>
                      <p className="text-xs text-muted-foreground">{formatPlanName(workspace, account.pricing_slab)}</p>
                    </td>
                    <td className="px-4 py-3 font-medium">{formatRep(repNames, account.assigned_rep_uid)}</td>
                    <td className="px-4 py-3 font-medium tabular-nums">
                      {account.next_callback_at ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(account.next_callback_at)) : "Not scheduled"}
                    </td>
                    <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                      {account.mou_doc_url || sample ? (
                        <a href={documentUrl(account, workspace)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-border bg-muted/60 px-2.5 text-xs font-medium text-primary hover:bg-muted">
                          <FileTextIcon className="size-3.5" />{agreement} PDF<ExternalLinkIcon className="size-3 opacity-70" />
                        </a>
                      ) : <span className="text-xs text-muted-foreground">Not uploaded</span>}
                    </td>
                    <td className="px-4 py-3 text-right" onClick={(event) => event.stopPropagation()}>
                      <Button size="sm" variant="outline" onClick={() => setSelected(account)}>
                        <PhoneCallIcon className="size-3.5" />Log call
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <LeadDrawer account={selected} workspace={workspace} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
