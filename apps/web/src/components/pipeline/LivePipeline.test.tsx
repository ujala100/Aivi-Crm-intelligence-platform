import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { focusManager } from "@tanstack/react-query";
import { toast } from "sonner";
import { afterEach, expect, it, vi } from "vitest";
import { hold, makeAccount, startFakeApi, type FakeRequest } from "@/test/fakeApi";
import { renderApp } from "@/test/renderApp";

const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
const column = (name: string) => within(screen.getByRole("region", { name }));
const stageOf = (name: string) => screen.getByRole("combobox", { name: `Stage of ${name}` });
const isMove = ({ method }: FakeRequest) => method === "POST";
const stagesFetched = (api: ReturnType<typeof startFakeApi>) => api.sent("/accounts").map(({ query }) => query.stage);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  focusManager.setFocused(undefined);
});

async function openBoard(path = "/campus/pipeline", role: "admin" | "associate" = "admin") {
  renderApp({ role }, path);
  await screen.findByText("Lead 1");
}

async function chooseStage(lead: string, stage: string) {
  await user.click(stageOf(lead));
  await user.click(screen.getByRole("option", { name: stage }));
}

it("shows skeletons, never zeros, until the server answers", async () => {
  const api = startFakeApi([makeAccount(1)]);
  const { promise, release } = hold();
  api.holdWhen = () => promise;
  renderApp({ role: "admin" }, "/campus/pipeline");

  expect(screen.getByRole("region", { name: "Pipeline board" })).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("main").textContent).not.toMatch(/\b0\b(?!\.)/);
  expect(screen.queryByText("No leads")).not.toBeInTheDocument();
  release();
  expect(await screen.findByText("Lead 1")).toBeInTheDocument();
  expect(screen.queryByText(/sample data/i)).not.toBeInTheDocument();
});

it("takes totals from the server, loads 50 cards at a time, and skips empty stages", async () => {
  const api = startFakeApi(Array.from({ length: 60 }, (_, index) => makeAccount(index + 1)));
  await openBoard();

  const start = column("1. Start");
  expect(start.getByText("60")).toBeInTheDocument();
  expect(start.getByText("INR 60.00 L")).toBeInTheDocument();
  expect(start.getAllByRole("heading", { level: 3 })).toHaveLength(50);
  expect(api.sent("/accounts").map(({ query }) => query)).toEqual([
    { workspace: "campus", stage: "1", sort: "next_callback_asc", page: "1", limit: "50" }
  ]);
  // All, overdue and stalled. The column totals reuse the first.
  expect(api.sent("/accounts/stage-counts")).toHaveLength(3);

  await user.click(start.getByRole("button", { name: "Show more: 1. Start" }));
  await waitFor(() => expect(start.getAllByRole("heading", { level: 3 })).toHaveLength(60));
  expect(start.queryByRole("button", { name: /Show more/ })).not.toBeInTheDocument();
});

it("loads a column only when it comes near the screen", async () => {
  const observers = new Map<Element, (isIntersecting: boolean) => void>();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe(element: Element) {
        observers.set(element, (isIntersecting) => this.callback([{ isIntersecting }]));
      }
      disconnect() {}
    }
  );
  const api = startFakeApi([makeAccount(1), makeAccount(2, { stage: 9 })]);
  renderApp({ role: "admin" }, "/campus/pipeline");
  await screen.findByText("INR 2.00 L");
  await user.click(screen.getByRole("tab", { name: "All deals" }));
  expect(api.sent("/accounts")).toHaveLength(0);

  act(() => observers.get(screen.getByRole("region", { name: "9. Free Pilot Session" }))!(true));
  expect(await screen.findByText("Lead 2")).toBeInTheDocument();
  expect(stagesFetched(api)).toEqual(["9"]);
});

it("moves a card only after the server agrees, then refetches the counts and two columns", async () => {
  const success = vi.spyOn(toast, "success");
  const api = startFakeApi([
    makeAccount(1, { version: 7 }),
    makeAccount(2),
    makeAccount(3, { stage: 4 }),
    makeAccount(4, { stage: 9 })
  ]);
  await openBoard();
  await user.click(screen.getByRole("tab", { name: "All deals" }));
  await screen.findByText("Lead 4");
  api.forget();
  const { promise, release } = hold();
  api.holdWhen = (request) => (isMove(request) ? promise : undefined);

  await chooseStage("Lead 1", "4. Scheduling Demo");
  expect(column("1. Start").getByText("Lead 1")).toBeInTheDocument();
  expect(stageOf("Lead 1")).toBeDisabled();
  expect(stageOf("Lead 2")).toBeEnabled();
  expect(success).not.toHaveBeenCalled();

  release();
  expect(await column("4. Scheduling Demo").findByText("Lead 1")).toBeInTheDocument();
  expect(column("1. Start").queryByText("Lead 1")).not.toBeInTheDocument();
  await waitFor(() => expect(success).toHaveBeenCalledWith("Lead 1 moved to 4. Scheduling Demo"));
  await waitFor(() => expect(screen.getByRole("region", { name: "1. Start" })).toHaveFocus());
  expect(stageOf("Lead 1")).toBeEnabled();

  expect(api.sent("/accounts/1/transition").map(({ body }) => body)).toEqual([{ version: 7, to_stage: 4 }]);
  expect(stagesFetched(api).sort()).toEqual(["1", "4"]);
  expect(api.sent("/accounts/stage-counts")).toHaveLength(3);
});

