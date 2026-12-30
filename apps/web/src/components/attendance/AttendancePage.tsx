import { useState } from "react";
import { AttendanceDashboard } from "@/components/admin/AttendanceDashboard";
import { useSignedInSession } from "@/lib/session";
import { isAdminRole } from "@/lib/access";
import { AttendancePanel } from "./AttendancePanel";

export function AttendancePage() {
  const { user, getAccessToken } = useSignedInSession();
  const admin = isAdminRole(user.role);
  const [view, setView] = useState<"personal" | "team">("personal");
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">Daily attendance and team coverage</p><h2 className="mt-1 text-2xl font-semibold">Attendance</h2></header>
      {admin && <div className="inline-flex rounded-full border border-border/60 bg-card/50 p-1">{(["personal", "team"] as const).map((item) => <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)} className={`rounded-full px-4 py-2 text-xs font-medium capitalize ${view === item ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{item === "personal" ? "My day" : "Team"}</button>)}</div>}
      {admin && view === "team" ? <AttendanceDashboard getAccessToken={getAccessToken} apiBaseUrl={import.meta.env.VITE_API_BASE_URL} /> : <AttendancePanel getAccessToken={getAccessToken} apiBaseUrl={import.meta.env.VITE_API_BASE_URL} />}
    </div>
  );
}
