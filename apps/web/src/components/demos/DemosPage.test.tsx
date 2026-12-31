import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { renderApp } from "@/test/renderApp";
import { makeAccount, startFakeApi } from "@/test/fakeApi";

beforeEach(() => void vi.stubEnv("VITE_USE_MOCK_AUTH", "true"));

it("shows workspace-aware sample demo lists and links into scheduling", async () => {
  const user = userEvent.setup();
  renderApp({ role: "admin" }, "/hmw/demos");
  expect(await screen.findAllByRole("heading", { name: "Demos" })).toHaveLength(2);
  expect(screen.getByText(/Track scheduled walkthroughs and follow-up for each company/)).toBeInTheDocument();
  expect(screen.getByText(/Sample data.*sample account records/)).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "To be scheduled" })).toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Schedule demo" }));
  expect(await screen.findByRole("heading", { name: "Schedule demo · 45 minutes" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Company" })).toBeInTheDocument();
});

it("uses live scheduled demo fields and keeps call logging available", async () => {
  const api = startFakeApi([
    makeAccount(1, { stage: 5, demo_scheduled_at: "2030-01-05T05:30:00.000Z", demo_link: "https://meet.example.invalid/demo" }),
    makeAccount(2, { stage: 4 })
  ]);
  renderApp({ role: "admin" }, "/campus/demos");
  expect(await screen.findByText("Lead 1 · demo")).toBeInTheDocument();
  expect(screen.getByText("Lead 2")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Join" })).toHaveAttribute("href", "https://meet.example.invalid/demo");
  await userEvent.click(screen.getAllByRole("button", { name: "Log call" })[0]!);
  expect(screen.getByRole("dialog", { name: "Log a call" })).toBeInTheDocument();
  await waitFor(() => expect(api.sent("/accounts?page=1")).toHaveLength(1));
});
