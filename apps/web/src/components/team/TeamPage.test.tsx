import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/renderApp";

describe("Team page", () => {
  it("renders the API-backed roster search", async () => {
    renderApp({ role: "admin" }, "/campus/teams");
    expect(screen.getByRole("heading", { name: "Teams", level: 2 })).toBeInTheDocument();
    const search = screen.getByRole("textbox", { name: "Search team" });
    await userEvent.type(search, "Asha");
    expect(search).toHaveValue("Asha");
  });
});
