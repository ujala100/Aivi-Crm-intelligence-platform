import { useState } from "react";
import { STAGES, PRICING_SLABS } from "@aivi/shared";
import {
  IndianRupee, Users, TrendingUp, Percent,
  PhoneCall, AlertCircle, Trophy, CalendarDays
} from "lucide-react";
import {
  ResponsiveContainer, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, BarChart, Bar, PieChart, Pie, Cell, ComposedChart
} from "recharts";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";

const stageCounts = [15, 25, 20, 15, 10, 10, 8, 5, 4, 3, 18];


const stateData = [
  { name: "Madhya Pradesh", value: 35 },
  { name: "Maharashtra", value: 25 },
  { name: "Delhi", value: 20 },
  { name: "Gujarat", value: 15 },
  { name: "Others", value: 5 },
];

const claimData = [
  { month: "Jan", claims: 12, revenue: 12000 },
  { month: "Feb", claims: 18, revenue: 18000 },
  { month: "Mar", claims: 15, revenue: 15000 },
  { month: "Apr", claims: 25, revenue: 25000 },
  { month: "May", claims: 30, revenue: 30000 },
  { month: "Jun", claims: 38, revenue: 38000 },
];

const reps = [
  { name: "Ananya", calls: 85, demos: 12, deals: 5, revenue: 25000 },
  { name: "Rahul", calls: 72, demos: 10, deals: 4, revenue: 20000 },
  { name: "Priya", calls: 65, demos: 8, deals: 3, revenue: 15000 },
  { name: "Arjun", calls: 54, demos: 6, deals: 2, revenue: 10000 },
];

const alerts = [
  {
    title: "Urgent Callbacks",
    count: 5,
    description: "Leads waiting for follow-up",
  },
  {
    title: "Pending Demos",
    count: 3,
    description: "Demos scheduled for today",
  },
  {
    title: "High Priority Leads",
    count: 8,
    description: "Potential conversion opportunities",
  },
];

type CallPeriod = "Today" | "Yesterday" | "Last 7 Days";

type CallRow = {
  rep: string;
  calls: number;
  connected: number;
  busy: number;
  demos: number;
};

type CallLog = {
  id: string;
  time: string;
  rep: string;
  company: string;
  note: string;
  status: string;
};

const callsByPeriod: Record<
  CallPeriod,
  { rows: CallRow[]; logs: CallLog[] }
> = {
  Today: {
    rows: [
      { rep: "Ananya", calls: 24, connected: 18, busy: 6, demos: 4 },
      { rep: "Rahul", calls: 20, connected: 14, busy: 6, demos: 3 },
      { rep: "Priya", calls: 16, connected: 12, busy: 4, demos: 2 },
    ],
    logs: [
      {
        id: "1",
        time: "10:30 AM",
        rep: "Ananya",
        company: "ABC Technologies",
        note: "Demo scheduled",
        status: "Connected",
      },
      {
        id: "2",
        time: "11:15 AM",
        rep: "Rahul",
        company: "XYZ Solutions",
        note: "Follow-up required",
        status: "Busy",
      },
      {
        id: "3",
        time: "12:00 PM",
        rep: "Priya",
        company: "PQR Services",
        note: "Interested in proposal",
        status: "Connected",
      },
    ],
  },

  Yesterday: {
    rows: [
      { rep: "Ananya", calls: 20, connected: 15, busy: 5, demos: 3 },
      { rep: "Rahul", calls: 18, connected: 12, busy: 6, demos: 2 },
    ],
    logs: [
      {
        id: "4",
        time: "2:30 PM",
        rep: "Ananya",
        company: "LMN Enterprises",
        note: "Proposal discussed",
        status: "Connected",
      },
    ],
  },

  "Last 7 Days": {
    rows: [
      { rep: "Ananya", calls: 85, connected: 60, busy: 25, demos: 12 },
      { rep: "Rahul", calls: 72, connected: 50, busy: 22, demos: 10 },
      { rep: "Priya", calls: 65, connected: 45, busy: 20, demos: 8 },
    ],
    logs: [
      {
        id: "5",
        time: "Monday, 11:00 AM",
        rep: "Priya",
        company: "STU Enterprises",
        note: "Demo completed",
        status: "Connected",
      },
    ],
  },
};

