import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient } from "./apiClient";

const fetchMock = vi.fn<typeof fetch>();
const onUnauthorized = vi.fn();

function setup() {
  vi.stubGlobal("fetch", fetchMock);
  return createApiClient({
    baseUrl: "http://api.test/api/crm/",
    getAccessToken: async () => "secret-token",
    onUnauthorized
  });
}

function reply(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
}

function errorBody(code: string, details?: object) {
  return { ok: false, error: { code, message: `${code} message`, details, requestId: "req_1" } };
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason
  );
  if (!(error instanceof ApiError)) throw new Error(`Expected an ApiError, got ${String(error)}`);
  return error;
}

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  onUnauthorized.mockReset();
});

describe("apiClient", () => {
  it("adds the CRM API path when VITE_API_BASE_URL contains only the server origin", async () => {
    vi.stubGlobal("fetch", fetchMock);
    reply(200, { ok: true, data: { user: { uid: "u1" } }, meta: { requestId: "r" } });
    const client = createApiClient({
      baseUrl: "http://127.0.0.1:8010",
      getAccessToken: async () => "secret-token",
      onUnauthorized
    });

    await client.get("/me");

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8010/api/crm/me");
  });

  it("unwraps data and pagination, and sends the token only as a header", async () => {
    const pagination = { page: 2, limit: 50, total: 60, totalPages: 2 };
    reply(200, { ok: true, data: { accounts: [] }, meta: { requestId: "r", pagination } });

    const result = await setup().get("/accounts", { query: { workspace: "hmw", page: 2, q: "", stage: undefined } });

    expect(result).toEqual({ data: { accounts: [] }, meta: { requestId: "r", pagination } });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/crm/accounts?workspace=hmw&page=2");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer secret-token");
  });

  it("signs the user out on 401", async () => {
    reply(401, errorBody("UNAUTHORIZED"));
    const error = await failure(setup().get("/me"));
    expect(error.isUnauthorized).toBe(true);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("keeps the user signed in on 403", async () => {
    reply(403, errorBody("FORBIDDEN"));
    expect((await failure(setup().get("/accounts"))).isForbidden).toBe(true);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it.each(["STAGE_CLAIM_CONFLICT", "VERSION_CONFLICT"])("keeps the %s code on 409", async (code) => {
    reply(409, errorBody(code));
    const error = await failure(setup().post("/accounts/1/transition", { version: 1, to_stage: 2 }));
    expect(error.isConflict).toBe(true);
    expect(error).toMatchObject({ code, message: `${code} message`, requestId: "req_1" });
  });

  it("exposes field problems on 422", async () => {
    const issues = [{ path: "name", message: "Too short" }];
    reply(422, errorBody("VALIDATION_ERROR", { issues }));
    const error = await failure(setup().post("/accounts", { name: "" }));
    expect(error.isValidation).toBe(true);
    expect(error.fieldIssues).toEqual(issues);
  });

  it("handles a proxy error page and a dropped connection", async () => {
    reply(502, "<html>Bad gateway</html>");
    expect(await failure(setup().get("/me"))).toMatchObject({ status: 502, code: "INTERNAL_ERROR" });

    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await failure(setup().get("/me"))).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });

  it("rejects a 200 that isn't the API's envelope", async () => {
    reply(200, "<html></html>");
    expect((await failure(setup().get("/me"))).code).toBe("INVALID_RESPONSE");
  });
});
