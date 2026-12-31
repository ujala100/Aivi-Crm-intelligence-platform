import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { renderApp } from "@/test/renderApp";
import { makeAccount, startFakeApi } from "@/test/fakeApi";

beforeEach(() => void vi.stubEnv("VITE_USE_MOCK_AUTH", "true"));

const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
const CLAY_FORT = "Clay Fort Institute of Technology"; // The most recently active lead, so on page 1.
const table = () => screen.getByRole("table", { name: "Leads" });
const rowNames = () => within(table()).getAllByRole("rowheader").map((cell) => cell.textContent);
const bulkActions = () => screen.queryByRole("group", { name: "Bulk actions" });

async function openLeads(role: "admin" | "associate", path = "/campus/leads") {
  renderApp({ role }, path);
  await screen.findAllByRole("rowheader");
}

it("splits the leads into pages without repeating or losing any", async () => {
  await openLeads("admin");
  expect(screen.getByText(/sample data/i)).toBeInTheDocument();
  expect(screen.getByText("Showing 1–10 of 26 results")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

  const seen = rowNames();
  await user.click(screen.getByRole("button", { name: "Next" }));
  seen.push(...rowNames());
  await user.click(screen.getByRole("button", { name: "Page 3" }));
  seen.push(...rowNames());

  expect(screen.getByText("Showing 21–26 of 26 results")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  expect(new Set(seen).size).toBe(26);
});

it("keeps a selection across pages and clears it when a filter changes", async () => {
  await openLeads("admin");
  const selectPage = () => screen.getByRole("checkbox", { name: "Select all leads on this page" });

  await user.click(screen.getByRole("checkbox", { name: `Select ${CLAY_FORT}` }));
  expect(screen.getByText("1 selected")).toBeInTheDocument();
  expect(selectPage()).toBePartiallyChecked();
  expect(screen.getByRole("button", { name: "Export" })).toBeDisabled();

  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(selectPage());
  expect(screen.getByText("11 selected")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Clear selection" }));
  expect(bulkActions()).not.toBeInTheDocument();
  expect(selectPage()).toHaveFocus();

  await user.click(selectPage());
  await user.click(screen.getByRole("combobox", { name: "Stage" }));
  await user.click(screen.getByRole("option", { name: "4. Scheduling Demo" }));
  expect(bulkActions()).not.toBeInTheDocument();
  expect(screen.getByText("Showing 1–2 of 2 results")).toBeInTheDocument();
});

it("assigns sample leads to a rep from this workspace", async () => {
  await openLeads("admin", "/hmw/leads");
  await user.click(screen.getByRole("checkbox", { name: "Select Orbit Threads" }));
  await user.click(screen.getByRole("button", { name: "Assign to rep" }));
  await user.click(screen.getByRole("combobox", { name: "Rep" }));
  // Neha Kulkarni works only in Campus, and admins can't be given leads.
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Ananya Sharma", "Rohan Kapoor"]);
  await user.click(screen.getByRole("option", { name: "Ananya Sharma" }));
  await user.click(screen.getByRole("button", { name: "Assign leads" }));

  expect(bulkActions()).not.toBeInTheDocument();
  const row = within(screen.getByRole("row", { name: /Orbit Threads/ }));
  expect(row.getByText("Ananya Sharma")).toBeInTheDocument();
});

it("gives associates no row selection or bulk actions", async () => {
  await openLeads("associate");
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(bulkActions()).not.toBeInTheDocument();
});

it("opens with the top bar's search, and can be cleared when nothing matches", async () => {
  await openLeads("admin", "/campus/leads?q=clay");
  expect(rowNames()).toEqual([CLAY_FORT]);

  const topBar = screen.getByRole("searchbox", { name: "Search leads" });
  await user.type(topBar, "nothing like this{Enter}");
  expect(screen.getByText("No leads match these filters")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(rowNames()).toHaveLength(10);
});

it("shows skeletons first, and no Campus wording in hmw", async () => {
  renderApp({ role: "admin" }, "/hmw/leads");
  expect(table()).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText(/result/)).not.toBeInTheDocument();

  await screen.findAllByRole("rowheader");
  expect(screen.getByRole("columnheader", { name: "Company" })).toBeInTheDocument();
  const search = screen.getByRole("searchbox", { name: "Search company or contact" });
  const wording = `${document.body.textContent} ${search.getAttribute("placeholder")}`;
  expect(wording.replace("Campus OS", "")).not.toMatch(/campus|college|universit|student|tpo|dean/i);
});

it("shortens the state but keeps the full name and place on hover", async () => {
  await openLeads("admin");
  const row = within(screen.getByRole("row", { name: new RegExp(CLAY_FORT) }));
  expect(row.getByRole("rowheader")).toHaveAttribute("title", CLAY_FORT);
  expect(row.getByText("Gwalior, MP")).toHaveAttribute("title", "Gwalior, Madhya Pradesh");
});

it("opens workspace-aware lead details and switches to card layout", async () => {
  await openLeads("admin");
  await user.click(screen.getByRole("button", { name: `Open details for ${CLAY_FORT}` }));
  expect(await screen.findByRole("dialog", { name: `${CLAY_FORT} details` })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Contacts" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Close drawer" }));
  await user.click(screen.getByRole("tab", { name: "Cards" }));
  expect(screen.getByRole("region", { name: "Lead cards" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: CLAY_FORT })).toBeInTheDocument();
});

it("loads the drawer from the scoped account detail API", async () => {
  const api = startFakeApi([makeAccount(1)]);
  renderApp({ role: "admin" }, "/campus/leads");
  await user.click(await screen.findByRole("button", { name: "Open details for Lead 1" }));
  expect(await screen.findByRole("dialog", { name: "Lead 1 details" })).toBeInTheDocument();
  await waitFor(() => expect(api.sent("/accounts/1")).toHaveLength(1));
  expect(api.sent("/accounts/1")[0]?.query.workspace).toBe("campus");
});
