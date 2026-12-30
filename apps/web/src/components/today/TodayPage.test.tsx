import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Today page", () => {
  it("shows sample queue and switches its view", async () => {
    renderApp({}, "/campus/today");
    expect(within(screen.getByRole("main")).getByRole("heading", { name: "Today", level: 2 })).toBeInTheDocument();
    expect(screen.getByText(/Sample data/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Overdue" }));
    expect(screen.getByRole("tab", { name: "Overdue" })).toHaveAttribute("aria-selected", "true");
  });
});
