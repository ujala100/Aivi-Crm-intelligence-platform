import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { webhookLimiter } from "../middleware/rateLimit.js";
import { AppError } from "../utils/errors.js";

/**
 * Owner: Ujala (Dialer Integration, Webhooks & Automation Lead)
 * Planned endpoints (see docs/04_AIVI_CRM_FRD.md §2):
 * - POST /api/crm/webhooks/dialer   (HMAC-SHA256 + ±300s replay + composite idempotency_key)
 * - GET  /api/crm/webhooks/logs     (Admin)
 * - POST /api/crm/dialer/initiate   (Click-to-call adapter stub w/ tel: fallback)
 */
export const webhooksRouter = Router();

webhooksRouter.post("/dialer", webhookLimiter, (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Dialer webhook handler pending implementation."));
});

webhooksRouter.get("/logs", requireFirebaseAuth, (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Webhook log listing pending implementation."));
});
