import type { Response } from "express";
import type { ApiErrorBody, ApiErrorCode, ApiSuccess, PaginationMeta } from "@aivi/shared";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  status = 200,
  pagination?: PaginationMeta
): void {
  const body: ApiSuccess<T> = {
    ok: true,
    data,
    meta: {
      requestId: String(res.locals.requestId ?? "unknown"),
      ...(pagination ? { pagination } : {})
    }
  };
  res.status(status).json(body);
}

export function sendError(res: Response, err: AppError): void {
  const body: ApiErrorBody = {
    ok: false,
    error: {
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
      requestId: String(res.locals.requestId ?? "unknown")
    }
  };
  res.status(err.status).json(body);
}
