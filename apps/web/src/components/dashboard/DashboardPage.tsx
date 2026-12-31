import { useMemo, useState } from "react";
import { PRICING_SLABS, STAGES, type Workspace } from "@aivi/shared";
import { ArrowUpRightIcon, CalendarDaysIcon } from "lucide-react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { ApiError, useApiClient } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import { formatDate, formatInr } from "@/components/pipeline/format";
import { DialButton } from "@/components/pipeline/DialButton";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { NO_LEAD_FILTERS } from "@/components/pipeline/leadFilters";
import { useLeadsPage } from "@/components/pipeline/useLeadsPage";
import { useSampleAccounts } from "@/components/pipeline/useSampleAccounts";
import type { Account } from "@/components/pipeline/types";

interface AnalyticsSummary {
  workspace: Workspace;
  wins: number;
  activeLeadsCount: number;
  openPipelineInr: number;
  committedRevenueInr: number;
  wonRevenueInr: number;
  poolToWinRate: number;
  qualifiedWinRate: number;
  countsByStage: Record<string, number>;
  valueByStageInr: Record<string, number>;
}

type CallPeriod = "Today" | "Yesterday" | "Last 7 Days" | "Last 30 days";
const callMetrics: Record<CallPeriod, [number, number, number, number]> = {
  Today: [60, 44, 9, 7],
  Yesterday: [38, 27, 5, 4],
  "Last 7 Days": [222, 155, 31, 28],
  "Last 30 days": [684, 472, 96, 84]
};
const monthlyBars = [42, 55, 49, 68, 77, 91];
const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const panel = "rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm";

function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function sampleSummary(accounts: Account[], workspace: Workspace): AnalyticsSummary {
  const countsByStage: Record<string, number> = {};
  const valueByStageInr: Record<string, number> = {};
  for (const stage of STAGES) {
    const rows = accounts.filter((account) => account.stage === stage.code);
    countsByStage[String(stage.code)] = rows.length;
    valueByStageInr[String(stage.code)] = rows.reduce((sum, row) => sum + Number(row.deal_value_inr), 0);
  }
  const activeLeadsCount = accounts.filter((account) => STAGES[account.stage]?.includedInOpenPipeline).length;
  const openPipelineInr = accounts.filter((account) => STAGES[account.stage]?.includedInOpenPipeline)
    .reduce((sum, account) => sum + Number(account.deal_value_inr), 0);
  const committedRevenueInr = accounts.filter((account) => account.stage === 8 || account.stage === 9)
    .reduce((sum, account) => sum + Number(account.deal_value_inr), 0);
  const wonRevenueInr = accounts.filter((account) => account.stage === 10)
    .reduce((sum, account) => sum + Number(account.deal_value_inr), 0);
  const wins = countsByStage["10"] ?? 0;
  const denominator = STAGES.filter((stage) => stage.includedInWinRateDenominator)
    .reduce((sum, stage) => sum + (countsByStage[String(stage.code)] ?? 0), 0);
  const qualified = STAGES.filter((stage) => stage.includedInQualifiedDenominator)
    .reduce((sum, stage) => sum + (countsByStage[String(stage.code)] ?? 0), 0);
  return { workspace, wins, activeLeadsCount, openPipelineInr, committedRevenueInr, wonRevenueInr,
    poolToWinRate: denominator ? wins / denominator : 0, qualifiedWinRate: qualified ? wins / qualified : 0,
    countsByStage, valueByStageInr };
}

function CallbackCard({ account, overdue }: { account: Account; overdue: boolean }) {
  return <article className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-background p-3">
    <div className="min-w-0 flex-1">
      <p className={`text-xs font-medium ${overdue ? "text-destructive" : "text-muted-foreground"}`}>
        {overdue ? "Overdue" : "Due today"}{account.next_callback_at ? ` | ${formatDate(account.next_callback_at)}` : ""}
      </p>
      <p className="mt-1 truncate text-sm font-semibold text-foreground">{account.name}</p>
      <p className="truncate text-xs text-muted-foreground">{account.primary_contact_name ?? "Contact not listed"}</p>
    </div>
    <DialButton name={account.name} phone={account.primary_phone} />
  </article>;
}

