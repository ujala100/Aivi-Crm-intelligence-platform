import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderApp } from "@/test/renderApp";
import { NAV_ITEMS } from "./navigation";

const mainNav = () => within(screen.getByRole("navigation", { name: "Main" }));

describe("navigation", () => {
  it("hides admin-only pages from associates", () => {
    renderApp({ role: "associate" }, "/campus/dashboard");
    expect(mainNav().getByRole("link", { name: "Pipeline" })).toBeInTheDocument();
    expect(mainNav().getByRole("link", { name: "Attendance" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Teams" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
  });

  it.each(["admin", "super_admin"] as const)("shows every page to an %s", (role) => {
    renderApp({ role }, "/campus/dashboard");
    for (const item of NAV_ITEMS) {
      const label = item.id === "leads" ? "Colleges" : item.label;
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
  });

  it("explains an admin page opened by an associate through its address", () => {
    renderApp({ role: "associate" }, "/campus/teams");
    expect(screen.getByRole("heading", { name: "This page is for admins" })).toBeInTheDocument();
  });
});

describe("menu drawer", () => {
  it("closes on Escape and returns focus to the menu button", async () => {
    renderApp({}, "/campus/dashboard");
    const menuButton = screen.getByRole("button", { name: "Open menu" });
    await userEvent.click(menuButton);
    expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menuButton).toHaveFocus();
  });

  it("closes after choosing a page", async () => {
    renderApp({}, "/campus/dashboard");
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("link", { name: "Demos" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Demos" })).toBeInTheDocument();
  });
});

describe("workspace access", () => {
  it("redirects signed-in root visitors into their first assigned workspace", () => {
    renderApp({ assignedProducts: ["hmw"] }, "/");
    expect(screen.getByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Account" })).toBeInTheDocument();
  });

  it("keeps the explicit public landing route available", () => {
    vi.stubGlobal("IntersectionObserver", class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    renderApp({}, "/landing");
    expect(document.querySelector("#home h1")).toHaveTextContent(/Give every deal.*next step/);
    expect(screen.getByRole("link", { name: /Sign in/ })).toHaveAttribute("href", "/login");
    vi.unstubAllGlobals();
  });

  it("offers no switcher to someone with one product", () => {
    renderApp({ assignedProducts: ["hmw"] }, "/");
    expect(screen.getByText("HackMyWebsite")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Workspace" })).not.toBeInTheDocument();
  });

  it("blocks a workspace that isn't assigned", () => {
    renderApp({ role: "admin", assignedProducts: ["campus"] }, "/hmw/dashboard");
    expect(screen.getByRole("heading", { name: /don’t have access to this workspace/i })).toBeInTheDocument();
  });

  it("lets a super_admin into both without assignments, and keeps the page when switching", async () => {
    renderApp({ role: "super_admin", assignedProducts: [] }, "/campus/demos");
    await userEvent.click(screen.getByRole("link", { name: "HackMyWebsite" }));
    expect(screen.getByRole("heading", { level: 1, name: "Demos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Account" })).toBeInTheDocument();
  });

  it("gives someone with no products a way to sign out", async () => {
    const { signOut } = renderApp({ assignedProducts: [] }, "/");
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledOnce();
  });
});

describe("hmw wording", () => {
  it.each(NAV_ITEMS.map((item) => item.id))("has no Campus wording on %s", (id) => {
    renderApp({ role: "admin", assignedProducts: ["hmw"] }, `/hmw/${id}`);
    const labels = [...document.querySelectorAll("[aria-label], [placeholder], [title]")].map((element) =>
      ["aria-label", "placeholder", "title"].map((name) => element.getAttribute(name) ?? "").join(" ")
    );
    expect(`${document.body.textContent} ${labels.join(" ")}`).not.toMatch(/campus|college|universit|student|tpo|dean/i);
  });
});

it("clears cached data on sign-out", async () => {
  const { signOut, queryClient } = renderApp({}, "/campus/dashboard");
  queryClient.setQueryData(["user", "u1"], { private: true });
  await userEvent.click(screen.getByRole("button", { name: "Sign Out" }));
  expect(signOut).toHaveBeenCalledOnce();
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
});
