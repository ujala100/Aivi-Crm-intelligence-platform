import type { ElementType } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Layers3,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { STAGES } from "@aivi/shared";
import { useDashboardAnalytics } from "@/lib/useDashboardAnalytics";

const currency = (value: number | undefined) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value ?? 0);

const number = (value: number | undefined) =>
  new Intl.NumberFormat("en-IN").format(value ?? 0);

const percentage = (value: number | undefined) =>
  `${Math.round((value ?? 0) * 100)}%`;

function MetricCard({
  label,
  value,
  caption,
  icon: Icon,
  accent = "blue",
}: {
  label: string;
  value: string;
  caption: string;
  icon: ElementType;
  accent?: "blue" | "violet" | "cyan" | "rose";
}) {
  const accents = {
    blue: "from-blue-500/15 to-indigo-500/5 text-blue-600 ring-blue-500/10",
    violet: "from-violet-500/15 to-fuchsia-500/5 text-violet-600 ring-violet-500/10",
    cyan: "from-cyan-500/15 to-sky-500/5 text-cyan-600 ring-cyan-500/10",
    rose: "from-rose-500/15 to-orange-500/5 text-rose-600 ring-rose-500/10",
  };

  return (
    <article className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-900/5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
            {value}
          </p>
          <p className="mt-2 text-xs text-slate-500">{caption}</p>
        </div>
        <span className={`rounded-xl bg-gradient-to-br p-3 ring-1 ${accents[accent]}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <div className="pointer-events-none absolute -bottom-10 -right-8 h-24 w-24 rounded-full bg-blue-400/5 blur-2xl transition-all duration-500 group-hover:bg-blue-400/15" />
    </article>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-600">
        {eyebrow}
      </p>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          {title}
        </h2>
        <p className="text-xs text-slate-500">{description}</p>
      </div>
    </div>
  );
}

function NotConnected({
  icon: Icon,
  title,
  detail,
}: {
  icon: ElementType;
  title: string;
  detail: string;
}) {
  return (
    <div className="flex min-h-36 items-center gap-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5">
      <span className="rounded-xl bg-white p-3 text-slate-400 shadow-sm ring-1 ring-slate-200/70">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="text-sm font-semibold text-slate-700">{title}</p>
        <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">{detail}</p>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const analytics = useDashboardAnalytics();
  const summary = analytics.data;

  const openStages = STAGES.filter(
    (stage) => stage.code >= 1 && stage.code <= 7,
  );

  const stageRows = openStages.map((stage) => {
    const count =
      summary?.countsByStage[String(stage.code)] ??
      summary?.countsByStage[stage.key] ??
      0;

    return {
      key: stage.key,
      label: stage.key
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" "),
      count,
    };
  });

  const maxStageCount = Math.max(1, ...stageRows.map((stage) => stage.count));
  const closingStageCount = [6, 7, 8, 9].reduce((total, code) => {
    const stage = STAGES.find((item) => item.code === code);
    if (!stage) return total;
    return (
      total +
      (summary?.countsByStage[String(code)] ??
        summary?.countsByStage[stage.key] ??
        0)
    );
  }, 0);

  if (analytics.isLoading) {
    return (
      <main className="space-y-6 p-4 md:p-7">
        <div className="h-36 animate-pulse rounded-3xl bg-slate-200/70" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-36 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
      </main>
    );
  }

  if (analytics.isError || !summary) {
    return (
      <main className="p-4 md:p-7">
        <div className="rounded-3xl border border-rose-200 bg-rose-50/80 p-6">
          <p className="text-sm font-semibold text-rose-800">
            Dashboard analytics could not be loaded.
          </p>
          <p className="mt-1 text-sm text-rose-700">
            Check your CRM access and API connection, then refresh the page.
          </p>
          <button
            type="button"
            onClick={() => void analytics.refetch()}
            className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  const committedAndWon =
    (summary.committedRevenueInr ?? 0) + (summary.wonRevenueInr ?? 0);

  return (
    <main className="relative space-y-8 overflow-hidden p-4 md:p-7">
      <div className="pointer-events-none absolute -right-28 -top-32 h-80 w-80 rounded-full bg-indigo-300/20 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 top-72 h-72 w-72 rounded-full bg-sky-300/15 blur-3xl" />

      <section className="relative overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br from-white/95 via-white/80 to-blue-50/80 p-6 shadow-sm shadow-slate-900/5 backdrop-blur-2xl md:p-8">
        <div className="absolute -right-8 -top-16 h-56 w-56 rounded-full border-[30px] border-blue-100/50" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3 py-1 text-xs font-semibold text-blue-700 shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Revenue OS / Overview
            </div>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 md:text-4xl">
              Revenue at a glance.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
              Your live workspace snapshot, built from the CRM analytics feed.
              Track pipeline movement, committed value and conversion health.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start rounded-xl border border-white bg-white/80 px-3 py-2 text-xs font-medium text-slate-600 shadow-sm lg:self-auto">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.12)]" />
            Live analytics
          </div>
        </div>
      </section>

      <section className="relative">
        <SectionHeading
          eyebrow="Performance snapshot"
          title="Your revenue pulse"
          description="Current values from the analytics API"
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Signed & pilot value"
            value={currency(committedAndWon)}
            caption="Committed revenue + won revenue"
            icon={TrendingUp}
            accent="blue"
          />
          <MetricCard
            label="Open pipeline"
            value={currency(summary.openPipelineInr)}
            caption={`${number(summary.activeLeadsCount)} active leads`}
            icon={Layers3}
            accent="violet"
          />
          <MetricCard
            label="Total wins"
            value={number(summary.wins)}
            caption="Closed-won accounts"
            icon={CheckCircle2}
            accent="cyan"
          />
          <MetricCard
            label="Pool-to-win rate"
            value={percentage(summary.poolToWinRate)}
            caption={`Qualified win rate: ${percentage(summary.qualifiedWinRate)}`}
            icon={Target}
            accent="rose"
          />
        </div>
      </section>

      <section className="relative grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl md:p-6">
          <SectionHeading
            eyebrow="Pipeline movement"
            title="Open leads by stage"
            description="Live lead counts · stages 1–7"
          />
          <div className="space-y-5">
            {stageRows.map((stage, index) => {
              const width = (stage.count / maxStageCount) * 100;
              const fills = [
                "from-sky-400 to-blue-500",
                "from-blue-400 to-indigo-500",
                "from-indigo-400 to-violet-500",
                "from-violet-400 to-purple-500",
                "from-purple-400 to-fuchsia-500",
                "from-fuchsia-400 to-pink-500",
                "from-pink-400 to-rose-500",
              ];

              return (
                <div key={stage.key} className="group">
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-700">{stage.label}</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {number(stage.count)}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${fills[index % fills.length]} transition-all duration-700 ease-out group-hover:brightness-110`}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">
            Stage distribution is based on the counts returned by the CRM. Signed,
            pilot and final-stage records are tracked separately.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl md:p-6">
          <SectionHeading
            eyebrow="Conversion quality"
            title="Pipeline health"
            description="Derived from live summary"
          />
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-blue-50/70 p-4">
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-white p-2 text-blue-600 shadow-sm">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-slate-700">Closing-stage leads</span>
              </div>
              <span className="text-lg font-semibold tabular-nums text-slate-900">
                {number(closingStageCount)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-violet-50/70 p-4">
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-white p-2 text-violet-600 shadow-sm">
                  <Target className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-slate-700">Qualified win rate</span>
              </div>
              <span className="text-lg font-semibold tabular-nums text-slate-900">
                {percentage(summary.qualifiedWinRate)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-cyan-50/70 p-4">
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-white p-2 text-cyan-600 shadow-sm">
                  <Activity className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-slate-700">Active leads</span>
              </div>
              <span className="text-lg font-semibold tabular-nums text-slate-900">
                {number(summary.activeLeadsCount)}
              </span>
            </div>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            Verified-contact and callback-compliance metrics are not included in
            the current analytics response.
          </p>
        </div>
      </section>

      <section className="relative grid gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl md:p-6">
          <SectionHeading
            eyebrow="Revenue trends"
            title="Monthly signed & pilot value"
            description="Historical monthly endpoint required"
          />
          <NotConnected
            icon={BarChart3}
            title="Monthly revenue history is not connected yet"
            detail="The current analytics summary provides totals, not month-by-month values. This chart will use the historical API once that endpoint is available."
          />
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl md:p-6">
          <SectionHeading
            eyebrow="Execution"
            title="Team activity"
            description="Calls and demos"
          />
          <NotConnected
            icon={Users}
            title="Team activity feed is not connected yet"
            detail="Call totals, connection rate and demos agreed need the workspace-level call analytics endpoint. No sample figures are being shown as live data."
          />
        </div>
      </section>

      <section className="relative grid gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl md:p-6">
          <SectionHeading
            eyebrow="Latest engagement"
            title="Recent calls"
            description="Call activity feed"
          />
          <NotConnected
            icon={PhoneCall}
            title="Recent calls are not available from this API"
            detail="Connect the workspace call-activity feed to show recent conversations, outcomes and follow-up actions here."
          />
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl md:p-6">
          <SectionHeading
            eyebrow="Upcoming work"
            title="Callbacks & next up"
            description="Callback schedule"
          />
          <NotConnected
            icon={CalendarClock}
            title="Callback schedule needs the leads callback feed"
            detail="The analytics summary does not include callback dates or account-level reminders. This panel will be wired to the leads endpoint rather than populated with invented reminders."
          />
        </div>
      </section>

      <section className="relative rounded-2xl border border-slate-200/80 bg-gradient-to-r from-slate-50/90 to-white/90 p-5 shadow-sm backdrop-blur-xl md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              More insights
            </p>
            <h2 className="mt-1 text-base font-semibold text-slate-900">
              Additional reporting modules
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Plan mix, state distribution, monthly targets and stalled-lead reporting
              require dedicated analytics fields.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
              <Clock3 className="mr-1 inline h-3.5 w-3.5" />
              Callback ageing
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
              <ArrowUpRight className="mr-1 inline h-3.5 w-3.5" />
              Plan & state mix
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
export default DashboardPage;