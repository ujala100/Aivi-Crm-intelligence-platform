import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { renderApp } from "@/test/renderApp";
import { makeAccount, startFakeApi } from "@/test/fakeApi";

beforeEach(() => void vi.stubEnv("VITE_USE_MOCK_AUTH", "true"));

it("shows the workspace calendar and makes sample meetings session-only", async () => {
  const user = userEvent.setup();
  renderApp({ role: "admin" }, "/hmw/meetings");
  expect(await screen.findAllByRole("heading", { name: "Meetings" })).toHaveLength(2);
  expect(screen.getByText(/Your company conversations/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "New meeting" }));
  expect(screen.getByText(/meeting API support is TODO\(api\)/)).toBeInTheDocument();
  await user.type(screen.getByRole("textbox", { name: "Title" }), "Quarterly planning");
  fireEvent.change(screen.getByLabelText("Start time in IST"), { target: { value: "2027-01-03T10:30" } });
  await user.click(screen.getByRole("button", { name: "Schedule" }));
  expect((await screen.findAllByText("Quarterly planning")).length).toBeGreaterThan(0);
  expect(await screen.findAllByText("Sample data · TODO(api)")).not.toHaveLength(0);
});

it("schedules a live demo through the account stage transition API", async () => {
  const api = startFakeApi([makeAccount(1, { stage: 3 })]);
  const user = userEvent.setup();
  renderApp({ role: "admin" }, "/campus/meetings");
  await user.click(screen.getByRole("button", { name: "New demo" }));
  await user.selectOptions(await screen.findByRole("combobox", { name: "College" }), "1");
  fireEvent.change(screen.getByLabelText("Start time in IST"), { target: { value: "2030-01-05T10:30" } });
  await user.click(screen.getByRole("button", { name: "Schedule" }));
  await waitFor(() => expect(api.sent("/accounts/1/transition")).toHaveLength(1));
  expect(api.sent("/accounts/1/transition")[0]?.body).toMatchObject({ to_stage: 5, demo_scheduled_at: "2030-01-05T05:00:00.000Z" });
});
