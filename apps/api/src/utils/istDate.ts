import type { AttendanceStatus } from "@aivi/shared";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const LATE_CUTOFF_SECONDS = 10 * 3600 + 30 * 60; // 10:30:00 IST

function toIstShiftedDate(date: Date): Date {
  return new Date(date.getTime() + IST_OFFSET_MS);
}

/** Returns YYYY-MM-DD in Asia/Kolkata (IST). */
export function getDateIst(date: Date = new Date()): string {
  const shifted = toIstShiftedDate(date);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Attendance late-cutoff rule:
 * - sign_in_at <= 10:30:00 IST -> 'present'
 * - sign_in_at >  10:30:00 IST -> 'late'
 */
export function classifySignInStatus(signInAt: Date): Extract<AttendanceStatus, "present" | "late"> {
  const shifted = toIstShiftedDate(signInAt);
  const secondsSinceMidnight =
    shifted.getUTCHours() * 3600 +
    shifted.getUTCMinutes() * 60 +
    shifted.getUTCSeconds();
  return secondsSinceMidnight <= LATE_CUTOFF_SECONDS ? "present" : "late";
}
