import { screen, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { makeAccount, startFakeApi } from "@/test/fakeApi";
import { renderApp } from "@/test/renderApp";

// The Team page and the Leads page ("Colleges" in the menu) both load the team, but keep it in different shapes.
const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
const goTo = (name: string) => user.click(screen.getByRole("link", { name }));

afterEach(() => void vi.unstubAllGlobals());

const expectTeam = async () => {
  expect(await screen.findByRole("heading", { name: "Team (4)" })).toBeInTheDocument();
  const rohan = within(screen.getByText("Rohan Kapoor").closest("article")!);
  expect(rohan.getByText("Active").nextElementSibling).toHaveTextContent("1");
};

const expectLeads = async () => {
  const row = within(await screen.findByRole("row", { name: /Lead 1/ }));
  expect(await row.findByText("Rohan Kapoor")).toBeInTheDocument();
};

it("opens Team, then Leads", async () => {
  startFakeApi([makeAccount(1, { assigned_rep_uid: "r1" })]);
  renderApp({ role: "admin" }, "/campus/teams");
  await expectTeam();
  await goTo("Colleges");
  await expectLeads();
});

it("opens Leads, then Team", async () => {
  startFakeApi([makeAccount(1, { assigned_rep_uid: "r1" })]);
  renderApp({ role: "admin" }, "/campus/leads");
  await expectLeads();
  await goTo("Team");
  await expectTeam();
});

it("shows an assignment on Team straight away, even if Team was open just before", async () => {
  startFakeApi([makeAccount(1)]);
  renderApp({ role: "admin" }, "/campus/teams");
  await screen.findByRole("heading", { name: "Team (4)" });
  await goTo("Colleges");
  await user.click(await screen.findByRole("checkbox", { name: "Select Lead 1" }));
  await user.click(screen.getByRole("button", { name: "Assign to rep" }));
  await user.click(await screen.findByRole("combobox", { name: "Rep" }));
  await user.click(await screen.findByRole("option", { name: "Rohan Kapoor" }));
  await user.click(screen.getByRole("button", { name: "Assign leads" }));
  await expectLeads();
  await goTo("Team");
  const rohan = within((await screen.findByText("Rohan Kapoor")).closest("article")!);
  await vi.waitFor(() => expect(rohan.getByText("Active").nextElementSibling).toHaveTextContent("1"));
});
