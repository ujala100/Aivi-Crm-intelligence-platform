import { Router } from "express";
import { z } from "zod";
import type { AttendanceStatus } from "@aivi/shared";
import { getPool, withTransaction } from "../db/pool.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { requireRoles } from "../middleware/rbac.js";
import { broadcastSseEvent } from "../services/sseBus.js";
import { buildCsvRow } from "../utils/csvEscape.js";
import { classifySignInStatus, getDateIst } from "../utils/istDate.js";
import { AppError, sendSuccess } from "../utils/errors.js";

/** Owner: Praveen (Attendance Module & Admin Dashboard Lead). */
export const attendanceRouter = Router();
attendanceRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
attendanceRouter.use(requireFirebaseAuth);

const attendanceDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD.");
const adminRangeSchema = z.object({
  date_from: attendanceDateSchema.optional(),
  date_to: attendanceDateSchema.optional()
});

type AttendanceDbRow = {
  id: string;
  uid: string;
  email: string;
  full_name: string;
  date_ist: string;
  sign_in_at: Date | string | null;
  sign_out_at: Date | string | null;
  last_seen_at: Date | string | null;
  total_shift_minutes: number;
  status: AttendanceStatus;
  ip_address: string | null;
  user_agent: string | null;
};

function asIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function publicAttendance(row: AttendanceDbRow | undefined) {
  if (!row) return null;
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    full_name: row.full_name,
    date_ist: row.date_ist,
    sign_in_at: asIso(row.sign_in_at),
    sign_out_at: asIso(row.sign_out_at),
    last_seen_at: asIso(row.last_seen_at),
    total_shift_minutes: Number(row.total_shift_minutes ?? 0),
    status: row.status,
    ip_address: row.ip_address,
    user_agent: row.user_agent
  };
}

function parseAdminRange(query: unknown): { from: string; to: string } {
  const parsed = adminRangeSchema.parse(query);
  const today = getDateIst();
  const from = parsed.date_from ?? today;
  const to = parsed.date_to ?? from;
  const fromMs = Date.parse(`${from}T00:00:00Z`);
  const toMs = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || new Date(fromMs).toISOString().slice(0, 10) !== from || new Date(toMs).toISOString().slice(0, 10) !== to) {
    throw new AppError(422, "VALIDATION_ERROR", "Attendance dates must be valid calendar dates.");
  }
  if (from > to) throw new AppError(422, "VALIDATION_ERROR", "date_from must be on or before date_to.");
  if ((toMs - fromMs) / 86_400_000 > 30) {
    throw new AppError(422, "VALIDATION_ERROR", "Attendance date ranges may cover at most 31 days.");
  }
  return { from, to };
}

async function getShiftSummary(uid: string, dateIst: string) {
  const result = await getPool().query<{ calls_logged: string; connected_calls: string }>(
    `SELECT COUNT(*)::text AS calls_logged,
            COUNT(*) FILTER (WHERE lower(trim(outcome)) IN ('connected', 'completed', 'answered'))::text AS connected_calls
       FROM crm_call_logs
      WHERE rep_uid = $1
        AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date`,
    [uid, dateIst]
  );
  return {
    calls_logged_today: Number(result.rows[0]?.calls_logged ?? 0),
    connected_calls: Number(result.rows[0]?.connected_calls ?? 0)
  };
}

// Current user's attendance for the server-calculated IST date.
attendanceRouter.get("/today", async (_req, res, next) => {
  try {
    const user = res.locals.user!;
    const dateIst = getDateIst();
    const result = await getPool().query<AttendanceDbRow>(
      `SELECT id, uid, email, full_name, date_ist::text, sign_in_at, sign_out_at,
              last_seen_at, total_shift_minutes, status, host(ip_address) AS ip_address, user_agent
         FROM crm_attendance
        WHERE uid = $1 AND date_ist = $2::date`,
      [user.uid, dateIst]
    );
    sendSuccess(res, { date_ist: dateIst, attendance: publicAttendance(result.rows[0]) });
  } catch (err) {
    next(err);
  }
});

