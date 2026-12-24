import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header("x-request-id");
  const requestId =
    incoming && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)
      ? incoming
      : `req_${crypto.randomUUID()}`;
  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
}
