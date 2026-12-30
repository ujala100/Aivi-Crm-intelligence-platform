import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Attendance page", () => {
  it("switches admins to the team attendance report", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, data: { attendance: [], counts: { present: 0, late: 0, absent: 0, signed_out: 0 }, date_from: "2026-12-31", date_to: "2026-12-31" } })));
    renderApp({ role: "admin" }, "/campus/attendance");
    expect(screen.getByRole("heading", { name: "Attendance", level: 2 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Team" }));
    expect(within(screen.getByRole("main")).getByRole("heading", { name: "Attendance report", level: 2 })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