// Idempotent daily sign-in. Express trust proxy is configured in app.ts.
attendanceRouter.post("/sign-in", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const dateIst = getDateIst();
    const result = await getPool().query<AttendanceDbRow>(
      `INSERT INTO crm_attendance
         (uid, email, full_name, date_ist, sign_in_at, last_seen_at, status, ip_address, user_agent)
       VALUES ($1, $2, $3, $4::date, NOW(), NOW(),
               CASE WHEN (NOW() AT TIME ZONE 'Asia/Kolkata')::time <= TIME '10:30:00' THEN 'present' ELSE 'late' END,
               $5::inet, $6)
       ON CONFLICT (uid, date_ist) DO NOTHING
       RETURNING id, uid, email, full_name, date_ist::text, sign_in_at, sign_out_at,
                 last_seen_at, total_shift_minutes, status, host(ip_address) AS ip_address, user_agent`,
      [user.uid, user.email, user.fullName, dateIst, req.ip || null, req.get("user-agent")?.slice(0, 1000) ?? null]
    );
    const inserted = result.rows[0];
    let row = inserted;
    if (!row) {
      const existing = await getPool().query<AttendanceDbRow>(
        `SELECT id, uid, email, full_name, date_ist::text, sign_in_at, sign_out_at,
                last_seen_at, total_shift_minutes, status, host(ip_address) AS ip_address, user_agent
           FROM crm_attendance WHERE uid = $1 AND date_ist = $2::date`,
        [user.uid, dateIst]
      );
      row = existing.rows[0];
    }
    if (!row) throw new AppError(500, "INTERNAL_ERROR", "Could not load today's attendance record.");
    if (inserted) {
      broadcastSseEvent({ type: "attendance.updated", uid: user.uid, dateIst, status: row.status, timestamp: new Date().toISOString() });
    }
    sendSuccess(res, { attendance: publicAttendance(row), already_signed_in: !inserted }, inserted ? 201 : 200);
  } catch (err) {
    next(err);
  }
});

// Client sends this every five minutes while the CRM tab is active.
attendanceRouter.post("/heartbeat", async (_req, res, next) => {
  try {
    const user = res.locals.user!;
    const result = await getPool().query<AttendanceDbRow>(
      `UPDATE crm_attendance
          SET last_seen_at = NOW()
        WHERE uid = $1 AND date_ist = $2::date AND sign_out_at IS NULL
       RETURNING id, uid, email, full_name, date_ist::text, sign_in_at, sign_out_at,
                 last_seen_at, total_shift_minutes, status, host(ip_address) AS ip_address, user_agent`,
      [user.uid, getDateIst()]
    );
    if (!result.rows[0]) {
      throw new AppError(409, "BAD_REQUEST", "Sign in before sending an attendance heartbeat; signed-out sessions cannot be resumed.");
    }
    sendSuccess(res, { attendance: publicAttendance(result.rows[0]) });
  } catch (err) {
    next(err);
  }
});

// Idempotent sign-out and shift summary.
attendanceRouter.post("/sign-out", async (_req, res, next) => {
  try {
    const user = res.locals.user!;
    const dateIst = getDateIst();
    const signedOut = await withTransaction(async (client) => {
      const result = await client.query<AttendanceDbRow>(
        `UPDATE crm_attendance
            SET sign_out_at = NOW(),
                total_shift_minutes = GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - sign_in_at)) / 60)::integer),
                status = 'signed_out'
          WHERE uid = $1 AND date_ist = $2::date AND sign_out_at IS NULL
         RETURNING id, uid, email, full_name, date_ist::text, sign_in_at, sign_out_at,
                   last_seen_at, total_shift_minutes, status, host(ip_address) AS ip_address, user_agent`,
        [user.uid, dateIst]
      );
      if (result.rows[0]) return { row: result.rows[0], changed: true };
      const existing = await client.query<AttendanceDbRow>(
        `SELECT id, uid, email, full_name, date_ist::text, sign_in_at, sign_out_at,
                last_seen_at, total_shift_minutes, status, host(ip_address) AS ip_address, user_agent
           FROM crm_attendance WHERE uid = $1 AND date_ist = $2::date FOR SHARE`,
        [user.uid, dateIst]
      );
      const existingRow = existing.rows[0];
      if (!existingRow) throw new AppError(409, "BAD_REQUEST", "Sign in before signing out.");
      return { row: existingRow, changed: false };
    });
    const summary = await getShiftSummary(user.uid, dateIst);
    if (signedOut.changed) {
      broadcastSseEvent({ type: "attendance.updated", uid: user.uid, dateIst, status: "signed_out", timestamp: new Date().toISOString() });
    }
    sendSuccess(res, {
      attendance: publicAttendance(signedOut.row),
      shift_summary: { ...summary, session_duration_minutes: Number(signedOut.row.total_shift_minutes ?? 0) }
    });
  } catch (err) {
    next(err);
  }
});

