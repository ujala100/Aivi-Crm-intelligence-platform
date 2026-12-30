import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hold, makeAccount, startFakeApi } from "@/test/fakeApi";
import { renderApp } from "@/test/renderApp";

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
