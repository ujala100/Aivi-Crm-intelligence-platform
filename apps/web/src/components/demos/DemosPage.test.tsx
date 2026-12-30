import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Demos page", () => {
  it("filters sample demos", async () => {
    renderApp({}, "/campus/demos");
    expect(within(screen.getByRole("main")).getByRole("heading", { name: "Demos", level: 2 })).toBeInTheDocument();
    expect(screen.getByText(/Sample data/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "To schedule" }));
    expect(screen.getByRole("button", { name: "To schedule" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Northstar Group")).toBeInTheDocument();
  });
});