export function DashboardPage() {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const api = useApiClient();
  const sampleMode = isSampleMode();
  const [period, setPeriod] = useState<CallPeriod>("Today");
  const sample = useSampleAccounts(workspace, { enabled: sampleMode });
  const analytics = useQuery({
    queryKey: queryKeys.analyticsSummary(user.uid, workspace),
    queryFn: async ({ signal }) => (await api.get<AnalyticsSummary>("/analytics/summary", { query: { workspace }, signal })).data,
    enabled: !sampleMode
  });
  const overdue = useLeadsPage(workspace, { ...NO_LEAD_FILTERS, callback: "overdue" }, 1, 3);
  const dueToday = useLeadsPage(workspace, { ...NO_LEAD_FILTERS, callback: "today" }, 1, 3);
  const summary = sampleMode
    ? sample.data && sampleSummary(sample.data.accounts, workspace)
    : analytics.data;
  const fullName = user.fullName.trim();
  const firstName = fullName.split(/\s+/)[0] || "there";
  const now = new Date();
  const localTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }).format(now);
  const callValues = callMetrics[period];
  const pricing = PRICING_SLABS[workspace];
  const callbacks = overdue.accounts ?? [];
  const upcoming = dueToday.accounts ?? [];
  const signedValue = (summary?.committedRevenueInr ?? 0) + (summary?.wonRevenueInr ?? 0);
  const progress = 68;
  const target = 2_250_000;
  const left = Math.round(target * (1 - progress / 100));
  const dateLine = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const stateBars = useMemo(() => {
    const rows = sample.data?.accounts ?? [];
    const grouped = new Map<string, number>();
    for (const row of rows) grouped.set(row.state_region ?? "Not set", (grouped.get(row.state_region ?? "Not set") ?? 0) + 1);
    return [...grouped].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [sample.data]);
  const stageData = STAGES.map((stage) => ({
    code: stage.code,
    label: stage.labels[workspace],
    count: summary?.countsByStage[String(stage.code)] ?? 0,
    value: summary?.valueByStageInr[String(stage.code)] ?? 0
  }));
  const maxStageCount = Math.max(1, ...stageData.map((stage) => stage.count));
  const conversionStages = stageData.filter((stage) => [1, 2, 5, 8, 10].includes(stage.code));
  const maxConversionCount = Math.max(1, ...conversionStages.map((stage) => stage.count));
  const summaryError = !sampleMode && analytics.error instanceof ApiError ? analytics.error.message : undefined;
  const sampleNote = <Badge variant="amber">Sample data | API pending: team activity, monthly history and target</Badge>;

  return <div className="space-y-5 pb-8">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">AIVI {WORKSPACE_LABELS[workspace].productName}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">Revenue Dashboard</h1>
        <p className="mt-1 text-xl font-semibold text-foreground">{getGreeting(Number(localTime))}, {firstName}</p>
        <p className="mt-1 text-sm text-muted-foreground">{dateLine} | AIVI {WORKSPACE_LABELS[workspace].productName}</p>
        <p className="mt-2 text-sm text-muted-foreground">{sampleMode ? `${callMetrics.Today[0]} of 225 team calls logged today` : "Call data unavailable"}. {overdue.total ?? "-"} callbacks overdue, {dueToday.total ?? "-"} due by tonight.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{sampleMode && sampleNote}<Button asChild variant="outline"><Link to="today"><CalendarDaysIcon className="size-4" />Open Today</Link></Button></div>
    </header>

    {summaryError && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">Analytics could not load: {summaryError}</p>}

    <section className="grid gap-3 sm:grid-cols-2" aria-label="Revenue summary">
      <Card className={`${panel} flex items-center justify-between`}><div><p className="text-sm text-muted-foreground">Active Leads</p><p className="mt-1 text-2xl font-semibold tabular-nums">{summary?.activeLeadsCount ?? "-"}</p></div><span className="text-xs text-muted-foreground">{WORKSPACE_LABELS[workspace].accountNoun} pipeline</span></Card>
      <Card className={`${panel} flex items-center justify-between`}><div><p className="text-sm text-muted-foreground">Open Pipeline</p><p className="mt-1 text-2xl font-semibold tabular-nums">{summary ? formatInr(summary.openPipelineInr) : "-"}</p></div><span className="text-xs text-muted-foreground">Before signing</span></Card>
    </section>

    <section className="grid gap-4 lg:grid-cols-2" aria-label="Lead status by stage">
      <Card className={`${panel} space-y-4`}>
        <div>
          <h2 className="text-lg font-semibold">Lead Status by Stage</h2>
          <p className="mt-1 text-xs text-muted-foreground">Lead distribution across all pipeline stages</p>
        </div>
        {!summary ? (
          <p className="text-sm text-muted-foreground">Loading stage analytics...</p>
        ) : (
          <div className="space-y-3">
            {stageData.map((stage) => (
              <div key={stage.code} className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,2fr)_2rem] items-center gap-3">
                <span className="truncate text-xs text-muted-foreground" title={stage.label}>{stage.label}</span>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary/70 transition-all"
                    style={{ width: `${(stage.count / maxStageCount) * 100}%` }}
                  />
                </div>
                <span className="text-right text-sm font-semibold tabular-nums">{stage.count}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
          <Card className={`${panel} space-y-4`}>
        <div>
          <h2 className="text-lg font-semibold">Conversion Analytics</h2>
          <p className="mt-1 text-xs text-muted-foreground">Comparison across selected pipeline stages, not a sequential funnel</p>
        </div>
        {!summary ? (
          <p className="text-sm text-muted-foreground">Loading conversion analytics...</p>
        ) : (
          <div className="space-y-4">
            {conversionStages.map((stage) => (
              <div key={stage.code} className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-xs text-muted-foreground">{stage.label}</span>
                  <span className="text-sm font-semibold tabular-nums">{stage.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${(stage.count / maxConversionCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
</section>
    <section className="grid gap-4 xl:grid-cols-[1.3fr_1fr]" aria-label="Callbacks and activity">
      <Card className={`${panel} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold">Callbacks <span className="text-muted-foreground">{overdue.total ?? "-"}</span></h2><p className="mt-1 text-xs text-muted-foreground">Overdue follow-ups that need your attention</p></div><Button asChild size="sm" variant="outline"><Link to="today">Open Today <ArrowUpRightIcon className="size-3.5" /></Link></Button></div>
        {overdue.error && <p role="alert" className="text-sm text-destructive">Callbacks could not load: {overdue.error}</p>}
        <div className="grid gap-2 md:grid-cols-3">{callbacks.map((account) => <CallbackCard key={account.account_id} account={account} overdue />)}{!callbacks.length && !overdue.error && <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">{overdue.total === 0 ? "No overdue callbacks." : "Loading overdue callbacks..."}</p>}</div>
      </Card>

      <Card className={`${panel} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold">Team activity</h2><p className="mt-1 text-xs text-muted-foreground">Sample values | Team call rollup TODO(api)</p></div><label className="text-xs text-muted-foreground">Period <select aria-label="Activity period" className="ml-2 rounded-lg border border-border bg-background px-2 py-1.5 text-foreground" value={period} onChange={(event) => setPeriod(event.target.value as CallPeriod)}><option>Today</option><option>Yesterday</option><option>Last 7 Days</option><option>Last 30 days</option></select></label></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{["Calls logged", "Connected", "Demos agreed", "Callbacks requested"].map((label, index) => <div key={label} className="rounded-xl bg-muted/60 p-3"><p className="text-xl font-semibold tabular-nums">{callValues[index]}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div>)}</div>
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">{(["Today", "Yesterday", "Last 7 Days"] as const).map((option) => <Button key={option} size="sm" variant={period === option ? "default" : "outline"} onClick={() => setPeriod(option)}>{option}</Button>)}</div>
      </Card>
    </section>

    <section className="grid gap-4 lg:grid-cols-2" aria-label="Revenue and target">
      <Card className={`${panel} overflow-hidden bg-gradient-to-br from-primary/10 via-card to-card`}>
        <div className="flex items-start justify-between gap-4"><div><p className="text-sm font-medium">Signed &amp; pilot value</p><p className="mt-1 text-xs text-muted-foreground">Sample history | +12% vs previous month <span className="ml-1">({formatInr(signedValue)})</span></p></div><Badge variant="amber">{sampleMode ? "Sample history" : "History TODO(api)"}</Badge></div>
        <p className="mt-5 text-4xl font-semibold tracking-tight tabular-nums">{summary ? formatInr(signedValue) : "-"}</p>
        <div className="mt-5 flex h-24 items-end gap-2" aria-label="Monthly signed and pilot value sample history">{monthlyBars.map((value, index) => <div key={months[index]} className="flex h-full flex-1 flex-col justify-end gap-1"><div className="rounded-t-md bg-primary/60" style={{ height: `${value}%` }} title={`${months[index]} sample value`} /><span className="text-center text-[10px] text-muted-foreground">{months[index]}</span></div>)}</div>
      </Card>
      <Card className={`${panel} space-y-4`}>
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Monthly target</h2><p className="mt-1 text-xs text-muted-foreground">Sample target | TODO(api)</p></div><span className="text-2xl font-semibold tabular-nums">{progress}%</span></div>
        <div role="progressbar" aria-label="Monthly target progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="flex h-3 gap-1 overflow-hidden rounded-full bg-muted">{Array.from({ length: 10 }, (_, index) => <span key={index} className={index < 7 ? "flex-1 rounded-sm bg-primary" : "flex-1 rounded-sm bg-muted-foreground/15"} />)}</div>
        <p className="text-sm font-medium tabular-nums">{formatInr(left)} left of {formatInr(target)}</p>
        <p className="text-sm font-medium text-destructive">Behind pace | sample projection</p>
        <p className="text-xs text-muted-foreground">Workspace plan price references: {pricing.map((item) => item.label).join(" | ")}</p>
      </Card>
    </section>

    <section className="grid gap-4 lg:grid-cols-2">
      <Card className={`${panel} space-y-3`}><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Next up</h2><Button asChild size="sm" variant="outline"><Link to="today">View today</Link></Button></div><p className="text-xs text-muted-foreground">Callbacks scheduled for today</p>{upcoming.slice(0, 3).map((account) => <CallbackCard key={account.account_id} account={account} overdue={false} />)}{!upcoming.length && <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">{dueToday.total === 0 ? "Nothing scheduled for today." : "Loading today's callbacks..."}</p>}</Card>
      {workspace === "campus" && <Card className={`${panel} space-y-3`}><div><h2 className="text-lg font-semibold">Leads by State</h2><p className="text-xs text-muted-foreground">Sample distribution | TODO(api)</p></div><div className="space-y-3">{stateBars.map(([name, count]) => <div key={name} className="grid grid-cols-[8rem_1fr_2rem] items-center gap-3 text-xs"><span className="truncate">{name}</span><div className="h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.max(8, count * 8)}%` }} /></div><span className="text-right tabular-nums">{count}</span></div>)}{!stateBars.length && <p className="text-sm text-muted-foreground">State distribution is unavailable.</p>}</div></Card>}
    </section>
    <p className="sr-only">Data uses {STAGES.length} workspace stages and {pricing.length} workspace pricing plans. {summary?.activeLeadsCount ?? "Loading"} active leads.</p>
  </div>;
}
