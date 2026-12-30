import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Command search", () => {
  it("filters the accessible page list and navigates", async () => {
    const user = userEvent.setup();
    renderApp({}, "/campus/dashboard");
    await user.click(screen.getByRole("button", { name: "Search pages" }));
    const search = screen.getByRole("textbox", { name: "Search pages" });
    await user.type(search, "meet");
    expect(screen.getByRole("button", { name: "Meetings" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Meetings" }));
    expect(screen.getByRole("heading", { name: "Meetings", level: 1 })).toBeInTheDocument();
  });
});
