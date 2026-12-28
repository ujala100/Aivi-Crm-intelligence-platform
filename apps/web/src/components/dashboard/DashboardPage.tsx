                import { useState } from "react";
import {
  IndianRupee, Users, TrendingUp, Percent, PhoneCall, AlertCircle,
  Trophy, CalendarDays,
} from "lucide-react";
import {
  ResponsiveContainer,  Line, XAxis, YAxis, CartesianGrid,
  Tooltip, BarChart, Bar, PieChart, Pie, Cell, FunnelChart, Funnel,
  LabelList, ComposedChart,
} from "recharts";

// UI-only mock data. Replace with API responses later.


const stageData = [
  { stage: "New Lead", count: 85 },
  { stage: "Contacted", count: 68 },
  { stage: "Demo Scheduled", count: 45 },
  { stage: "Negotiation", count: 28 },
  { stage: "Closed Won", count: 18 },
];

const planData = [
  { plan: "Basic", value: 45 },
  { plan: "Pro", value: 30 },
  { plan: "Enterprise", value: 15 },
];

const stateData = [
  { name: "Madhya Pradesh", value: 35 },
  { name: "Maharashtra", value: 25 },
  { name: "Delhi", value: 20 },
  { name: "Gujarat", value: 15 },
  { name: "Others", value: 5 },
];

const funnelData = [
  { stage: "Leads", count: 200 },
  { stage: "Contacted", count: 150 },
  { stage: "Demo", count: 85 },
  { stage: "Negotiation", count: 40 },
  { stage: "Converted", count: 20 },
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
  { title: "Urgent Callbacks", count: 5, description: "Leads waiting for follow-up" },
  { title: "Pending Demos", count: 3, description: "Demos scheduled for today" },
  { title: "High Priority Leads", count: 8, description: "Potential conversion opportunities" },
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
  college: string;
  note: string;
  status: string;
};

const callsByPeriod: Record<CallPeriod, { rows: CallRow[]; logs: CallLog[] }> = {
  Today: {
    rows: [
      { rep: "Ananya", calls: 24, connected: 18, busy: 6, demos: 4 },
      { rep: "Rahul", calls: 20, connected: 14, busy: 6, demos: 3 },
      { rep: "Priya", calls: 16, connected: 12, busy: 4, demos: 2 },
    ],
    logs: [
      { id: "1", time: "10:30 AM", rep: "Ananya", college: "ABC College", note: "Demo scheduled", status: "Connected" },
      { id: "2", time: "11:15 AM", rep: "Rahul", college: "XYZ Institute", note: "Follow-up required", status: "Busy" },
      { id: "3", time: "12:00 PM", rep: "Priya", college: "PQR University", note: "Interested in proposal", status: "Connected" },
    ],
  },

  Yesterday: {
    rows: [
      { rep: "Ananya", calls: 20, connected: 15, busy: 5, demos: 3 },
      { rep: "Rahul", calls: 18, connected: 12, busy: 6, demos: 2 },
    ],
    logs: [
      { id: "4", time: "2:30 PM", rep: "Ananya", college: "LMN College", note: "Proposal discussed", status: "Connected" },
    ],
  },

  "Last 7 Days": {
    rows: [
      { rep: "Ananya", calls: 85, connected: 60, busy: 25, demos: 12 },
      { rep: "Rahul", calls: 72, connected: 50, busy: 22, demos: 10 },
      { rep: "Priya", calls: 65, connected: 45, busy: 20, demos: 8 },
    ],
    logs: [
      { id: "5", time: "Monday, 11:00 AM", rep: "Priya", college: "STU University", note: "Demo completed", status: "Connected" },
    ],
  },
};

const violet = "#8B5CF6";
const palette = ["#8B5CF6", "#A78BFA", "#C4B5FD", "#DDD6FE", "#6D28D9"];
const panel = "rounded-2xl border border-violet-100 bg-white p-5 shadow-sm";
const heading = "text-base font-semibold text-slate-800";
const sub = "mt-1 text-xs text-slate-500";
const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function Empty({ text = "No data available yet" }: { text?: string }) {
  return <div className="flex h-full min-h-[100px] items-center justify-center text-center text-sm text-slate-400">{text}</div>;
}

