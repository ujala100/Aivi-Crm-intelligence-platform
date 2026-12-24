import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { AppError } from "../utils/errors.js";

/**
 * Owner: Praveen (Attendance Module & Admin Dashboard Lead)
 * Planned endpoints (see docs/04_AIVI_CRM_FRD.md §2):
 * - GET  /api/crm/attendance/today
 * - POST /api/crm/attendance/sign-in     (10:30 AM IST cutoff via utils/istDate.ts)
 * - POST /api/crm/attendance/heartbeat   (5-min interval)
 * - POST /api/crm/attendance/sign-out    (shift summary + total_shift_minutes)
 * - GET  /api/crm/attendance             (Admin)
 * - GET  /api/crm/attendance/export      (Admin CSV)
 */
export const attendanceRouter = Router();
attendanceRouter.use(requireFirebaseAuth);

attendanceRouter.all("*", (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Attendance routes pending implementation."));
});
