import { useCallback, useEffect, useState } from "react";
import {
  attendanceRequest,
  formatIst,
  formatMinutes,
  type AttendanceRecord,
  type GetAccessToken
} from "./attendanceApi.js";
import "./attendance.css";
import { AssociateSignInModal } from "./AssociateSignInModal";

interface TodayResponse {
  date_ist: string;
  attendance: AttendanceRecord | null;
}

interface SignOutResponse {
  attendance: AttendanceRecord;
  shift_summary: {
    calls_logged_today: number;
    connected_calls: number;
    session_duration_minutes: number;
  };
}

interface AttendancePanelProps {
  getAccessToken: GetAccessToken;
  apiBaseUrl?: string;
}

export function AttendancePanel({ getAccessToken, apiBaseUrl = "" }: AttendancePanelProps) {
  const [record, setRecord] = useState<AttendanceRecord | null>(null);
  const [summary, setSummary] = useState<SignOutResponse["shift_summary"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const result = await attendanceRequest<TodayResponse>(getAccessToken, "/api/crm/attendance/today", {}, apiBaseUrl);
      setRecord(result.attendance);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load attendance.");
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, getAccessToken]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!record || record.sign_out_at) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void attendanceRequest<{ attendance: AttendanceRecord }>(
        getAccessToken,
        "/api/crm/attendance/heartbeat",
        { method: "POST" },
        apiBaseUrl
      ).then((result) => setRecord(result.attendance)).catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Attendance heartbeat failed.");
      });
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [apiBaseUrl, getAccessToken, record]);

  async function signIn() {
    setSaving(true);
    setError(null);
    try {
      const result = await attendanceRequest<{ attendance: AttendanceRecord }>(
        getAccessToken, "/api/crm/attendance/sign-in", { method: "POST" }, apiBaseUrl
      );
      setRecord(result.attendance);
      setSummary(null);
      setSignInOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    setSaving(true);
    setError(null);
    try {
      const result = await attendanceRequest<SignOutResponse>(
        getAccessToken, "/api/crm/attendance/sign-out", { method: "POST" }, apiBaseUrl
      );
      setRecord(result.attendance);
      setSummary(result.shift_summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className="attendance-card" aria-busy="true"><p>Loading today’s attendance…</p></section>;

  const active = Boolean(record && !record.sign_out_at);
  return (
    <section className="attendance-card" aria-labelledby="attendance-title">
      <div className="attendance-card__heading">
        <div>
          <p className="attendance-eyebrow">Daily attendance · IST</p>
          <h2 id="attendance-title">Your workday</h2>
        </div>
        <span className={`attendance-status attendance-status--${record?.status ?? "absent"}`}>
          {record?.status === "present" ? "Present" : record?.status === "late" ? "Late" : record?.status === "signed_out" ? "Signed out" : "Not signed in"}
        </span>
      </div>

      {error && <p className="attendance-error" role="alert">{error}</p>}
      <dl className="attendance-facts">
        <div><dt>Signed in</dt><dd>{formatIst(record?.sign_in_at ?? null)}</dd></div>
        <div><dt>Last active</dt><dd>{formatIst(record?.last_seen_at ?? null)}</dd></div>
        {record?.sign_out_at && <div><dt>Signed out</dt><dd>{formatIst(record.sign_out_at)}</dd></div>}
      </dl>

      {!record && <button className="attendance-button" disabled={saving} onClick={() => setSignInOpen(true)}>Sign in for today</button>}
      {active && <button className="attendance-button attendance-button--secondary" disabled={saving} onClick={() => void signOut()}>{saving ? "Signing out…" : "Sign out"}</button>}
      {record?.sign_out_at && <p className="attendance-note">Your attendance for today is complete.</p>}

      {summary && <div className="attendance-summary" aria-live="polite">
        <h3>Shift summary</h3>
        <p><strong>{summary.calls_logged_today}</strong> calls logged</p>
        <p><strong>{summary.connected_calls}</strong> connected calls</p>
        <p><strong>{formatMinutes(summary.session_duration_minutes)}</strong> session duration</p>
      </div>}
      <AssociateSignInModal open={signInOpen} saving={saving} error={error} onOpenChange={setSignInOpen} onConfirm={() => void signIn()} />
    </section>
  );
}
