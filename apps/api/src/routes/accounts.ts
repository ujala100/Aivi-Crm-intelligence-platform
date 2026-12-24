import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { AppError } from "../utils/errors.js";

/**
 * Owner: Adnan (Backend Core & Database Lead)
 * Planned endpoints (see docs/04_AIVI_CRM_FRD.md §2):
 * - GET    /api/crm/accounts
 * - GET    /api/crm/accounts/stage-counts
 * - POST   /api/crm/accounts
 * - GET    /api/crm/accounts/:id
 * - PATCH  /api/crm/accounts/:id              (optimistic lock via version)
 * - DELETE /api/crm/accounts/:id              (soft delete: archived_at = NOW())
 * - GET    /api/crm/accounts/:id/activity
 * - POST   /api/crm/accounts/:id/transition   (SELECT ... FOR UPDATE + Blueprint gating)
 * - POST   /api/crm/accounts/bulk-assign      (Admin)
 * - POST   /api/crm/accounts/reclaim          (Admin, >7 days stalled)
 * - POST   /api/crm/accounts/import           (Admin, optional CSV/legacy import)
 * - GET    /api/crm/accounts/export           (Admin)
 */
export const accountsRouter = Router();
accountsRouter.use(requireFirebaseAuth);

accountsRouter.all("*", (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Accounts routes pending implementation."));
});
