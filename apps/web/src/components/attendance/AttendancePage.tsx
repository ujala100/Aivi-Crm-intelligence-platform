import { useEffect, useMemo, useState } from "react";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { AttendanceDashboard } from "@/components/admin/AttendanceDashboard";
import { AttendancePanel } from "./AttendancePanel";
import { AssociateSignInModal } from "./AssociateSignInModal";
import { attendanceRequest, type AttendanceRecord, type AttendanceAdminRow } from "./attendanceApi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isAdminRole } from "@/lib/access";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { useSignedInSession } from "@/lib/session";

type AttendanceStatus = "present" | "late" | "absent" | "signed_out";

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  signed_out: "Signed out"
};

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: "border-emerald-500/20 bg-emerald-500/10 text-emerald-700",
  late: "border-amber-500/20 bg-amber-500/10 text-amber-700",
  absent: "border-destructive/20 bg-destructive/10 text-destructive",
  signed_out: "border-border bg-muted text-muted-foreground"
};

const SAMPLE_ROWS: AttendanceAdminRow[] = [
  { id: "r1", uid: "r1", full_name: "Rohan Kapoor", email: "rohan@example.test", date_ist: "2026-12-31", status: "absent", sign_in_status: null, sign_in_at: null, sign_out_at: null, last_seen_at: null, ip_address: null, user_agent: null, total_shift_minutes: 0, calls_logged: 0, connected_calls: 0 },
  { id: "r2", uid: "r2", full_name: "Neha Kulkarni", email: "neha@example.test", date_ist: "2026-12-31", status: "late", sign_in_status: "late", sign_in_at: "2026-12-31T05:15:00.000Z", sign_out_at: null, last_seen_at: null, ip_address: null, user_agent: null, total_shift_minutes: 0, calls_logged: 3, connected_calls: 1 },
  { id: "r3", uid: "r3", full_name: "Meera Iyer", email: "meera@example.test", date_ist: "2026-12-31", status: "signed_out", sign_in_status: "present", sign_in_at: "2026-12-31T04:15:00.000Z", sign_out_at: "2026-12-31T10:30:00.000Z", last_seen_at: null, ip_address: null, user_agent: null, total_shift_minutes: 375, calls_logged: 18, connected_calls: 7 },
  { id: "r4", uid: "r4", full_name: "Alok Verma", email: "alok@example.test", date_ist: "2026-12-31", status: "present", sign_in_status: "present", sign_in_at: "2026-12-31T04:45:00.000Z", sign_out_at: null, last_seen_at: null, ip_address: null, user_agent: null, total_shift_minutes: 0, calls_logged: 12, connected_calls: 5 }
];

type ShiftEntry = { start: number; end?: number; away: number; pausedAt?: number; context: string };

