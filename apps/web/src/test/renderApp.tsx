import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { AppRoutes } from "@/App";
import type { SessionUser } from "@/lib/access";
import { SessionContext } from "@/lib/session";
import { UserQueryProvider } from "@/lib/UserQueryProvider";

/** Renders the whole app at `path`, signed in as an associate unless `user` says otherwise. */
export function renderApp(user: Partial<SessionUser>, path: string) {
  const signOut = vi.fn(async () => {});
  let queryClient: QueryClient | undefined;
  function GrabClient() {
    queryClient = useQueryClient();
    return null;
  }
  render(
    <SessionContext
      value={{
        status: "signed_in",
        user: {
          uid: "u1",
          email: "u1@example.invalid",
          fullName: "Test Person",
          role: "associate",
          assignedProducts: ["campus", "hmw"],
          ...user
        },
        getAccessToken: async () => "token",
        signOut
      }}
    >
      <UserQueryProvider>
        <GrabClient />
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </UserQueryProvider>
    </SessionContext>
  );
  return { signOut, queryClient: queryClient! };
}
