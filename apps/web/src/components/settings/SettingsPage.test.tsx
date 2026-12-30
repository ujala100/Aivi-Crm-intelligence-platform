import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Settings page", () => {
  it("shows workspace plans and changes preference section", async () => {
    renderApp({ role: "admin" }, "/hmw/settings");
    expect(screen.getByRole("heading", { name: "Settings", level: 2 })).toBeInTheDocument();
    expect(screen.getByText("Builder Pro Annual")).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole("navigation", { name: "Settings sections" })).getByRole("button", { name: "Notifications" }));
    expect(within(screen.getByRole("navigation", { name: "Settings sections" })).getByRole("button", { name: "Notifications" })).toHaveAttribute("aria-pressed", "true");
  });
});
