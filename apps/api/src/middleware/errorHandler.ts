import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError, sendError } from "../utils/errors.js";

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, "NOT_FOUND", "Endpoint not found."));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(res, err);
    return;
  }

  if (err instanceof ZodError) {
    sendError(
      res,
      new AppError(422, "VALIDATION_ERROR", "Request validation failed.", {
        issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
      })
    );
    return;
  }

  // Handle malformed JSON from express.json()
  if (typeof err === "object" && err !== null && "type" in err && err.type === "entity.parse.failed") {
    sendError(res, new AppError(400, "BAD_REQUEST", "Malformed JSON request body."));
    return;
  }

  console.error(`[${String(res.locals.requestId ?? "unknown")}] Unhandled API error:`, err);
  sendError(res, new AppError(500, "INTERNAL_ERROR", "An unexpected internal error occurred."));
}