function duration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function Shift() {
  const workspace = useCurrentWorkspace();
  const key = `revenue-shifts-${workspace}`;
  const [entries, setEntries] = useState<ShiftEntry[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]") as ShiftEntry[];
    } catch {
      return [];
    }
  });
  const [now, setNow] = useState(() => Date.now());
  const [notes, setNotes] = useState(false);
  const latest = entries.at(-1);
  const active = Boolean(latest && !latest.end);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  function save(entry: ShiftEntry) {
    const next = active ? [...entries.slice(0, -1), entry] : [...entries, entry];
    setEntries(next);
    localStorage.setItem(key, JSON.stringify(next));
    setNow(Date.now());
  }

  const elapsed = latest ? Math.max(0, (latest.end ?? now) - latest.start) : 0;
  const away = latest ? latest.away + (latest.pausedAt ? Math.max(0, now - latest.pausedAt) : 0) : 0;
  const stamp = (time: number) => new Date(time).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit"
  });

  return (
    <section className="space-y-4 rounded-[20px] border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">My shift · {active ? (latest?.pausedAt ? "Away" : "Working") : "Off shift"}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {latest ? `Started ${stamp(latest.start)} IST` : "Start the timer to record a shift on this device."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {active && latest ? (
            <>
              <Button size="sm" variant="outline" onClick={() => save(latest.pausedAt ? { ...latest, away: latest.away + Date.now() - latest.pausedAt, pausedAt: undefined } : { ...latest, pausedAt: Date.now() })}>
                {latest.pausedAt ? "Resume work" : "Mark away"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setNotes(!notes)}>Add context</Button>
              <Button size="sm" onClick={() => { save({ ...latest, end: Date.now(), away, pausedAt: undefined }); setNotes(false); }}>Check out</Button>
            </>
          ) : <Button size="sm" onClick={() => save({ start: Date.now(), away: 0, context: "" })}>Check in</Button>}
        </div>
      </div>
      {notes && active && latest && (
        <form className="flex gap-2" onSubmit={(event) => {
          event.preventDefault();
          save({ ...latest, context: String(new FormData(event.currentTarget).get("context") ?? "") });
          setNotes(false);
        }}>
          <input className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm" aria-label="Shift context" name="context" placeholder="Travel, client demo or research" defaultValue={latest.context} />
          <Button size="sm">Save</Button>
        </form>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {[elapsed - away, away, elapsed].map((value, index) => (
          <div key={index} className="rounded-xl bg-muted p-4">
            <p className="text-xs text-muted-foreground">{["Work time", "Time away", "Shift duration"][index]}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${index === 0 ? "text-primary" : ""}`}>{duration(value)}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Personal shifts are saved on this device, separately from the team register.</p>
    </section>
  );
}

function SampleAttendance({ workspaceName }: { workspaceName: string }) {
  const counts = useMemo(() => ({
    present: SAMPLE_ROWS.filter((row) => row.status === "present").length,
    late: SAMPLE_ROWS.filter((row) => row.status === "late").length,
    absent: SAMPLE_ROWS.filter((row) => row.status === "absent").length,
    signed_out: SAMPLE_ROWS.filter((row) => row.status === "signed_out").length
  }), []);

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {(["present", "late", "absent", "signed_out"] as const).map((status, index) => (
          <div key={status} className={index === 0 ? "rounded-[20px] bg-gradient-to-br from-primary to-primary-hover p-5 text-primary-foreground" : "rounded-[20px] border border-border bg-card p-5"}>
            <p className={`text-xs font-medium ${index === 0 ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{STATUS_LABEL[status]}</p>
            <p className="mt-2 text-3xl font-bold leading-none tabular-nums">{counts[status]}</p>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-[20px] border border-border bg-card">
        <div className="border-b border-border px-5 py-4"><h2 className="font-semibold">Daily register ({SAMPLE_ROWS.length})</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
              <tr>{["Rep", "Date", "Status", "Signed in", "Signed out", "Calls", "Connected"].map((heading) => <th key={heading} className="px-4 py-3 font-medium">{heading}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SAMPLE_ROWS.map((row) => (
                <tr key={row.uid}>
                  <td className="px-4 py-3"><p className="font-semibold">{row.full_name}</p><p className="text-xs text-muted-foreground">{row.email}</p></td>
                  <td className="px-4 py-3">{row.date_ist}</td>
                  <td className="px-4 py-3"><span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[row.status]}`}>{STATUS_LABEL[row.status]}</span></td>
                  <td className="px-4 py-3">{row.sign_in_at ? new Date(row.sign_in_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                  <td className="px-4 py-3">{row.sign_out_at ? new Date(row.sign_out_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                  <td className="px-4 py-3">{row.calls_logged}</td>
                  <td className="px-4 py-3">{row.connected_calls}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{workspaceName} · Sample attendance records. TODO(api)</p>
    </>
  );
}

export function AttendancePage() {
  const workspace = useCurrentWorkspace();
  const { user, getAccessToken } = useSignedInSession();
  const sample = isSampleMode();
  const admin = isAdminRole(user.role);
  const [modalOpen, setModalOpen] = useState(!admin);
  const [refreshKey, setRefreshKey] = useState(0);
  const workspaceName = WORKSPACE_LABELS[workspace].productName;

  async function signIn(time: string) {
    await attendanceRequest<{ attendance: AttendanceRecord }>(
      getAccessToken,
      "/api/crm/attendance/sign-in",
      { method: "POST", body: JSON.stringify({ check_in_time: time }) },
      ""
    );
    setRefreshKey((value) => value + 1);
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{workspaceName} · {admin ? "Admin only" : "Associate"}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Attendance</h1>
          <p className="mt-1 text-sm text-muted-foreground">Daily sign-in and shift activity · IST</p>
        </div>
        <span className="rounded-[10px] border border-border bg-card px-3 py-2 text-sm font-semibold tabular-nums">Cutoff: 10:30 IST</span>
      </header>

      {sample && <Badge variant="amber">Sample data · live attendance TODO(api)</Badge>}
      {sample ? <SampleAttendance workspaceName={workspaceName} /> : admin ? (
        <AttendanceDashboard getAccessToken={getAccessToken} />
      ) : (
        <AttendancePanel getAccessToken={getAccessToken} refreshKey={refreshKey} />
      )}
      <Shift />
      {!sample && !admin && (
        <AssociateSignInModal
          open={modalOpen}
          workspaceName={workspaceName}
          onOpenChange={setModalOpen}
          onSignIn={signIn}
        />
      )}
    </div>
  );
}
