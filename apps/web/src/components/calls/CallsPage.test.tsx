import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { renderApp } from "@/test/renderApp";
import { makeAccount, startFakeApi } from "@/test/fakeApi";

beforeEach(() => void vi.stubEnv("VITE_USE_MOCK_AUTH", "true"));

it("shows the call log summary and labels unsupported sample history", async () => {
  renderApp({ role: "admin" }, "/campus/calls");
  expect(await screen.findAllByRole("heading", { name: "Call log" })).toHaveLength(2);
  expect(await screen.findByRole("combobox", { name: "Call history account" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Log call" })).toBeEnabled());
  expect(screen.getByText(/Sample data.*call history is not available/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Log call" }));
  expect(screen.getByRole("dialog", { name: "Log a call" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save call" })).toBeDisabled();
});

it("loads selected account call history and logs through the existing API", async () => {
  const api = startFakeApi([makeAccount(1)]);
  const user = userEvent.setup();
  renderApp({ role: "admin" }, "/campus/calls");
  expect(await screen.findByText("No calls have been logged for this account.")).toBeInTheDocument();
  await waitFor(() => expect(api.sent("/accounts/1/calls")).toHaveLength(1));
  await user.click(screen.getByRole("button", { name: "Log first call" }));
  await user.type(screen.getByLabelText("Discussion and next steps"), "Shared the updated proposal");
  await user.click(screen.getByRole("button", { name: "Save call" }));
  await waitFor(() => expect(api.sent("/accounts/1/calls").filter((request) => request.method === "POST")).toHaveLength(1));
  expect(api.sent("/accounts/1/calls").find((request) => request.method === "POST")?.body).toMatchObject({ outcome: "Connected", notes: "Shared the updated proposal" });
});
