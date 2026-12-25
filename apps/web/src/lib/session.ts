import { createContext, useContext } from "react";
import type { SessionUser } from "./access";

/**
 * The only sign-in contract the app depends on. Kiran's AuthContext replaces the
 * mock by providing this same value; no screen needs to change.
 */
export type Session =
  | { status: "loading"; user: null }
  | { status: "signed_out"; user: null }
  | {
      status: "signed_in";
      user: SessionUser;
      /** Returns a current Firebase ID token. Never put it in a URL or a log. */
      getAccessToken: () => Promise<string>;
      signOut: () => Promise<void>;
    };

export type SignedInSession = Extract<Session, { status: "signed_in" }>;

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside a session provider.");
  return session;
}

/** For everything rendered inside the app shell, where a user always exists. */
export function useSignedInSession(): SignedInSession {
  const session = useSession();
  if (session.status !== "signed_in") throw new Error("This component needs a signed-in user.");
  return session;
}