it("loads the new column when a lead moves to a stage that was empty", async () => {
  startFakeApi([makeAccount(1)]);
  await openBoard();
  await chooseStage("Lead 1", "2. Follow-up");
  expect(await column("2. Follow-up").findByText("Lead 1")).toBeInTheDocument();
  expect(column("1. Start").getByText("No leads")).toBeInTheDocument();
});

it.each([
  [403, "FORBIDDEN", "Only an admin can move deals backward."],
  [422, "STAGE_GATE_FAILED", "Advancing from Stage 1 requires a verified phone number."],
  [429, "RATE_LIMITED", "Too many API requests. Please slow down."]
])("shows the server's message for a %d and leaves the card alone", async (status, code, message) => {
  const error = vi.spyOn(toast, "error");
  const api = startFakeApi([makeAccount(1)]);
  await openBoard();
  api.forget();
  api.failWhen = (request) => (isMove(request) ? { status, code, message } : undefined);

  await chooseStage("Lead 1", "8. MOU Signed");
  await waitFor(() => expect(error).toHaveBeenCalledWith(message));
  expect(column("1. Start").getByText("Lead 1")).toBeInTheDocument();
  await waitFor(() => expect(stageOf("Lead 1")).toBeEnabled());
  expect(api.requests).toHaveLength(1);
});

it("shows the server's message for a 409 and refetches everything", async () => {
  const error = vi.spyOn(toast, "error");
  const api = startFakeApi([makeAccount(1), makeAccount(2, { stage: 9 })]);
  await openBoard();
  await user.click(screen.getByRole("tab", { name: "All deals" }));
  await screen.findByText("Lead 2");
  api.forget();
  const message = "This lead was updated by someone else. Refresh and try again.";
  api.failWhen = (request) => (isMove(request) ? { status: 409, code: "VERSION_CONFLICT", message } : undefined);
  // What the other person did.
  api.accounts = [makeAccount(1, { stage: 3, version: 2 }), makeAccount(2, { stage: 9 })];

  await chooseStage("Lead 1", "2. Follow-up");
  expect(await column("3. Email Sent").findByText("Lead 1")).toBeInTheDocument();
  await waitFor(() => expect(error).toHaveBeenCalledWith(message));
  expect(stagesFetched(api)).toContain("9");
  expect(api.sent("/accounts/stage-counts")).toHaveLength(3);
});

