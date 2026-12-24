import express from "express";
import cors from "cors";
import helmet from "helmet";
import { getEnv } from "./config/env.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { standardApiLimiter } from "./middleware/rateLimit.js";
import { requireFirebaseAuth } from "./middleware/authJwt.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { sendSuccess } from "./utils/errors.js";
import { healthRouter } from "./routes/health.js";
import { usersRouter } from "./routes/users.js";
import { accountsRouter } from "./routes/accounts.js";
import { callsRouter } from "./routes/calls.js";
import { attendanceRouter } from "./routes/attendance.js";
import { webhooksRouter } from "./routes/webhooks.js";
import { analyticsRouter } from "./routes/analytics.js";
import { configRouter } from "./routes/config.js";
import { eventsRouter } from "./routes/events.js";

/**
 * Security-ordered Express application factory:
 * requestId -> trust proxy -> helmet -> CORS allowlist -> raw-body capture (webhooks)
 * -> JSON parser -> rate limit -> routes (auth + RBAC + Zod) -> 404 -> global error handler
 */
export function createApp(): express.Express {
  const env = getEnv();
  const app = express();

  app.set("trust proxy", env.TRUST_PROXY_HOPS);
  app.disable("x-powered-by");

  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "Idempotency-Key",
        "X-Request-Id"
      ]
    })
  );

  // Capture raw body strictly for HMAC-SHA256 webhook signature verification
  app.use(
    "/api/crm/webhooks/dialer",
    express.raw({ type: "application/json", limit: "256kb" }),
    (req, res, next) => {
      if (Buffer.isBuffer(req.body)) {
        res.locals.rawBody = req.body;
      }
      next();
    }
  );

  app.use(express.json({ limit: "1mb" }));

  // Public health check (mounted before standard rate limiter)
  app.use("/api/crm/health", healthRouter);

  // Authenticated profile shortcut matching FRD contract (/api/crm/me)
  app.get("/api/crm/me", standardApiLimiter, requireFirebaseAuth, (_req, res) => {
    sendSuccess(res, { user: res.locals.user });
  });

  // SSE stream (supports fetch-Bearer OR 30s single-use opaque ticket)
  app.use("/api/crm/events", eventsRouter);

  // Dialer webhooks (uses webhookLimiter + HMAC verification internally)
  app.use("/api/crm/webhooks", webhooksRouter);

  // Standard rate-limited API modules
  app.use("/api/crm/users", standardApiLimiter, usersRouter);
  app.use("/api/crm/accounts/:id/calls", standardApiLimiter, callsRouter);
  app.use("/api/crm/accounts", standardApiLimiter, accountsRouter);
  app.use("/api/crm/attendance", standardApiLimiter, attendanceRouter);
  app.use("/api/crm/analytics", standardApiLimiter, analyticsRouter);
  app.use("/api/crm/config", standardApiLimiter, configRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
