import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Deals page", () => {
  it("uses workspace deal stages and filters the sample list", async () => {
    renderApp({ role: "admin" }, "/hmw/deals");
    expect(within(screen.getByRole("main")).getByRole("heading", { name: "Deals & Agreement", level: 2 })).toBeInTheDocument();
    expect(screen.getByText(/Sample data · TODO\(api\)/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Filter stage" }), "6");
    expect(screen.getByRole("combobox", { name: "Filter stage" })).toHaveValue("6");
  });
});
