import { STAGES } from "@aivi/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { renderApp } from "@/test/renderApp";

beforeEach(() => void vi.stubEnv("VITE_USE_MOCK_AUTH", "true"));

const CAMPUS_LEAD = "Brass Lantern Institute of Technology";
const HMW_LEAD = "Pixel Mango Studio";
// Checking pointer-events up the tree on every click is slow on a page this large.
const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
const column = (name: string) => within(screen.getByRole("region", { name }));

it("shows the seven stage board and all stages in the All deals view with sample labeling", async () => {
  renderApp({ role: "admin" }, "/campus/pipeline");
  await screen.findByText(CAMPUS_LEAD);
  for (const stage of STAGES.filter(({ code }) => code >= 1 && code <= 7)) {
    expect(screen.getByRole("region", { name: stage.labels.campus })).toBeInTheDocument();
  }
  expect(screen.queryByRole("region", { name: STAGES.find(({ code }) => code === 0)!.labels.campus })).not.toBeInTheDocument();
  await user.click(screen.getByRole("tab", { name: "All deals" }));
  for (const stage of STAGES) expect(screen.getByRole("region", { name: stage.labels.campus })).toBeInTheDocument();
  expect(screen.getByText(/sample data/i)).toBeInTheDocument();
});

it("moves a card, updates both columns, and keeps the move after leaving the page", async () => {
  renderApp({ role: "admin" }, "/campus/pipeline");
  await screen.findByText(CAMPUS_LEAD);

  await user.click(screen.getByRole("combobox", { name: `Stage of ${CAMPUS_LEAD}` }));
  await user.click(screen.getByRole("option", { name: "4. Scheduling Demo" }));

  expect(column("4. Scheduling Demo").getByText(CAMPUS_LEAD)).toBeInTheDocument();
  expect(column("1. Start").queryByText(CAMPUS_LEAD)).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("region", { name: "1. Start" })).toHaveFocus());

  await user.click(screen.getByRole("link", { name: "Overview" }));
  await user.click(screen.getByRole("link", { name: "Pipeline" }));
  expect(column("4. Scheduling Demo").getByText(CAMPUS_LEAD)).toBeInTheDocument();
});

it("shows skeletons, not zeros or the other product's leads, while switching workspace", async () => {
  renderApp({ role: "admin" }, "/campus/pipeline");
  await screen.findByText(CAMPUS_LEAD);

  await user.click(screen.getByRole("link", { name: "HackMyWebsite" }));
  expect(screen.queryByText(CAMPUS_LEAD)).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Pipeline board" })).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("main").textContent).not.toMatch(/\b0\b(?!\.)/);

  expect(await screen.findByText(HMW_LEAD)).toBeInTheDocument();
  expect(screen.queryByText(CAMPUS_LEAD)).not.toBeInTheDocument();
  expect(document.body.textContent?.replace("Campus OS", "")).not.toMatch(/campus|college|universit|student|tpo|dean/i);
});

it("filters to the user's own leads and can be cleared when nothing matches", async () => {
  renderApp({ role: "admin" }, "/campus/pipeline");
  await screen.findByText(CAMPUS_LEAD);

  await user.click(screen.getByRole("radio", { name: "My leads" }));
  expect(screen.getByText("No leads match these filters")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(screen.getByText(CAMPUS_LEAD)).toBeInTheDocument();
});

it("shows archive to admins only", async () => {
  renderApp({ role: "associate" }, "/campus/pipeline");
  await screen.findByText(CAMPUS_LEAD);
  expect(screen.getByRole("button", { name: `Edit ${CAMPUS_LEAD}` })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /^Archive/ })).not.toBeInTheDocument();
});

it("reclaims sample leads by the server's rules, whatever the board is filtered to", async () => {
  renderApp({ role: "admin" }, "/campus/pipeline");
  await screen.findByText(CAMPUS_LEAD);
  await user.click(screen.getByRole("button", { name: "Closing stages" }));
  await user.click(screen.getByRole("button", { name: "Reclaim stalled" }));
  // Two leads are stalled in stages 2 to 4, but one of them has a future callback.
  expect(screen.getByRole("dialog")).toHaveTextContent("Up to 2 leads");
  await user.click(screen.getByRole("button", { name: "Reclaim leads" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  await user.click(screen.getByRole("button", { name: "Closing stages" }));
  const card = within(column("1. Start").getByText("Lotus Lake Institute of Engineering").closest("li")!);
  expect(card.getByText("Unassigned")).toBeInTheDocument();
  expect(column("3. Email Sent").getByText("Golden Sand Institute of Science")).toBeInTheDocument();
});

it("archives a sample lead after asking, and it is gone from Leads too", async () => {
  renderApp({ role: "admin" }, "/campus/pipeline");
  await screen.findByText(CAMPUS_LEAD);
  await user.click(screen.getByRole("button", { name: `Archive ${CAMPUS_LEAD}` }));
  expect(screen.getByRole("dialog", { name: `Archive ${CAMPUS_LEAD}?` })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Archive lead" }));
  await waitFor(() => expect(screen.queryByText(CAMPUS_LEAD)).not.toBeInTheDocument());

  await user.click(screen.getByRole("link", { name: "Colleges" }));
  expect(await screen.findByText("Showing 1–10 of 25 results")).toBeInTheDocument();
});
