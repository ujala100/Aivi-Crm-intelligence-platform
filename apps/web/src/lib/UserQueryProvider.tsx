import { useMemo, useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "./queryClient";
import { SessionContext, useSignedInSession, type Session } from "./session";

function ScopedProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  const session = useSignedInSession();
  const sessionThatClearsCache = useMemo<Session>(
    () => ({
      ...session,
      signOut: async () => {
        await session.signOut();
        client.clear();
      }
    }),
    [session, client]
  );

  return (
    <SessionContext value={sessionThatClearsCache}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </SessionContext>
  );
}

/**
 * Gives each signed-in user their own query cache, and empties it on sign-out
 * whichever way that happens (the button, or a 401 from the API).
 */
export function UserQueryProvider({ children }: { children: ReactNode }) {
  const { user } = useSignedInSession();
  return <ScopedProvider key={user.uid}>{children}</ScopedProvider>;
}
