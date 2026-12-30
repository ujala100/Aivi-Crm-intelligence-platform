import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportAccountsCsv } from "./pipelineApi";

const fetchMock = vi.fn<typeof fetch>();
const getAccessToken = vi.fn(async () => "signed-in-token");
const onUnauthorized = vi.fn();
const createObjectUrl = vi.fn(() => "blob:accounts-export");
const revokeObjectUrl = vi.fn();
const originalCreateObjectUrl = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
const originalRevokeObjectUrl = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectUrl });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectUrl });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  fetchMock.mockReset();
  getAccessToken.mockClear();
  onUnauthorized.mockClear();
  createObjectUrl.mockClear();
  revokeObjectUrl.mockClear();
  if (originalCreateObjectUrl) Object.defineProperty(URL, "createObjectURL", originalCreateObjectUrl);
  else Reflect.deleteProperty(URL, "createObjectURL");
  if (originalRevokeObjectUrl) Object.defineProperty(URL, "revokeObjectURL", originalRevokeObjectUrl);
  else Reflect.deleteProperty(URL, "revokeObjectURL");
});

function options(baseUrl: string | undefined = "https://api.test/api/crm/") {
  return { workspace: "hmw" as const, baseUrl, getAccessToken, onUnauthorized };
}

describe("exportAccountsCsv", () => {
  it("uses the API base URL, workspace, auth header, and safe server filename", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("name\nExample", {
        status: 200,
        headers: { "Content-Disposition": "attachment; filename*=UTF-8''..%2F..%2Faivi%20export.csv" }
      })
    );
    const clickedAnchors: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clickedAnchors.push(this);
    });

    await expect(exportAccountsCsv(options())).resolves.toBe("aivi export.csv");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/api/crm/accounts/export?workspace=hmw",
      { headers: { Authorization: "Bearer signed-in-token", Accept: "text/csv" } }
    );
    expect(clickedAnchors[0]?.download).toBe("aivi export.csv");
    expect(clickedAnchors[0]?.href).toBe("blob:accounts-export");
    expect(revokeObjectUrl).not.toHaveBeenCalled();
  });

  it("falls back to the workspace filename and revokes the download URL after the click", async () => {
    fetchMock.mockResolvedValueOnce(new Response("name\nExample", { status: 200 }));
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await expect(exportAccountsCsv(options())).resolves.toBe("aivi_crm_ModeB_hmw.csv");

    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:accounts-export");
  });

  it("signs out on 401 and reports the API error", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: "Session expired" } }), { status: 401 })
    );

    await expect(exportAccountsCsv(options())).rejects.toThrow("Session expired");
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("surfaces missing API configuration instead of making a malformed request", async () => {
    await expect(exportAccountsCsv({ ...options(), baseUrl: undefined })).rejects.toThrow(
      "VITE_API_BASE_URL is not set"
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