const violet = "var(--primary)";
const palette = [
  "var(--primary)",
  "color-mix(in srgb, var(--primary) 76%, var(--foreground))",
  "color-mix(in srgb, var(--primary) 62%, var(--card-foreground))",
  "color-mix(in srgb, var(--primary) 45%, var(--background))",
  "color-mix(in srgb, var(--primary) 88%, var(--foreground))",
];

const panel =
  "rounded-2xl border border-border/60 bg-card/60 p-5 text-card-foreground shadow-sm backdrop-blur-xl";

const heading = "text-base font-semibold text-foreground";
const sub = "mt-1 text-xs text-muted-foreground";
const muted = "text-muted-foreground";

const money = (value: number) =>
  `₹${value.toLocaleString("en-IN")}`;

const compactMoney = (v: number) =>
  v >= 100000
    ? `₹${Number((v / 100000).toFixed(1))}L`
    : v >= 1000
      ? `₹${Number((v / 1000).toFixed(1))}k`
      : money(v);

function Empty({
  text = "No data available yet",
}: {
  text?: string;
}) {
  return (
    <div className="flex h-full min-h-[100px] items-center justify-center text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}

export function DashboardPage() {
  const workspace = useCurrentWorkspace();
  const isCampus = workspace === "campus";

  const [period, setPeriod] = useState<CallPeriod>("Today");

 const stageData  = STAGES.map((stage) => ({
    code: stage.code,
    stage: stage.labels[workspace],
    count: stageCounts[stage.code] ?? 0,
    open: stage.includedInOpenPipeline,
    winDenominator: stage.includedInWinRateDenominator,
  }));

    const pricing = PRICING_SLABS[workspace];

  const eligibleOpenLeads = stageData
    .filter((stage) => stage.code !== 0 && stage.open)
    .flatMap((stage) =>
      Array.from({ length: stage.count }, () => stage),
    );

  const planData = pricing.map((slab, index) => {
    const count = eligibleOpenLeads.filter(
      (_, leadIndex) => leadIndex % pricing.length === index,
    ).length;

    return {
      plan: slab.label,
      count,
      value: count * slab.amountInr,
    };
  });

  const wonLeads =
    stageData.find((stage) => stage.code === 10)?.count ?? 0;

  const defaultPrice =
    pricing.find((slab) => slab.isDefault)?.amountInr ?? 0;

  const totalRevenue = wonLeads * defaultPrice;

  const activeLeads = eligibleOpenLeads.length;

  const openPipeline = planData.reduce(
    (sum, plan) => sum + plan.value,
    0,
  );

  const winDenominator = stageData
    .filter(
      (stage) =>
        stage.code !== 0 && stage.winDenominator,
    )
    .reduce((sum, stage) => sum + stage.count, 0);

  const winRate = winDenominator
    ? Math.round((wonLeads / winDenominator) * 100)
    : 0;
  const funnelData = stageData
    .filter((stage) => [1, 2, 5, 8, 10].includes(stage.code))
    .map((stage) => ({
      stage: stage.stage,
      count: stage.count,
    }));

  const maxStageCount = Math.max(
    ...stageData.map((stage) => stage.count),
    1,
  );

  const { rows, logs } = callsByPeriod[period];

  const calls = rows.reduce((sum, row) => sum + row.calls, 0);
  const connected = rows.reduce(
    (sum, row) => sum + row.connected,
    0,
  );
  const demos = rows.reduce((sum, row) => sum + row.demos, 0);

  const rate = calls
    ? `${Math.round((connected / calls) * 100)}%`
    : "—";

  const kpis = [
    {
      title: "Total Revenue",
      value: money(totalRevenue),
      subtitle: "Sample won revenue",
      icon: IndianRupee,
    },
    {
      title: "Active Leads",
      value: String(activeLeads),
      subtitle: "Open pipeline leads",
      icon: Users,
    },
    {
      title: "Open Pipeline",
      value: money(openPipeline),
      subtitle: "Sample potential revenue",
      icon: TrendingUp,
    },
    {
      title: "Win Rate",
      value: `${winRate}%`,
      subtitle: "Won leads / eligible leads",
      icon: Percent,
    },
  ];

  const callKpis = [
    { title: "Total Calls", value: String(calls) },
    { title: "Connected Calls", value: String(connected) },
    { title: "Connection Rate", value: rate },
    { title: "Demos Scheduled", value: String(demos) },
  ];

  return (
    <div className="bg-transparent p-4 text-foreground md:p-6">
      <header className="mb-6">
        <p className="text-xs font-medium uppercase tracking-wider text-primary">
          Revenue overview
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">
          Revenue Dashboard
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track revenue, conversions and team performance
        </p>
        <p className="mt-2 text-sm font-medium text-primary">
          Sample data · TODO(api) · For demonstration purposes only
        </p>
      </header>

      <section
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Revenue KPIs"
      >
        {kpis.map(
          ({ title, value, subtitle, icon: Icon }, index) => (
            <article
              key={title}
              className={
                index === 0
                  ? "rounded-2xl bg-linear-to-br from-highlight-from to-highlight-to p-5 text-primary-foreground shadow-sm"
                  : panel
              }
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">{title}</p>
                <Icon size={20} />
              </div>
              <p className="mt-4 text-3xl font-bold">{value}</p>
              <p
                className={`mt-2 text-xs ${
                  index === 0 ? "text-primary-foreground/80" : muted
                }`}
              >
                {subtitle}
              </p>
            </article>
          ),
        )}
      </section>

     <div className="mt-5 grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
  <div className="min-w-0 space-y-5">
    <section className={panel}>
      <h2 className={heading}>Lead Status by Stage</h2>
      <p className={sub}>
        Lead distribution across pipeline stages
      </p>

      <div className="mt-5 space-y-4">
        {stageData.map((item, index) => (
          <div key={item.code}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{item.stage}</span>
              <span>{item.count}</span>
            </div>

            <div className="h-2 rounded-full bg-muted">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${(item.count / maxStageCount) * 100}%`,
                  backgroundColor: palette[index % palette.length],
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>

    {isCampus && (
      <section className={panel}>
        <h2 className={heading}>Leads by State</h2>
        <p className={sub}>
          Geographic distribution of leads
        </p>

        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart accessibilityLayer>
              <Pie
                data={stateData}
                dataKey="value"
                nameKey="name"
                innerRadius="50%"
                outerRadius="75%"
                paddingAngle={3}
              >
                {stateData.map((item, index) => (
                  <Cell
                    key={item.name}
                    fill={palette[index % palette.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {stateData.map((item, index) => (
            <span
              key={item.name}
              className="flex items-center gap-1"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: palette[index % palette.length],
                }}
              />
              {item.name}
            </span>
          ))}
        </div>
      </section>
    )}

    <section className={panel}>
      <h2 className={heading}>
        Claim &amp; Revenue Analytics
      </h2>
      <p className={sub}>
        Monthly claims and revenue trend
      </p>

      <div className="mt-4 h-48">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={claimData}
            margin={{ left: 0, right: 4 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="month"
              tick={{ fontSize: 11 }}
            />
            <YAxis
              yAxisId="claims"
              width={35}
              tick={{ fontSize: 11 }}
            />
            <YAxis
              yAxisId="revenue"
              orientation="right"
              width={65}
              tickFormatter={(v) =>
                compactMoney(Number(v))
              }
              tick={{ fontSize: 11 }}
            />
            <Tooltip
              formatter={(value, name) =>
                name === "Revenue"
                  ? money(Number(value))
                  : Number(value)
              }
            />
            <Bar
              name="Claims"
              yAxisId="claims"
              dataKey="claims"
              fill="var(--highlight-to)"
              radius={[6, 6, 0, 0]}
            />
            <Line
              yAxisId="revenue"
              name="Revenue"
              type="monotone"
              dataKey="revenue"
              stroke={violet}
              strokeWidth={2}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  </div>

  <div className="min-w-0 space-y-5">
    <section className={panel}>
      <h2 className={heading}>Pipeline by Plan</h2>
      <p className={sub}>
        Potential revenue across plans
      </p>

      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={planData}>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="plan"
              tick={{ fontSize: 11 }}
              interval={0}
              angle={0}
              textAnchor="middle"
              height={40}
            />
            <YAxis
              tickFormatter={(v) =>
                compactMoney(Number(v))
              }
              tick={{ fontSize: 11 }}
              width={65}
            />
            <Tooltip
              formatter={(value) =>
                money(Number(value))
              }
            />
            <Bar
              dataKey="value"
              name="Potential revenue"
              fill={violet}
              radius={[8, 8, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>

    <section className={panel}>
      <h2 className={heading}>Conversion Analytics</h2>
      <p className={sub}>
        Lead counts at selected stages (not a sequential funnel)
      </p>

      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={funnelData}
            layout="vertical"
            margin={{ left: 8, right: 12 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              horizontal={false}
            />
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fontSize: 11 }}
            />
            <YAxis
              type="category"
              dataKey="stage"
              width={125}
              tick={{ fontSize: 11 }}
            />
            <Tooltip />
            <Bar
              dataKey="count"
              name="Leads"
              fill={violet}
              radius={[0, 6, 6, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>

    <section className={panel}>
      <div className="flex items-center gap-2">
        <Trophy size={19} className="text-primary" />
        <h2 className={heading}>Rep Leaderboard</h2>
      </div>
      <p className={sub}>
        Team performance ranked by revenue
      </p>

      <div className="mt-4 space-y-3">
        {[...reps]
          .sort((a, b) => b.revenue - a.revenue)
          .map((rep, index) => (
            <div
              key={rep.name}
              className="flex items-center gap-3 border-b border-border pb-3 text-sm"
            >
              <span className="text-primary">
                {index + 1}
              </span>

              <div className="flex-1">
                <p className="font-medium">{rep.name}</p>
                <p className="text-xs text-muted-foreground">
                  {rep.calls} calls · {rep.demos} demos ·{" "}
                  {rep.deals} deals
                </p>
              </div>

              <span className="font-semibold">
                {money(rep.revenue)}
              </span>
            </div>
          ))}
      </div>
    </section>
  </div>
</div>

      <section className={`mt-5 ${panel}`}>
        <div className="flex items-center gap-2">
          <AlertCircle
            size={20}
            className="text-primary"
          />
          <div>
            <h2 className={heading}>
              Urgent Callback Alerts
            </h2>
            <p className={sub}>
              Follow-ups that need your attention
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {alerts.map((alert) => (
            <div
              key={alert.title}
              className="rounded-xl border border-border/50 bg-card/40 p-4 shadow-sm backdrop-blur-lg"
            >
              <div className="flex justify-between text-sm font-medium">
                {alert.title}
                <span>{alert.count}</span>
              </div>
              <p className={sub}>{alert.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-5 overflow-hidden rounded-2xl border border-border/60 bg-card/60 text-card-foreground shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="flex items-center gap-3">
            <PhoneCall
              size={22}
              className="text-primary"
            />
            <div>
              <h2 className={heading}>
                Daily Rep Call &amp; Activity Tracker
              </h2>
              <p className={sub}>
                Monitor calls, connected conversations and demos
              </p>
            </div>
          </div>

          <div
            className="flex rounded-xl border border-border/50 bg-card/40 p-1 shadow-sm backdrop-blur-lg"
            aria-label="Call period"
          >
            {(
              ["Today", "Yesterday", "Last 7 Days"] as const
            ).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={period === option}
                onClick={() => setPeriod(option)}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                  period === option
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-background"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-y border-border p-5 md:grid-cols-4">
          {callKpis.map((item) => (
            <div key={item.title}>
              <p className="text-2xl font-bold text-primary">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {item.title}
              </p>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
              <tr>
                {[
                  "Sales Rep",
                  "Calls Logged",
                  "Connected",
                  "DNP / Busy",
                  "Demos",
                  "Connect %",
                ].map((label) => (
                  <th
                    key={label}
                    className="px-5 py-3 font-medium"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.rep}
                  className="border-b border-border"
                >
                  <td className="px-5 py-3 font-medium">
                    {row.rep}
                  </td>
                  <td className="px-5 py-3">
                    {row.calls}
                  </td>
                  <td className="px-5 py-3">
                    {row.connected}
                  </td>
                  <td className="px-5 py-3">
                    {row.busy}
                  </td>
                  <td className="px-5 py-3">
                    {row.demos}
                  </td>
                  <td className="px-5 py-3">
                    {row.calls
                      ? `${Math.round(
                          (row.connected / row.calls) * 100,
                        )}%`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarDays
              size={16}
              className="text-primary"
            />
            Timestamped Call History
          </h3>

          {logs.length ? (
            <div className="mt-3 space-y-3">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-border/60 bg-card/40 p-3 text-sm shadow-sm backdrop-blur-lg"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <span>
                      {log.time} ·{" "}
                      <strong>{log.rep}</strong> called{" "}
                      {log.company}
                    </span>
                    <span className="rounded-full bg-muted px-2 text-xs">
                      {log.status}
                    </span>
                  </div>
                  <p className={sub}>{log.note}</p>
                </div>
              ))}
            </div>
          ) : (
            <Empty text="No call history available" />
          )}
        </div>
      </section>
    </div>
  );
}
