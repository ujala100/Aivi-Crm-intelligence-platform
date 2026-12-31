import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "@/test/renderApp";
import { makeAccount, startFakeApi } from "@/test/fakeApi";

vi.setConfig({ testTimeout: 15000 });
beforeEach(() => void vi.stubEnv("VITE_USE_MOCK_AUTH", "true"));

describe("Revenue Dashboard", () => {
  it("renders dashboard and sample data notice", async () => {
    renderApp({}, "/campus/dashboard");

    expect(
      await screen.findByRole(
  "heading",
  { name: "Revenue Dashboard" },
  { timeout: 10000 },
),
    ).toBeInTheDocument();

    expect(screen.getByText(/sample data/i)).toBeInTheDocument();
    expect(screen.getByText("Active Leads")).toBeInTheDocument();
    expect(screen.getByText("Open Pipeline")).toBeInTheDocument();
  });

  it("updates call tracker when period changes", async () => {
    renderApp({}, "/campus/dashboard");

    expect(await screen.findByText("60")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Yesterday" }),
    );

    expect(screen.getByText("38")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Last 7 Days" }),
    );

    expect(screen.getByText("222")).toBeInTheDocument();
  });

  it("hides Campus-only charts in HMW workspace", async () => {
    renderApp(
      { role: "admin", assignedProducts: ["hmw"] },
      "/hmw/dashboard",
    );

    expect(
      await screen.findByRole("heading", { name: "Revenue Dashboard" }),
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Leads by State"),
    ).not.toBeInTheDocument();
  });

  it("shows Campus-only charts in Campus workspace", async () => {
    renderApp({}, "/campus/dashboard");

    expect(
      await screen.findByText("Leads by State"),
    ).toBeInTheDocument();
  });

  it("uses workspace-scoped live analytics and live callback queues", async () => {
    const now = Date.now();
    const api = startFakeApi([
      makeAccount(1, { next_callback_at: new Date(now - 86_400_000).toISOString() }),
      makeAccount(2, { next_callback_at: new Date(now + 60_000).toISOString() })
    ]);
    renderApp({}, "/campus/dashboard");

    expect(await screen.findByText("Lead 1")).toBeInTheDocument();
    expect(screen.getByText("Lead 2")).toBeInTheDocument();
    expect(screen.getByText("INR 2.00 L")).toBeInTheDocument();
    expect(api.sent("/analytics/summary").at(-1)?.query.workspace).toBe("campus");
    expect(api.sent("/accounts").some(({ query }) => query.callback_due === "overdue")).toBe(true);
  });
});

