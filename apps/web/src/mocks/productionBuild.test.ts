// @vitest-environment node
import { fileURLToPath } from "node:url";
import { build, type Rollup } from "vite";
import { expect, it, vi } from "vitest";

it("leaves the mock sign-in and sample leads out of a production build, even when misconfigured", { timeout: 60_000 }, async () => {
  // The two mistakes someone could make on a build server.
  vi.stubEnv("VITE_USE_MOCK_AUTH", "true");
  vi.stubEnv("NODE_ENV", "development");

  const output = (await build({
    configFile: fileURLToPath(new URL("../../vite.config.ts", import.meta.url)),
    logLevel: "silent",
    build: { write: false }
  })) as Rollup.RollupOutput;

  const code = output.output.map((file) => (file.type === "chunk" ? file.code : "")).join("\n");
  expect(code).toContain("Sign-in isn’t set up yet");
  const markers = [
    "mock_admin",
    "admin.mock@example.invalid",
    "aivi.mock-user",
    "mock-token",
    "Choose a test user",
    "mock_rep_",
    "Brass Lantern Institute of Technology",
    "Pixel Mango Studio"
  ];
  for (const marker of markers) {
    expect(code).not.toContain(marker);
  }
});
