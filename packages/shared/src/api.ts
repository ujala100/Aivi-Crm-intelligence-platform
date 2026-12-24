import type { StageCode } from "./stages.js";
import type { Workspace } from "./workspaces.js";

export const USER_ROLES = ["super_admin", "admin", "associate"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ATTENDANCE_STATUSES = ["present", "late", "signed_out", "absent"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
  meta: {
    requestId: string;
    pagination?: PaginationMeta;
  };
}

export const API_ERROR_CODES = [
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "STAGE_CLAIM_CONFLICT",
  "VERSION_CONFLICT",
  "DUPLICATE_LEAD",
  "VALIDATION_ERROR",
  "STAGE_GATE_FAILED",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE"
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorBody {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: Record<string, unknown>;
    requestId: string;
  };
}

export type CrmSseEvent =
  | {
      type: "account.stage_changed";
      workspace: Workspace;
      accountId: number;
      fromStage: StageCode;
      toStage: StageCode;
      assignedRepUid: string | null;
      version: number;
      timestamp: string;
    }
  | {
      type: "call.logged";
      workspace: Workspace;
      accountId: number;
      repUid: string;
      source: "manual" | "dialer_webhook";
      durationSec: number;
      timestamp: string;
    }
  | {
      type: "attendance.updated";
      uid: string;
      dateIst: string;
      status: AttendanceStatus;
      timestamp: string;
    };
