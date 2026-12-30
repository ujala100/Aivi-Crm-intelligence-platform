import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Calls page", () => {
  it("shows sample call activity and changes filter", async () => {
    renderApp({}, "/campus/calls");
    expect(await screen.findByRole("heading", { name: "Calls", level: 2 })).toBeInTheDocument();
    expect(await screen.findByText(/Sample data · TODO\(api\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Connected" }));
    expect(screen.getByRole("button", { name: "Connected" })).toHaveAttribute("aria-pressed", "true");
  });
});
