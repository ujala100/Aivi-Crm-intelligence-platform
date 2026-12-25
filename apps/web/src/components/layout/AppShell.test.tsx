import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AppRoutes } from "@/App";
import type { SessionUser } from "@/lib/access";
import { SessionContext } from "@/lib/session";
import { UserQueryProvider } from "@/lib/UserQueryProvider";
import { NAV_ITEMS } from "./navigation";

function renderApp(user: Partial<SessionUser>, path: string) {
  const signOut = vi.fn(async () => {});
  let queryClient: QueryClient | undefined;
  function GrabClient() {
    queryClient = useQueryClient();
    return null;
  }
  render(
    <SessionContext
      value={{
        status: "signed_in",
        user: {
          uid: "u1",
          email: "u1@example.invalid",
          fullName: "Test Person",
          role: "associate",
          assignedProducts: ["campus", "hmw"],
          ...user
        },
        getAccessToken: async () => "token",
        signOut
      }}
    >
      <UserQueryProvider>
        <GrabClient />
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </UserQueryProvider>
    </SessionContext>
  );
  return { signOut, queryClient: queryClient! };
}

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
    for (const item of NAV_ITEMS) expect(screen.getByRole("link", { name: item.label })).toBeInTheDocument();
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
    expect(screen.getByRole("button", { name: "Add Lead" })).toBeInTheDocument();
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
