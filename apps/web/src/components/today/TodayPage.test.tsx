import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeAccount, startFakeApi } from "@/test/fakeApi";
import { renderApp } from "@/test/renderApp";

beforeEach(() => void vi.stubEnv("VITE_USE_MOCK_AUTH", "true"));

describe("Today page", () => {
  it("shows the workspace greeting and callback queues in sample mode", async () => {
    renderApp({ role: "admin" }, "/campus/today");

    expect(await screen.findByRole("heading", { name: /Good (morning|afternoon|evening), Test/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Callbacks & tasks" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Overdue/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Next up" })).toBeInTheDocument();
    expect(screen.getByText(/Sample data/)).toBeInTheDocument();
  });

  it("loads live callbacks and logs a call through the API", async () => {
    const api = startFakeApi([
      makeAccount(1, { next_callback_at: new Date(Date.now() - 86_400_000).toISOString() })
    ]);
    renderApp({ role: "admin" }, "/campus/today");

    expect((await screen.findAllByText("Lead 1")).length).toBeGreaterThan(0);
    expect(api.sent("/accounts").some(({ query }) => query.callback_due === "overdue")).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Log call" })[0]!);
    expect(screen.getByRole("dialog", { name: "Log call" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Outcome"), { target: { value: "connected" } });
    fireEvent.click(screen.getByRole("button", { name: "Save call" }));
    await waitFor(() => expect(api.sent("/accounts/1/calls")).toHaveLength(1));
    expect(api.sent("/accounts/1/calls")[0]?.body).toMatchObject({ channel: "call", outcome: "connected" });
  });
});
