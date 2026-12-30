import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Meetings page", () => {
  it("shows sample meetings and changes calendar view", async () => {
    renderApp({}, "/hmw/meetings");
    expect(within(screen.getByRole("main")).getByRole("heading", { name: "Meetings", level: 2 })).toBeInTheDocument();
    expect(screen.getByText(/Sample data/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Week" }));
    expect(screen.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
  });
});