async function listAttendance(from: string, to: string) {
  const result = await getPool().query<{
    id: string | null;
    uid: string;
    email: string;
    full_name: string;
    date_ist: string;
    sign_in_at: Date | string | null;
    sign_out_at: Date | string | null;
    last_seen_at: Date | string | null;
    total_shift_minutes: number;
    status: AttendanceStatus;
    ip_address: string | null;
    user_agent: string | null;
    calls_logged: string;
    connected_calls: string;
  }>(
    `WITH dates AS (
       SELECT generate_series($1::date, $2::date, interval '1 day')::date AS date_ist
     ), people AS (
       SELECT uid, email, full_name FROM crm_users WHERE is_active = TRUE
       UNION
       SELECT DISTINCT u.uid, u.email, u.full_name
         FROM crm_users u JOIN crm_attendance a ON a.uid = u.uid
        WHERE a.date_ist BETWEEN $1::date AND $2::date
     ), calls AS (
       SELECT rep_uid, (created_at AT TIME ZONE 'Asia/Kolkata')::date AS date_ist,
              COUNT(*)::text AS calls_logged,
              COUNT(*) FILTER (WHERE lower(trim(outcome)) IN ('connected', 'completed', 'answered'))::text AS connected_calls
         FROM crm_call_logs
        WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date
        GROUP BY rep_uid, (created_at AT TIME ZONE 'Asia/Kolkata')::date
     )
     SELECT a.id, p.uid, p.email, p.full_name, d.date_ist::text,
            a.sign_in_at, a.sign_out_at, a.last_seen_at,
            COALESCE(a.total_shift_minutes, 0) AS total_shift_minutes,
            COALESCE(a.status, 'absent') AS status,
            host(a.ip_address) AS ip_address, a.user_agent,
            COALESCE(c.calls_logged, '0') AS calls_logged,
            COALESCE(c.connected_calls, '0') AS connected_calls
       FROM dates d CROSS JOIN people p
       LEFT JOIN crm_attendance a ON a.uid = p.uid AND a.date_ist = d.date_ist
       LEFT JOIN calls c ON c.rep_uid = p.uid AND c.date_ist = d.date_ist
      ORDER BY d.date_ist DESC, lower(p.full_name), p.uid`,
    [from, to]
  );
  return result.rows.map((row) => {
    const signInAt = row.sign_in_at ? new Date(row.sign_in_at) : null;
    const signInStatus = signInAt ? classifySignInStatus(signInAt) : null;
    return {
      id: row.id,
      uid: row.uid,
      email: row.email,
      full_name: row.full_name,
      date_ist: row.date_ist,
      sign_in_at: asIso(row.sign_in_at),
      sign_out_at: asIso(row.sign_out_at),
      last_seen_at: asIso(row.last_seen_at),
      total_shift_minutes: Number(row.total_shift_minutes ?? 0),
      status: row.status,
      sign_in_status: signInStatus,
      ip_address: row.ip_address,
      user_agent: row.user_agent,
      calls_logged: Number(row.calls_logged),
      connected_calls: Number(row.connected_calls)
    };
  });
}

function isLate(row: { sign_in_status: "present" | "late" | null }): boolean {
  return row.sign_in_status === "late";
}

attendanceRouter.get("/", requireRoles("admin", "super_admin"), async (req, res, next) => {
  try {
    const { from, to } = parseAdminRange(req.query);
    const rows = await listAttendance(from, to);
    const selectedDayRows = rows.filter((row) => row.date_ist === to);
    const counts = {
      present: selectedDayRows.filter((row) => row.status === "present").length,
      late: selectedDayRows.filter(isLate).length,
      absent: selectedDayRows.filter((row) => row.status === "absent").length,
      signed_out: selectedDayRows.filter((row) => row.status === "signed_out").length
    };
    sendSuccess(res, { date_from: from, date_to: to, counts, attendance: rows });
  } catch (err) {
    next(err);
  }
});

attendanceRouter.get("/export", requireRoles("admin", "super_admin"), async (req, res, next) => {
  try {
    const { from, to } = parseAdminRange(req.query);
    const rows = await listAttendance(from, to);
    const csv = [
      buildCsvRow(["Date (IST)", "Name", "Email", "Status", "Sign-in status", "Sign in", "Sign out", "Shift minutes", "Calls logged", "Connected calls", "IP address"]),
      ...rows.map((row) => buildCsvRow([
        row.date_ist, row.full_name, row.email, row.status, row.sign_in_status ?? "",
        row.sign_in_at, row.sign_out_at, row.total_shift_minutes, row.calls_logged,
        row.connected_calls, row.ip_address
      ]))
    ].join("\r\n");
    res.status(200);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="attendance-${from}-to-${to}.csv"`);
    res.send(`\uFEFF${csv}\r\n`);
  } catch (err) {
    next(err);
  }
});