export function DashboardPage() {
  const [period, setPeriod] = useState<CallPeriod>("Today");
  const { rows, logs } = callsByPeriod[period];
  const calls = rows.reduce((sum, row) => sum + row.calls, 0);
  const connected = rows.reduce((sum, row) => sum + row.connected, 0);
  const demos = rows.reduce((sum, row) => sum + row.demos, 0);
  const rate = calls ? `${Math.round((connected / calls) * 100)}%` : "—";

  const kpis = [
    { title: "Total Revenue", value: money(0), subtitle: "Won revenue", icon: IndianRupee },
    { title: "Active Leads", value: "0", subtitle: "Currently in funnel", icon: Users },
    { title: "Open Pipeline", value: money(0), subtitle: "Potential revenue", icon: TrendingUp },
    { title: "Conversion Rate", value: "0%", subtitle: "Leads converted", icon: Percent },
  ];
  const callKpis = [
    { title: "Total Calls", value: String(calls) },
    { title: "Connected Calls", value: String(connected) },
    { title: "Connection Rate", value: rate },
    { title: "Demos Scheduled", value: String(demos) },
  ];

  return (
    <div className="min-h-screen bg-[#F8F7FC] p-4 text-slate-800 md:p-6">
      <header className="mb-6">
        <p className="text-xs font-medium uppercase tracking-wider text-violet-500">Revenue overview</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">Revenue Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">Track revenue, conversions and team performance</p>
      </header>
<section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Revenue KPIs">
        {kpis.map(({ title, value, subtitle, icon: Icon }, index) => (
          <article key={title} className={index === 0
            ? "rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-500 p-5 text-white shadow-sm"
            : panel}>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{title}</p><Icon size={20} />
            </div>
            <p className="mt-4 text-3xl font-bold">{value}</p>
            <p className={`mt-2 text-xs ${index === 0 ? "text-violet-100" : "text-slate-500"}`}>{subtitle}</p>
          </article>
        ))}
        </section>


      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className={panel}>
          <h2 className={heading}>Lead Status by Stage</h2>
          <p className={sub}>Lead distribution across pipeline stages</p>
          {stageData.length ? (
            <div className="mt-5 space-y-4">
              {stageData.map((item, index) => {
                const max = Math.max(...stageData.map((s) => s.count), 1);
                return <div key={item.stage}>
                  <div className="mb-1 flex justify-between text-sm"><span>{item.stage}</span><span>{item.count}</span></div>
                  <div className="h-2 rounded-full bg-violet-50"><div className="h-full rounded-full" style={{ width: `${item.count / max * 100}%`, backgroundColor: palette[index % palette.length] }} /></div>
                </div>;
              })}
            </div>
          ) : <div className="h-64"><Empty /></div>}
        </section>
        <section className={panel}>
          <h2 className={heading}>Pipeline by Plan</h2>
          <p className={sub}>Potential revenue across plans</p>
          <div className="mt-4 h-64">
            {planData.length ? <ResponsiveContainer width="100%" height="100%">
              <BarChart data={planData}><CartesianGrid stroke="#F1EDFA" vertical={false} /><XAxis dataKey="plan" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="value" fill={violet} radius={[8, 8, 0, 0]} /></BarChart>
            </ResponsiveContainer> : <Empty />}
          </div>
        </section>
        <section className={panel}>
          <h2 className={heading}>Leads by State</h2>
          <p className={sub}>Geographic distribution of leads</p>
          <div className="mt-4 h-64">
            {stateData.length ? <ResponsiveContainer width="100%" height="100%">
              <PieChart><Pie data={stateData} dataKey="value" nameKey="name" innerRadius={65} outerRadius={95} paddingAngle={3}>
                {stateData.map((item, index) => <Cell key={item.name} fill={palette[index % palette.length]} />)}
              </Pie><Tooltip /></PieChart>
            </ResponsiveContainer> : <Empty />}
          </div>
          {stateData.length > 0 && <div className="flex flex-wrap gap-3 text-xs text-slate-500">
            {stateData.map((item, index) => <span key={item.name} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette[index % palette.length] }} />{item.name}</span>)}
          </div>}
        </section>
         <section className={panel}>
  <h2 className={heading}>Conversion Analytics</h2>
  <p className={sub}>Lead conversion across different stages</p>

  <div className="mt-4 h-64">
    {funnelData.length ? (
      <ResponsiveContainer width="100%" height="100%">
        <FunnelChart margin={{ top: 5, right: 100, bottom: 5, left: 5 }}>
          <Tooltip />

          <Funnel
            dataKey="count"
            data={funnelData}
            isAnimationActive
          >
            {funnelData.map((item, index) => (
              <Cell
                key={item.stage}
                fill={palette[index % palette.length]}
              />
            ))}

            <LabelList
              dataKey="stage"
              position="right"
              fill="#475569"
              stroke="none"
            />
          </Funnel>
        </FunnelChart>
      </ResponsiveContainer>
    ) : (
      <Empty />
    )}
  </div>
