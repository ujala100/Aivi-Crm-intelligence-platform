import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { hold, makeAccount, startFakeApi } from "@/test/fakeApi";
import { renderApp } from "@/test/renderApp";

const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
const table = () => screen.getByRole("table", { name: "Leads" });
const rowNames = () => within(table()).queryAllByRole("rowheader").map((cell) => cell.textContent);
const manyLeads = () => Array.from({ length: 25 }, (_, index) => makeAccount(index + 1));

afterEach(() => vi.unstubAllGlobals());

async function choose(filter: string, option: string) {
  await user.click(screen.getByRole("combobox", { name: filter }));
  await user.click(screen.getByRole("option", { name: option }));
}

it("gets each page and the total from the server", async () => {
  const api = startFakeApi(manyLeads());
  renderApp({ role: "admin" }, "/campus/leads");
  expect(table()).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText(/result/)).not.toBeInTheDocument();

  expect(await screen.findByText("Showing 1–10 of 25 results")).toBeInTheDocument();
  expect(rowNames()).toHaveLength(10);
  expect(screen.queryByText(/sample data/i)).not.toBeInTheDocument();
  expect(api.sent("/accounts").map(({ query }) => query)).toEqual([
    { workspace: "campus", sort: "last_activity_desc", page: "1", limit: "10" }
  ]);

  const { promise, release } = hold();
  api.holdWhen = () => promise;
  await user.click(screen.getByRole("button", { name: "Page 3" }));
  // The page buttons stay, but the old rows don't.
  expect(table()).toHaveAttribute("aria-busy", "true");
  expect(rowNames()).toHaveLength(0);
  expect(screen.getByRole("button", { name: "Page 3" })).toHaveFocus();
  release();
  await waitFor(() => expect(rowNames()).toEqual(["Lead 21", "Lead 22", "Lead 23", "Lead 24", "Lead 25"]));
  expect(api.sent("/accounts")).toHaveLength(2);
});

it("filters on the server and goes back to page 1", async () => {
  const api = startFakeApi([...manyLeads(), makeAccount(26, { stage: 4, assigned_rep_uid: "u1" })]);
  renderApp({ role: "admin" }, "/campus/leads");
  await user.click(await screen.findByRole("button", { name: "Page 2" }));

  await choose("Stage", "4. Scheduling Demo");
  expect(await screen.findByText("Showing 1–1 of 1 result")).toBeInTheDocument();
  await choose("Rep", "Me");
  await choose("Callback due", "Overdue");
  expect(await screen.findByText("No leads match these filters")).toBeInTheDocument();
  expect(api.sent("/accounts").at(-1)?.query).toEqual({
    workspace: "campus",
    stage: "4",
    assigned_rep_uid: "u1",
    callback_due: "overdue",
    sort: "last_activity_desc",
    page: "1",
    limit: "10"
  });

  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(await screen.findByText("Showing 1–10 of 26 results")).toBeInTheDocument();
});

const ownedLeads = () => [
  makeAccount(1, { assigned_rep_uid: "u1" }),
  makeAccount(2, { assigned_rep_uid: "r1" }),
  makeAccount(3, { assigned_rep_uid: "left-the-company" }),
  makeAccount(4)
];

it("shows admins the team's names, and offers only the filters the API supports", async () => {
  const api = startFakeApi(ownedLeads());
  renderApp({ role: "admin" }, "/campus/leads");
  await screen.findAllByRole("rowheader");
  const rows = within(table());
  expect(await rows.findByText("Rohan Kapoor")).toBeInTheDocument();
  for (const rep of ["You", "Another rep", "Unassigned"]) expect(rows.getByText(rep)).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "State" })).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Partner" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("combobox", { name: "Rep" }));
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "All",
    "Unassigned",
    "Me",
    "Alok Verma",
    "Rohan Kapoor",
    "Neha Kulkarni"
  ]);
  await user.click(screen.getByRole("option", { name: "Rohan Kapoor" }));
  await waitFor(() => expect(rowNames()).toEqual(["Lead 2"]));
  expect(api.sent("/accounts").at(-1)?.query.assigned_rep_uid).toBe("r1");
});

it("still shows the leads when the team's names don't load", async () => {
  const api = startFakeApi(ownedLeads());
  api.failWhen = ({ path }) =>
    path === "/users" ? { status: 403, code: "FORBIDDEN", message: "Access denied." } : undefined;
  renderApp({ role: "admin" }, "/campus/leads");
  await screen.findAllByRole("rowheader");
  await waitFor(() => expect(api.sent("/users")).toHaveLength(1));
  expect(within(table()).getAllByText("Another rep")).toHaveLength(2);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("doesn't load the team for associates", async () => {
  const api = startFakeApi(ownedLeads());
  renderApp({ role: "associate" }, "/campus/leads");
  await screen.findAllByRole("rowheader");
  expect(api.sent("/users")).toHaveLength(0);
  await user.click(screen.getByRole("combobox", { name: "Rep" }));
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["All", "Unassigned", "Me"]);
});

it("searches once typing stops, and only from 3 characters", async () => {
  const api = startFakeApi(manyLeads());
  renderApp({ role: "admin" }, "/campus/leads");
  await screen.findAllByRole("rowheader");
  api.forget();
  const search = screen.getByRole("searchbox", { name: "Search college, email or phone" });

  await user.type(search, "le");
  expect(screen.getByText("Type at least 3 characters to search.")).toBeInTheDocument();
  expect(rowNames()).toHaveLength(10);

  await user.type(search, "ad 25");
  await waitFor(() => expect(rowNames()).toEqual(["Lead 25"]));
  expect(screen.queryByText(/Type at least/)).not.toBeInTheDocument();
  expect(api.requests.map(({ query }) => query.q)).toEqual(["lead 25"]);
});

it("shows the server's message and a retry when loading fails", async () => {
  const api = startFakeApi([makeAccount(1)]);
  const message = "You do not have access to the 'campus' workspace.";
  api.failWhen = () => ({ status: 403, code: "FORBIDDEN", message });
  renderApp({ role: "admin" }, "/campus/leads");
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  api.failWhen = () => undefined;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(rowNames()).toEqual(["Lead 1"]));
});

it("has no Campus wording in hmw", async () => {
  startFakeApi([makeAccount(1, { workspace: "hmw" })]);
  renderApp({ role: "admin" }, "/hmw/leads");
  await screen.findAllByRole("rowheader");
  const search = screen.getByRole("searchbox", { name: "Search company, email or phone" });
  const wording = `${document.body.textContent} ${search.getAttribute("placeholder")}`;
  expect(wording.replace("Campus OS", "")).not.toMatch(/campus|college|universit|student|tpo|dean/i);
});
