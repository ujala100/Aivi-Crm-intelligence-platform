import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { AppError } from "../utils/errors.js";

/**
 * Owner: Tamaghna (Proposed — Analytics API & CSV Export; Partner: Adnan)
 * UI/Dashboard Owner: Ayushi (Revenue Dashboard screens, Call Tracker, E2E QA)
 * Planned endpoint (see docs/04_AIVI_CRM_FRD.md §2):
 * - GET /api/crm/analytics/summary  (Stage 0 & archived excluded; Pool-to-Win + Qualified Win Rate)
 */
export const analyticsRouter = Router();
analyticsRouter.use(requireFirebaseAuth);

analyticsRouter.all("*", (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Analytics routes pending implementation."));
});
