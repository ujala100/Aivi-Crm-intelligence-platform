import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DialerSettings } from "./DialerSettings";

const mocks = vi.hoisted(() => {
  const api = {
    get: vi.fn(async (path: string) => ({
      data: path === "/config/dialer"
        ? { receiverUrl: "http://test/hook", configured: true, updatedAt: null }
        : { items: [], pageSize: 50 }
    })),
    put: vi.fn(async () => ({ data: {} }))
  };
  return { api, user: { role: "admin" } };
});

vi.mock("@/lib/apiClient", () => ({ useApiClient: () => mocks.api }));
vi.mock("@/lib/session", () => ({ useSignedInSession: () => ({ user: mocks.user }) }));

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><DialerSettings /></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.user.role = "admin";
});

describe("DialerSettings", () => {
  it("hides everything from associates", () => {
    mocks.user.role = "associate";
    show();
    expect(screen.getByText("Only admins can see dialer settings.")).toBeInTheDocument();
    expect(mocks.api.get).not.toHaveBeenCalled();
  });

  it("saves a new secret and clears the input", async () => {
    show();
    expect(await screen.findByText("Secret: set (hidden)")).toBeInTheDocument();
    const input = screen.getByLabelText("New secret");
    fireEvent.change(input, { target: { value: "a".repeat(32) } });
    fireEvent.click(screen.getByRole("button", { name: "Save secret" }));
    await waitFor(() => expect(input).toHaveValue(""));
    expect(mocks.api.put).toHaveBeenCalledWith("/config/dialer", { secret: "a".repeat(32) });
  });
});
