import { useCallback, useEffect, useMemo, useState } from "react";
import {
  attendanceRequest,
  formatIst,
  formatMinutes,
  todayIst,
  type AttendanceAdminRow,
  type GetAccessToken
} from "../attendance/attendanceApi.js";
import "./attendanceDashboard.css";

interface AttendanceResponse {
  date_from: string;
  date_to: string;
  counts: { present: number; late: number; absent: number; signed_out: number };
  attendance: AttendanceAdminRow[];
}

interface AttendanceDashboardProps {
  getAccessToken: GetAccessToken;
  apiBaseUrl?: string;
}

const statusLabel: Record<AttendanceAdminRow["status"], string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  signed_out: "Signed out"
};

export function AttendanceDashboard({ getAccessToken, apiBaseUrl = "" }: AttendanceDashboardProps) {
  const today = useMemo(todayIst, []);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [data, setData] = useState<AttendanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ date_from: from, date_to: to });
      const result = await attendanceRequest<AttendanceResponse>(
        getAccessToken, `/api/crm/attendance?${params}`, {}, apiBaseUrl
      );
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load attendance report.");
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, from, getAccessToken, to]);

  useEffect(() => { void load(); }, [load]);

  async function exportCsv() {
    setExporting(true);
    setError(null);
    try {
      const token = await getAccessToken();
      const params = new URLSearchParams({ date_from: from, date_to: to });
      const response = await fetch(`${apiBaseUrl}/api/crm/attendance/export?${params}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "text/csv" }
      });
      if (!response.ok) {
        const payload = await response.json() as { error?: { message?: string } };
        throw new Error(payload.error?.message || `CSV export failed (${response.status}).`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-${from}-to-${to}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export attendance.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="attendance-dashboard" aria-labelledby="attendance-dashboard-title">
      <header className="attendance-dashboard__header">
        <div>
          <p className="attendance-dashboard__eyebrow">Team operations</p>
          <h2 id="attendance-dashboard-title">Attendance report</h2>
          <p className="attendance-dashboard__subheading">Daily sign-in and shift activity · IST</p>
        </div>
        <button className="attendance-dashboard__export" onClick={() => void exportCsv()} disabled={exporting || loading}>
          {exporting ? "Preparing CSV…" : "Export CSV"}
        </button>
      </header>

      <form className="attendance-dashboard__filters" onSubmit={(event) => { event.preventDefault(); void load(); }}>
        <label>From <input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>To <input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label>
        <button type="submit" disabled={loading}>Apply</button>
      </form>

      {error && <p className="attendance-dashboard__error" role="alert">{error}</p>}

      <div className="attendance-dashboard__metrics" aria-live="polite" aria-busy={loading}>
        {([
          ["Present", data?.counts.present],
          ["Late", data?.counts.late],
          ["Absent", data?.counts.absent],
          ["Signed out", data?.counts.signed_out]
        ] as const).map(([label, value]) => (
          <article className="attendance-metric" key={label}>
            <span>{label}</span>
            <strong>{loading || value === undefined ? "—" : value}</strong>
          </article>
        ))}
      </div>

      <div className="attendance-dashboard__table-wrap" aria-busy={loading}>
        <table className="attendance-dashboard__table">
          <thead><tr>
            <th scope="col">Rep</th><th scope="col">Date</th><th scope="col">Status</th>
            <th scope="col">Signed in</th><th scope="col">Signed out</th>
            <th scope="col">Shift</th><th scope="col">Calls</th><th scope="col">Connected</th>
          </tr></thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="attendance-dashboard__empty">Loading attendance…</td></tr>}
            {!loading && data?.attendance.map((row, index) => (
              <tr key={`${row.uid}-${row.date_ist}-${index}`}>
                <td><strong>{row.full_name}</strong><small>{row.email}</small></td>
                <td>{row.date_ist}</td>
                <td><span className={`attendance-dashboard__status attendance-dashboard__status--${row.status}`}>{statusLabel[row.status]}{row.status === "signed_out" && row.sign_in_status === "late" ? " · Late start" : ""}</span></td>
                <td>{formatIst(row.sign_in_at)}</td>
                <td>{formatIst(row.sign_out_at)}</td>
                <td>{formatMinutes(row.total_shift_minutes)}</td>
                <td>{row.calls_logged}</td>
                <td>{row.connected_calls}</td>
              </tr>
            ))}
            {!loading && data?.attendance.length === 0 && <tr><td colSpan={8} className="attendance-dashboard__empty">No attendance records for this date range.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
