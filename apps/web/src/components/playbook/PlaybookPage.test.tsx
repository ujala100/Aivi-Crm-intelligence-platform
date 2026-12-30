import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Playbook page", () => {
  it("shows sample guides and expands another guide", async () => {
    renderApp({}, "/hmw/playbook");
    expect(within(screen.getByRole("main")).getByRole("heading", { name: "Playbook", level: 2 })).toBeInTheDocument();
    expect(screen.getByText(/Sample data/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Preparing a walkthrough/ }));
    expect(screen.getByRole("button", { name: /Preparing a walkthrough/ })).toHaveAttribute("aria-expanded", "true");
  });
});
