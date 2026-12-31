import { useMemo } from "react";
import { API_ERROR_CODES, type ApiErrorBody, type ApiErrorCode, type ApiSuccess } from "@aivi/shared";
import { useSignedInSession } from "./session";

export type ClientErrorCode = ApiErrorCode | "NETWORK_ERROR" | "INVALID_RESPONSE";

export interface FieldIssue {
  path: string;
  message: string;
}

/** Every failed request throws this. Branch on `code`; show `message` to the user. */
export class ApiError extends Error {
  override readonly name = "ApiError";

  constructor(
    /** HTTP status, or 0 when no response arrived. */
    readonly status: number,
    readonly code: ClientErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
    readonly requestId?: string
  ) {
    super(message);
  }

  /** 401: the session has ended. The client has already signed the user out. */
  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  /** 403: signed in, but not allowed. Do not retry. */
  get isForbidden(): boolean {
    return this.status === 403;
  }

  /** 409: someone else changed or claimed the lead. Refetch, then let the user retry. */
  get isConflict(): boolean {
    return this.status === 409;
  }

  /** 422: a field or a stage rule was not met. */
  get isValidation(): boolean {
    return this.status === 422;
  }

  /** Per-field problems from a 422, ready to show beside form inputs. */
  get fieldIssues(): FieldIssue[] {
    const issues = this.details?.issues;
    if (!Array.isArray(issues)) return [];
    return issues.filter(
      (issue): issue is FieldIssue =>
        typeof issue === "object" &&
        issue !== null &&
        typeof (issue as FieldIssue).path === "string" &&
        typeof (issue as FieldIssue).message === "string"
    );
  }
}

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  query?: QueryParams;
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface ApiResult<T> {
  data: T;
  meta: ApiSuccess<T>["meta"];
}

export interface ApiClientConfig {
  baseUrl: string | undefined;
  getAccessToken: () => Promise<string>;
  /** Called on 401, before the error is thrown. */
  onUnauthorized: () => void;
}

const FALLBACK_BY_STATUS: Record<number, { code: ApiErrorCode; message: string }> = {
  400: { code: "BAD_REQUEST", message: "The request was not valid." },
  401: { code: "UNAUTHORIZED", message: "Your session has ended. Please sign in again." },
  403: { code: "FORBIDDEN", message: "You don’t have access to this." },
  404: { code: "NOT_FOUND", message: "This item was not found." },
  409: { code: "VERSION_CONFLICT", message: "Someone else changed this. Refresh and try again." },
  422: { code: "VALIDATION_ERROR", message: "Some details need to be corrected." },
  429: { code: "RATE_LIMITED", message: "Too many requests. Wait a moment and try again." },
  503: { code: "SERVICE_UNAVAILABLE", message: "This service is not available right now." }
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSuccess<T>(value: unknown): value is ApiSuccess<T> {
  return isObject(value) && value.ok === true && "data" in value && isObject(value.meta);
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    isObject(value) &&
    value.ok === false &&
    isObject(value.error) &&
    typeof value.error.message === "string" &&
    (API_ERROR_CODES as readonly unknown[]).includes(value.error.code)
  );
}

function toApiError(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    const { code, message, details, requestId } = body.error;
    return new ApiError(status, code, message, details, requestId);
  }
  // For example an HTML error page from the proxy instead of the API's envelope.
  const fallback = FALLBACK_BY_STATUS[status] ?? {
    code: "INTERNAL_ERROR" as const,
    message: "Something went wrong. Please try again."
  };
  return new ApiError(status, fallback.code, fallback.message);
}

function buildUrl(baseUrl: string, path: string, query: QueryParams = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const search = params.toString();
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}${search ? `?${search}` : ""}`;
}

function apiBaseUrl(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  try {
    const url = new URL(base);
    return url.pathname === "" || url.pathname === "/" ? `${base}/api/crm` : base;
  } catch {
    return base === "" || base === "/" ? "/api/crm" : base;
  }
}

export function createApiClient({ baseUrl, getAccessToken, onUnauthorized }: ApiClientConfig) {
  async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
    if (!baseUrl) throw new Error("VITE_API_BASE_URL is not set. Add it to apps/web/.env.");

    const token = await getAccessToken();
    const resolvedBaseUrl = apiBaseUrl(baseUrl);
    const hasBody = options.body !== undefined;
    let response: Response;
    let body: unknown;
    try {
      response = await fetch(buildUrl(resolvedBaseUrl, path, options.query), {
        method,
        headers: {
          ...options.headers,
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          ...(hasBody ? { "Content-Type": "application/json" } : {})
        },
        body: hasBody ? JSON.stringify(options.body) : undefined,
        signal: options.signal
      });
      body = await response.text().then((text) => {
        try {
          return JSON.parse(text) as unknown;
        } catch {
          return undefined;
        }
      });
    } catch (error) {
      // TanStack Query cancels requests on purpose, so let that through unchanged.
      if (options.signal?.aborted) throw error;
      throw new ApiError(0, "NETWORK_ERROR", "Can’t reach the server. Check your connection and try again.");
    }

    if (!response.ok) {
      if (response.status === 401) onUnauthorized();
      throw toApiError(response.status, body);
    }
    if (!isSuccess<T>(body)) {
      throw new ApiError(response.status, "INVALID_RESPONSE", "The server sent an unexpected response.");
    }
    return { data: body.data, meta: body.meta };
  }

  return {
    get: <T>(path: string, options?: Omit<RequestOptions, "body">) => request<T>("GET", path, options),
    post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>("POST", path, { ...options, body }),
    put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>("PUT", path, { ...options, body }),
    patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>("PATCH", path, { ...options, body }),
    delete: <T>(path: string, options?: RequestOptions) => request<T>("DELETE", path, options)
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** API client for the signed-in user. Paths are relative to /api/crm, e.g. `api.get("/accounts")`. */
export function useApiClient(): ApiClient {
  const { getAccessToken, signOut } = useSignedInSession();
  return useMemo(
    () =>
      createApiClient({
        baseUrl: import.meta.env.VITE_API_BASE_URL,
        getAccessToken,
        onUnauthorized: () => void signOut()
      }),
    [getAccessToken, signOut]
  );
}
