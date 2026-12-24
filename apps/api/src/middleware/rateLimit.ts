import rateLimit from "express-rate-limit";
import { sendError, AppError } from "../utils/errors.js";

function makeHandler(message: string) {
  return (_req: unknown, res: Parameters<typeof sendError>[0]) => {
    sendError(res, new AppError(429, "RATE_LIMITED", message));
  };
}

export const standardApiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: makeHandler("Too many API requests. Please slow down.")
});

export const sensitiveActionLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: makeHandler("Too many requests to this endpoint. Try again shortly.")
});

export const webhookLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: makeHandler("Webhook rate limit exceeded.")
});
