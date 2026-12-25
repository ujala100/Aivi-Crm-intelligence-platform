export type AttendanceStatus = "present" | "late" | "signed_out" | "absent";
export type SignInStatus = "present" | "late" | null;

export interface AttendanceRecord {
  id: string;
  uid: string;
  email: string;
  full_name: string;
  date_ist: string;
  sign_in_at: string | null;
  sign_out_at: string | null;
  last_seen_at: string | null;
  total_shift_minutes: number;
  status: AttendanceStatus;
  ip_address: string | null;
  user_agent: string | null;
}

export interface AttendanceAdminRow extends Omit<AttendanceRecord, "id"> {
  id: string | null;
  sign_in_status: SignInStatus;
  calls_logged: number;
  connected_calls: number;
}

interface SuccessEnvelope<T> {
  ok: true;
  data: T;
}

interface ErrorEnvelope {
  ok: false;
  error?: { message?: string };
}

export type GetAccessToken = () => Promise<string>;

export async function attendanceRequest<T>(
  getAccessToken: GetAccessToken,
  path: string,
  init: RequestInit = {},
  apiBaseUrl = ""
): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers
  });
  const payload = await response.json() as SuccessEnvelope<T> | ErrorEnvelope;
  if (!response.ok || !payload.ok) {
    const message = "error" in payload ? payload.error?.message : undefined;
    throw new Error(message || `Attendance request failed (${response.status}).`);
  }
  return payload.data;
}

export function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export function formatIst(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

export function formatMinutes(minutes: number): string {
  const safeMinutes = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(safeMinutes / 60);
  const remainingMinutes = safeMinutes % 60;
  return hours ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes}m`;
}