</section>
        <section className={panel}>
          <div className="flex items-center gap-2"><Trophy size={19} className="text-violet-500" /><h2 className={heading}>Rep Leaderboard</h2></div>
          <p className={sub}>Team performance ranked by revenue</p>
          {reps.length ? <div className="mt-4 space-y-3">{[...reps].sort((a,b) => b.revenue-a.revenue).map((rep, index) => <div key={rep.name} className="flex items-center gap-3 border-b border-violet-50 pb-3 text-sm"><span className="text-violet-500">{index+1}</span><div className="flex-1"><p className="font-medium">{rep.name}</p><p className="text-xs text-slate-500">{rep.calls} calls · {rep.demos} demos · {rep.deals} deals</p></div><span className="font-semibold">{money(rep.revenue)}</span></div>)}</div> : <div className="h-48"><Empty /></div>}
        </section>

        <section className={panel}>
          <h2 className={heading}>Claim &amp; Revenue Analytics</h2>
          <p className={sub}>Monthly claims and revenue trend</p>
          <div className="mt-4 h-48">
            {claimData.length ? <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={claimData}>
                <CartesianGrid stroke="#EDE9FE" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="claims" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="revenue" orientation="right" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar yAxisId="claims" dataKey="claims" fill="#C4B5FD" radius={[6,6,0,0]} />
                <Line yAxisId="revenue" type="monotone" dataKey="revenue" stroke={violet} strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer> : <Empty text="Analytics will appear once data is connected" />}
          </div>
        </section>
      </div>
      <section className="mt-5 rounded-2xl border border-violet-100 bg-white shadow-sm">
        <div className="flex items-center gap-2 p-5"><AlertCircle size={20} className="text-violet-500" /><div><h2 className={heading}>Urgent Callback Alerts</h2><p className={sub}>Follow-ups that need your attention</p></div></div>
        {alerts.length ? <div className="grid gap-3 p-5 sm:grid-cols-3">{alerts.map(alert => <div key={alert.title} className="rounded-xl bg-violet-50 p-4"><div className="flex justify-between text-sm font-medium">{alert.title}<span>{alert.count}</span></div><p className={sub}>{alert.description}</p></div>)}</div> : <div className="h-28 border-t border-violet-50"><Empty text="No alerts available" /></div>}
      </section>

      <section className="mt-5 overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="flex items-center gap-3"><PhoneCall size={22} className="text-violet-600" /><div><h2 className={heading}>Daily Rep Call &amp; Activity Tracker</h2><p className={sub}>Monitor calls, connected conversations and demos</p></div></div>
          <div className="flex rounded-xl bg-violet-50 p-1" aria-label="Call period">
            {(["Today", "Yesterday", "Last 7 Days"] as const).map(option => <button key={option} type="button" aria-pressed={period === option} onClick={() => setPeriod(option)} className={`rounded-lg px-3 py-2 text-xs font-medium transition ${period === option ? "bg-violet-600 text-white" : "text-slate-600 hover:bg-violet-100"}`}>{option}</button>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 border-y border-violet-100 p-5 md:grid-cols-4">
          {callKpis.map(item => <div key={item.title}><p className="text-2xl font-bold text-violet-700">{item.value}</p><p className="mt-1 text-xs text-slate-500">{item.title}</p></div>)}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-violet-50 text-xs uppercase text-slate-500"><tr>{["Sales Rep", "Calls Logged", "Connected", "DNP / Busy", "Demos", "Connect %"].map(label => <th key={label} className="px-5 py-3 font-medium">{label}</th>)}</tr></thead>
            <tbody>{rows.length ? rows.map(row => <tr key={row.rep} className="border-b border-violet-50"><td className="px-5 py-3 font-medium">{row.rep}</td><td className="px-5 py-3">{row.calls}</td><td className="px-5 py-3">{row.connected}</td><td className="px-5 py-3">{row.busy}</td><td className="px-5 py-3">{row.demos}</td><td className="px-5 py-3">{row.calls ? `${Math.round(row.connected / row.calls * 100)}%` : "—"}</td></tr>) : <tr><td colSpan={6} className="py-10 text-center text-slate-400">No call records available for {period.toLowerCase()}</td></tr>}</tbody>
          </table>
        </div>
        <div className="border-t border-violet-100 p-5"><h3 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays size={16} className="text-violet-500" /> Timestamped Call History</h3>
          {logs.length ? <div className="mt-3 space-y-3">{logs.map(log => <div key={log.id} className="rounded-xl border border-violet-100 p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><span>{log.time} · <strong>{log.rep}</strong> called {log.college}</span><span className="rounded-full bg-violet-50 px-2 text-xs text-violet-700">{log.status}</span></div><p className={sub}>{log.note}</p></div>)}</div> : <p className="mt-3 text-sm text-slate-400">No call history available</p>}
        </div>
        </section>
    </div>
  );
}
