import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

async function renderProvider(env: { dev: boolean; flag: string | undefined }, signedOutElement?: ReactNode) {
  vi.stubEnv("DEV", env.dev);
  vi.stubEnv("PROD", !env.dev);
  vi.stubEnv("VITE_USE_MOCK_AUTH", env.flag);
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubEnv("VITE_FIREBASE_API_KEY", "");
  vi.stubEnv("VITE_FIREBASE_AUTH_DOMAIN", "");
  vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "");
  vi.stubEnv("VITE_FIREBASE_APP_ID", "");
  vi.stubEnv("VITE_FIREBASE_AUTH_PROVIDERS", "");

  const { SessionProvider } = await import("./SessionProvider");
  render(
    <SessionProvider signedOutElement={signedOutElement}>
      <p>Private page</p>
    </SessionProvider>
  );
}

describe("mock sign-in", () => {
  beforeEach(() => {
    vi.resetModules();
    // A stored mock user must not get anyone in either.
    sessionStorage.setItem("aivi.mock-user", "mock_admin");
  });

  it("works in development when the flag is true", async () => {
    await renderProvider({ dev: true, flag: "true" });
   expect(await screen.findByText("Private page", {}, { timeout: 10000 })).toBeInTheDocument();
  });

  it("uses the public fallback instead of the mock sign-in when signed out", async () => {
    sessionStorage.removeItem("aivi.mock-user");
    await renderProvider({ dev: true, flag: "true" }, <h1>Public landing</h1>);
    expect(await screen.findByRole("heading", { name: "Public landing" })).toBeInTheDocument();
    expect(screen.queryByText("Choose a test user to continue.")).not.toBeInTheDocument();
  });

  it.each([
    { name: "in production, even with the flag on", dev: false, flag: "true" },
    { name: "in development without the flag", dev: true, flag: undefined },
    { name: "in development with the flag false", dev: true, flag: "false" }
  ])("is off $name", async ({ dev, flag }) => {
    await renderProvider({ dev, flag });
    expect(screen.getByRole("heading", { name: /sign-in isn’t set up yet/i })).toBeInTheDocument();
    expect(screen.queryByText("Private page")).not.toBeInTheDocument();
  });

  it("refuses to load the mock module in production", async () => {
    vi.stubEnv("DEV", false);
    await expect(import("@/mocks/mockAuth")).rejects.toThrow(/must never load in a production build/);
  });
});
