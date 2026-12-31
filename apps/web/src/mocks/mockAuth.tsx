// TODO(Kiran): temporary. Delete once AuthContext provides the session.
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { SessionContext, type Session } from "@/lib/session";
import { MockSignIn } from "./MockSignIn";
import { MOCK_USERS } from "./mockUsers";

if (!import.meta.env.DEV) {
  throw new Error("Mock sign-in must never load in a production build.");
}

const STORAGE_KEY = "aivi.mock-user";

function readStoredUid(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeUid(uid: string | null): void {
  try {
    if (uid) sessionStorage.setItem(STORAGE_KEY, uid);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked. The session then lasts until the page reloads.
  }
}

export default function MockAuthGate({ children, signedOutElement }: { children: ReactNode; signedOutElement?: ReactNode }) {
  const [uid, setUid] = useState(readStoredUid);
  const user = MOCK_USERS.find((candidate) => candidate.uid === uid) ?? null;

  const changeUser = useCallback((next: string | null) => {
    storeUid(next);
    setUid(next);
  }, []);

  const session = useMemo<Session>(
    () =>
      user
        ? {
            status: "signed_in",
            user,
            // Not a real token: the API will answer 401 to it.
            getAccessToken: async () => "mock-token-not-valid",
            signOut: async () => changeUser(null)
          }
        : { status: "signed_out", user: null },
    [user, changeUser]
  );

  return (
    <SessionContext value={session}>
      {user ? children : signedOutElement ?? <MockSignIn users={MOCK_USERS} onSelect={changeUser} />}
    </SessionContext>
  );
}
