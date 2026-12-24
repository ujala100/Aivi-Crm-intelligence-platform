import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { sensitiveActionLimiter } from "../middleware/rateLimit.js";
import {
  consumeSseTicket,
  issueSseTicket,
  registerSseClient
} from "../services/sseBus.js";
import { AppError, sendSuccess } from "../utils/errors.js";

export const eventsRouter = Router();

/**
 * Optional: Issue a single-use, 30s opaque SSE ticket for native EventSource clients.
 * Never pass raw Firebase ID Tokens in URL query strings.
 */
eventsRouter.post(
  "/ticket",
  sensitiveActionLimiter,
  requireFirebaseAuth,
  (_req, res) => {
    const user = res.locals.user!;
    const ticket = issueSseTicket(user.uid, user.role);
    sendSuccess(res, { ticket, expiresInSec: 30 }, 201);
  }
);

/**
 * SSE stream supporting either:
 * 1) fetch() streaming with Authorization: Bearer <Firebase JWT> (recommended)
 * 2) ?ticket=<single_use_opaque_ticket> from POST /api/crm/events/ticket
 */
eventsRouter.get("/", async (req, res, next) => {
  const ticket = typeof req.query.ticket === "string" ? req.query.ticket.trim() : "";
  if (ticket) {
    const resolved = consumeSseTicket(ticket);
    if (!resolved) {
      next(new AppError(401, "UNAUTHORIZED", "Invalid or expired SSE ticket."));
      return;
    }
    registerSseClient(resolved.uid, resolved.role, res);
    return;
  }

  await requireFirebaseAuth(req, res, (err?: unknown) => {
    if (err) {
      next(err);
      return;
    }
    const user = res.locals.user!;
    registerSseClient(user.uid, user.role, res);
  });
});
