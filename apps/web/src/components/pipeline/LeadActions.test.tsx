import { bulkAssignSchema } from "@aivi/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hold, makeAccount, startFakeApi } from "@/test/fakeApi";
import { renderApp } from "@/test/renderApp";
import { MAX_ASSIGN } from "./useLeadActions";

const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
const click = (name: string | RegExp) => user.click(screen.getByRole("button", { name }));
const column = (name: string) => within(screen.getByRole("region", { name }));
const dialog = () => screen.queryByRole("dialog");
const rowNames = () => screen.queryAllByRole("rowheader").map((cell) => cell.textContent);
const FORBIDDEN = { status: 403, code: "FORBIDDEN", message: "Insufficient role permissions for this action." };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function open(page: "pipeline" | "leads", role: "super_admin" | "admin" | "associate" = "admin", workspace = "campus") {
  renderApp({ role }, `/${workspace}/${page}`);
  await screen.findByText("Lead 1");
}

describe("Archive", () => {
  const isArchive = ({ method }: { method: string }) => method === "DELETE";

  it.each(["pipeline", "leads"] as const)("is hidden from associates on %s", async (page) => {
    startFakeApi([makeAccount(1)]);
    await open(page, "associate");
    expect(screen.queryByRole("button", { name: /archive/i })).not.toBeInTheDocument();
  });

  it("asks first, and sends nothing when cancelled", async () => {
    const api = startFakeApi([makeAccount(1)]);
    await open("pipeline", "super_admin");
    await click("Archive Lead 1");
    expect(dialog()).toHaveAccessibleName("Archive Lead 1?");
    expect(dialog()).toHaveTextContent("You can’t bring it back from this app.");
    await click("Cancel");
    expect(dialog()).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Archive Lead 1" })).toHaveFocus());
    expect(api.requests.some(isArchive)).toBe(false);
  });

  it("removes the card, then refetches only the counts and that column", async () => {
    const success = vi.spyOn(toast, "success");
    const api = startFakeApi([makeAccount(1), makeAccount(2), makeAccount(3, { stage: 9 })]);
    await open("pipeline");
    await screen.findByText("Lead 3");
    api.forget();
    const { promise, release } = hold();
    api.holdWhen = (request) => (isArchive(request) ? promise : undefined);

    await click("Archive Lead 1");
    await click("Archive lead");
    // Nothing changes until the server agrees, and it can't be sent twice.
    expect(screen.getByRole("button", { name: "Archiving…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(success).not.toHaveBeenCalled();

    release();
    await waitFor(() => expect(dialog()).not.toBeInTheDocument());
    expect(success).toHaveBeenCalledWith("Lead 1 archived");
    expect(column("1. Start").queryByText("Lead 1")).not.toBeInTheDocument();
    expect(column("1. Start").getByText("INR 1.00 L")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("region", { name: "1. Start" })).toHaveFocus());
    expect(api.sent("/accounts/1")).toMatchObject([{ method: "DELETE", body: undefined }]);
    expect(api.sent("/accounts").map(({ query }) => query.stage)).toEqual(["1"]);
    expect(api.sent("/accounts/stage-counts")).toHaveLength(3);
  });

  it("removes the row and its selection from the leads table, in hmw too", async () => {
    startFakeApi([makeAccount(1, { workspace: "hmw" }), makeAccount(2, { workspace: "hmw" })]);
    await open("leads", "admin", "hmw");
    await user.click(screen.getByRole("checkbox", { name: "Select all leads on this page" }));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    await click("Archive Lead 1");
    await click("Archive lead");
    await waitFor(() => expect(rowNames()).toEqual(["Lead 2"]));
    expect(await screen.findByText("1 selected")).toBeInTheDocument();
  });

  it("keeps the lead and shows the server's message after a refusal", async () => {
    const api = startFakeApi([makeAccount(1)]);
    await open("leads");
    api.failWhen = (request) => (isArchive(request) ? FORBIDDEN : undefined);
    await click("Archive Lead 1");
    await click("Archive lead");
    expect(await screen.findByRole("alert")).toHaveTextContent(FORBIDDEN.message);
    api.failWhen = () => undefined;
    await click("Archive lead");
    expect(await screen.findByText("No leads yet")).toBeInTheDocument();
  });

  it("refreshes when someone else archived the lead first", async () => {
    const error = vi.spyOn(toast, "error");
    const api = startFakeApi([makeAccount(1), makeAccount(2)]);
    await open("pipeline");
    api.accounts = [makeAccount(2)];
    await click("Archive Lead 1");
    await click("Archive lead");
    await waitFor(() => expect(error).toHaveBeenCalledWith("Account not found or already archived."));
    expect(dialog()).not.toBeInTheDocument();
    expect(screen.queryByText("Lead 1")).not.toBeInTheDocument();
    expect(screen.getByText("Lead 2")).toBeInTheDocument();
  });
});

describe("Bulk Assign", () => {
  const PATH = "/accounts/bulk-assign";
  const select = (name: string) => user.click(screen.getByRole("checkbox", { name }));
  const repField = () => screen.getByRole("combobox", { name: "Rep" });

  async function openAssign() {
    await select("Select all leads on this page");
    await click("Assign to rep");
  }

  async function chooseRep(name: string) {
    await waitFor(() => expect(repField()).toBeEnabled());
    await user.click(repField());
    await user.click(screen.getByRole("option", { name }));
  }

  it("is hidden from associates", async () => {
    startFakeApi([makeAccount(1)]);
    await open("leads", "associate");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /assign/i })).not.toBeInTheDocument();
  });

  it.each(["campus", "hmw"] as const)("assigns leads picked on different pages in %s", async (workspace) => {
    const success = vi.spyOn(toast, "success");
    const leads = Array.from({ length: 11 }, (_, index) => makeAccount(index + 1, { workspace }));
    const api = startFakeApi(leads);
    await open("leads", "super_admin", workspace);
    await select("Select Lead 2");
    await click("Page 2");
    await screen.findByText("Lead 11");
    await select("Select Lead 11");
    await click("Assign to rep");
    expect(dialog()).toHaveAccessibleName("Assign 2 leads");
    expect(dialog()).toHaveTextContent("Leads that already have a rep will move to the new one.");
    expect(screen.getByRole("button", { name: "Assign leads" })).toBeDisabled();

    await waitFor(() => expect(repField()).toBeEnabled());
    await user.click(repField());
    // Only associates in this workspace. The server refuses anyone else.
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(
      workspace === "campus" ? ["Rohan Kapoor", "Neha Kulkarni"] : ["Rohan Kapoor"]
    );
    await user.click(screen.getByRole("option", { name: "Rohan Kapoor" }));
    await click("Assign leads");

    await waitFor(() => expect(success).toHaveBeenCalledWith("2 leads assigned to Rohan Kapoor"));
    const body = api.sent(PATH)[0]?.body;
    expect(body).toEqual({ account_ids: [2, 11], assigned_rep_uid: "r1" });
    expect(bulkAssignSchema.parse(body)).toEqual(body);
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Lead 11/ })).getByText("Rohan Kapoor")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("checkbox", { name: /Select all/ })).toHaveFocus());
  });

  it("keeps the selection when cancelled", async () => {
    const api = startFakeApi([makeAccount(1)]);
    await open("leads");
    await openAssign();
    await click("Cancel");
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Assign to rep" })).toHaveFocus());
    expect(api.sent(PATH)).toHaveLength(0);
  });

  it("keeps the dialog and the chosen rep after a refusal", async () => {
    const message = "Ineligible assignment target.";
    const api = startFakeApi([makeAccount(1)]);
    api.failWhen = ({ path }) => (path === PATH ? { status: 422, code: "VALIDATION_ERROR", message } : undefined);
    await open("leads");
    await openAssign();
    await chooseRep("Neha Kulkarni");
    await click("Assign leads");
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(repField()).toHaveTextContent("Neha Kulkarni");
    expect(within(screen.getByRole("table", { hidden: true })).getByText("Unassigned")).toBeInTheDocument();
  });

  it("clears the selection and refreshes when one of the leads was archived", async () => {
    const error = vi.spyOn(toast, "error");
    const api = startFakeApi([makeAccount(1), makeAccount(2)]);
    await open("leads");
    await openAssign();
    await chooseRep("Neha Kulkarni");
    api.accounts = [makeAccount(1)];
    await click("Assign leads");
    await waitFor(() => expect(dialog()).not.toBeInTheDocument());
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/not found or are archived.*Select the leads again/));
    expect(rowNames()).toEqual(["Lead 1"]);
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
  });

  it("can load the reps again when they fail", async () => {
    const api = startFakeApi([makeAccount(1)]);
    api.failWhen = ({ path }) => (path === "/users" ? FORBIDDEN : undefined);
    await open("leads");
    await openAssign();
    expect(await screen.findByRole("alert")).toHaveTextContent(FORBIDDEN.message);
    api.failWhen = () => undefined;
    await click("Try again");
    await chooseRep("Rohan Kapoor");
    expect(screen.getByRole("button", { name: "Assign leads" })).toBeEnabled();
  });

  it("uses the server's limit", () => {
    const ids = (length: number) => ({ account_ids: Array.from({ length }, (_, i) => i + 1), assigned_rep_uid: "r1" });
    expect(bulkAssignSchema.safeParse(ids(MAX_ASSIGN)).success).toBe(true);
    expect(bulkAssignSchema.safeParse(ids(MAX_ASSIGN + 1)).success).toBe(false);
  });
});
