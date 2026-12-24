import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { webhookLimiter } from "../middleware/rateLimit.js";
import { AppError } from "../utils/errors.js";

/**
 * Owner: Ujala (Dialer Integration, Webhooks & Automation Lead; Reviewer: Kiran)
 * Planned endpoints (see docs/04_AIVI_CRM_FRD.md §2 & System Architecture §2.4):
 * - POST /api/crm/webhooks/dialer   (HMAC ${timestamp}.${rawBody} + ±300s replay + NULL key if unverified)
 *   - Insert crm_call_logs ONLY for terminal events (isTerminalDialerEvent) using crm_users.dialer_agent_id
 *   - Use ON CONFLICT (idempotency_key) DO UPDATE SET status='received' WHERE status='failed'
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