it("asks for a reason before Stage 0, and can be cancelled", async () => {
  const api = startFakeApi([makeAccount(1)]);
  await openBoard();
  await user.click(screen.getByRole("tab", { name: "All deals" }));

  await chooseStage("Lead 1", "0. Not Interested");
  expect(screen.getByRole("dialog", { name: "Move to 0. Not Interested" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(stageOf("Lead 1")).toHaveFocus());
  expect(api.requests.some(isMove)).toBe(false);

  await chooseStage("Lead 1", "0. Not Interested");
  expect(screen.getByRole("button", { name: "Move lead" })).toBeDisabled();
  await user.click(screen.getByRole("combobox", { name: "Reason" }));
  await user.click(screen.getByRole("option", { name: "No Response" }));
  await user.click(screen.getByRole("button", { name: "Move lead" }));
  expect(await column("0. Not Interested").findByText("Lead 1")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(api.requests.find(isMove)?.body).toEqual({ version: 1, to_stage: 0, disqualified_reason: "No Response" });
});

it("asks for the demo time before Stage 5, sends it as Indian time, and keeps it after a refusal", async () => {
  const api = startFakeApi([makeAccount(1)]);
  await openBoard();
  await user.click(screen.getByRole("tab", { name: "All deals" }));
  const message = "Advancing from Stage 1 requires a verified phone number.";
  api.failWhen = (request) => (isMove(request) ? { status: 422, code: "STAGE_GATE_FAILED", message } : undefined);

  await chooseStage("Lead 1", "5. Scheduled Demo");
  const time = screen.getByLabelText("Demo date and time (Indian time)");
  fireEvent.change(time, { target: { value: "2027-01-05T15:30" } });
  await user.click(screen.getByRole("button", { name: "Move lead" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  expect(time).toHaveValue("2027-01-05T15:30");

  api.failWhen = () => undefined;
  await user.click(screen.getByRole("button", { name: "Move lead" }));
  expect(await column("5. Scheduled Demo").findByText("Lead 1")).toBeInTheDocument();
  expect(api.requests.filter(isMove).at(-1)?.body).toEqual({
    version: 1,
    to_stage: 5,
    demo_scheduled_at: "2027-01-05T15:30:00+05:30"
  });
});

it("doesn't ask for a demo time the lead already has", async () => {
  startFakeApi([makeAccount(1, { demo_scheduled_at: "2027-01-05T10:00:00.000Z" })]);
  await openBoard();
  await user.click(screen.getByRole("tab", { name: "All deals" }));
  await chooseStage("Lead 1", "5. Scheduled Demo");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(await column("5. Scheduled Demo").findByText("Lead 1")).toBeInTheDocument();
});

it("offers only what the API can do, and filters on the server", async () => {
  const api = startFakeApi([
    makeAccount(1, { assigned_rep_uid: "u1", next_callback_at: "2026-01-01T06:00:00.000Z" }),
    makeAccount(2),
    makeAccount(3, { stage: 7, assigned_rep_uid: "someone-else" })
  ]);
  await openBoard();
  await screen.findByText("Lead 3");
  expect(column("1. Start").getByText("You")).toBeInTheDocument();
  expect(column("1. Start").getByText("Unassigned")).toBeInTheDocument();
  expect(column("7. Follow-up MOU Sent").getByText("Another rep")).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "State" })).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Partner" })).not.toBeInTheDocument();
  expect(screen.queryByText(/due today/i)).not.toBeInTheDocument();

  const sort = screen.getByRole("combobox", { name: "Sort by" });
  expect(sort).toHaveTextContent("Next callback");
  await user.click(sort);
  expect(screen.queryByRole("option", { name: "Longest waiting" })).not.toBeInTheDocument();
  await user.keyboard("{Escape}");

  await user.click(screen.getByRole("button", { name: /^Overdue/ }));
  await waitFor(() => expect(screen.queryByText("Lead 2")).not.toBeInTheDocument());
  expect(await screen.findByText("Lead 1")).toBeInTheDocument();
  expect(api.sent("/accounts").at(-1)?.query.callback_due).toBe("overdue");
  await user.click(screen.getByRole("button", { name: /^Overdue/ }));

  // The API takes one rep at a time.
  await user.click(screen.getByRole("radio", { name: "My leads" }));
  await user.click(screen.getByRole("button", { name: "Unassigned" }));
  expect(screen.getByRole("radio", { name: "Everyone" })).toBeChecked();
  await user.click(screen.getByRole("radio", { name: "My leads" }));
  expect(screen.getByRole("button", { name: "Unassigned" })).toHaveAttribute("aria-pressed", "false");
  await user.click(screen.getByRole("radio", { name: "Everyone" }));

  await user.click(screen.getByRole("button", { name: "Closing stages" }));
  expect(screen.queryByRole("region", { name: "1. Start" })).not.toBeInTheDocument();
  expect(await screen.findByText("Lead 3")).toBeInTheDocument();
});

it("shows the server's message and a retry when loading fails", async () => {
  const api = startFakeApi([makeAccount(1)]);
  const busy = { status: 429, code: "RATE_LIMITED", message: "Too many API requests. Please slow down." };
  api.failWhen = () => busy;
  renderApp({ role: "admin" }, "/campus/pipeline");
  expect(await screen.findByRole("alert")).toHaveTextContent(busy.message);

  // The counts load, but the column still fails.
  api.failWhen = ({ path }) => (path === "/accounts" ? busy : undefined);
  await user.click(screen.getByRole("button", { name: "Try again" }));
  const retry = await screen.findByRole("button", { name: "Try again: 1. Start" });
  expect(column("1. Start").getByRole("alert")).toHaveTextContent(busy.message);

  api.failWhen = () => undefined;
  await user.click(retry);
  expect(await screen.findByText("Lead 1")).toBeInTheDocument();
});

it("doesn't refetch the card columns when the window regains focus", async () => {
  const api = startFakeApi([makeAccount(1)]);
  await openBoard();
  api.forget();
  const later = Date.now() + 5 * 60_000;
  vi.spyOn(Date, "now").mockReturnValue(later);
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  // The counts do refresh, which shows that the focus event arrived.
  await waitFor(() => expect(api.sent("/accounts/stage-counts")).toHaveLength(3));
  expect(api.sent("/accounts")).toHaveLength(0);
});

it("has no Campus wording in hmw, including the pop-ups", async () => {
  startFakeApi([makeAccount(1, { workspace: "hmw" })]);
  await openBoard("/hmw/pipeline");
  const wording = () => document.body.textContent?.replace("Campus OS", "");
  const campusWords = /campus|college|universit|student|tpo|dean/i;
  expect(wording()).not.toMatch(campusWords);
  for (const stage of ["0. Not Interested", "5. Scheduled Demo"]) {
    await chooseStage("Lead 1", stage);
    expect(screen.getByRole("dialog", { name: `Move to ${stage}` })).toBeInTheDocument();
    expect(wording()).not.toMatch(campusWords);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
  }
});
