import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { AppError } from "../utils/errors.js";

/**
 * Owner: Adnan (Backend Core & Database Lead)
 * Planned endpoints (see docs/04_AIVI_CRM_FRD.md §2):
 * - GET  /api/crm/accounts/:id/calls
 * - POST /api/crm/accounts/:id/calls  (immutable append-only + Idempotency-Key + SSE call.logged)
 */
export const callsRouter = Router({ mergeParams: true });
callsRouter.use(requireFirebaseAuth);

callsRouter.all("*", (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Call log routes pending implementation."));
});
