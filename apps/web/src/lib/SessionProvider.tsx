import { lazy, Suspense, useContext, useEffect, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut, type Auth, type User } from "firebase/auth";
import { USER_ROLES, type UserRole } from "@aivi/shared";
import { LoginPage } from "@/components/auth/LoginPage";
import { Button } from "@/components/ui/button";
import { isWorkspace, type SessionUser } from "./access";
import { ApiError, createApiClient } from "./apiClient";
import { getFirebaseAuth, readAuthConfig, type AuthConfig } from "./firebase";
import { SessionContext, type SignedInSession } from "./session";

// Keep both checks inline so production cannot bundle the development sign-in.
const MockAuthGate =
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_AUTH === "true"
    ? lazy(() => import("@/mocks/mockAuth"))
    : null;

function Notice({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-page-glow p-6 text-center">
      <div className="max-w-md space-y-4">{children}</div>
    </main>
  );
}

function Unavailable() {
  return (
    <Notice>
      <h1 className="text-xl font-semibold">Sign-in isn’t set up yet</h1>
      <p>Ask your administrator to check the CRM and Firebase sign-in settings.</p>
    </Notice>
  );
}

function verifiedProfile(data: unknown, uid: string): SessionUser | null {
  if (!data || typeof data !== "object" || !("user" in data) ||
      !data.user || typeof data.user !== "object") return null;
  const user = data.user as Record<string, unknown>;
  const { email, fullName, role, assignedProducts } = user;
  if (!uid.trim() || user.uid !== uid ||
      typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email) ||
      typeof fullName !== "string" || !fullName.trim() ||
      !USER_ROLES.includes(role as UserRole) || !Array.isArray(assignedProducts) ||
      !assignedProducts.every(isWorkspace)) return null;
  return { uid, email, fullName, role: role as UserRole, assignedProducts };
}

type Gate =
  | { status: "loading" }
  | { status: "signed_out"; auth: Auth; expired: boolean }
  | { status: "unavailable" }
  | { status: "blocked"; message: string; logout: () => Promise<void>; retry?: () => void }
  | SignedInSession;

function FirebaseSession({ config, children, signedOutElement }: { config: AuthConfig; children: ReactNode; signedOutElement?: ReactNode }) {
  const [gate, setGate] = useState<Gate>({ status: "loading" });

  useEffect(() => {
    let auth: Auth;
    let unsubscribe: () => void;
    let active: AbortController | undefined;
    let expired = false;
    let disposed = false;

    async function observe(user: User | null) {
      if (disposed) return;
      active?.abort();
      const request = new AbortController();
      active = request;
      if (!user) {
        setGate({ status: "signed_out", auth, expired });
        return;
      }
      expired = false;
      setGate({ status: "loading" });
      const current = () => !request.signal.aborted && auth.currentUser === user;

      async function logout() {
        if (!current()) return;
        request.abort();
        await finishLogout();
      }

      async function finishLogout() {
        if (disposed || active !== request || auth.currentUser !== user) return;
        setGate({ status: "loading" });
        try {
          await signOut(auth);
          // The auth observer owns the transition back to the login screen.
        } catch {
          if (!disposed && active === request && auth.currentUser === user) {
            setGate({ status: "blocked", message: "Couldn’t sign out. Please try again.", logout: finishLogout });
          }
        }
      }

      const block = (message: string, retryable = false) => {
        if (current()) setGate({ status: "blocked", message, logout,
          retry: retryable ? () => { if (current()) void observe(user); } : undefined });
      };
      const getAccessToken = async () => {
        if (!current()) throw new Error("Session ended.");
        const token = await user.getIdToken();
        if (!current() || !token) throw new Error("Session ended.");
        return token;
      };

      try {
        // A restored Firebase session may predate a change to the enabled providers.
        const { signInProvider } = await user.getIdTokenResult();
        if (!current()) return;
        if (!config.providers.some(p => signInProvider === (p === "google" ? "google.com" : "password"))) {
          block("This sign-in method is unavailable. Use another account.");
          return;
        }
        const api = createApiClient({
          baseUrl: config.baseUrl,
          getAccessToken,
          onUnauthorized: () => {
            if (current()) {
              expired = true;
              void logout();
            }
          }
        });
        const { data } = await api.get<unknown>("/me", { signal: request.signal });
        if (!current()) return;
        const profile = verifiedProfile(data, user.uid);
        if (!profile) {
          block("Couldn’t verify your CRM profile. Contact your administrator.");
          return;
        }
        setGate({ status: "signed_in", user: profile, getAccessToken, signOut: logout });
      } catch (error) {
        if (!current()) return;
        if (error instanceof ApiError) {
          if (error.isForbidden) return block("Your account does not have CRM access.");
          if (error.code === "INVALID_RESPONSE") return block("Invalid CRM response. Contact your administrator.");
          if (error.status === 429) return block("Too many requests. Wait before trying again.", true);
          if (error.status === 503) return block("The sign-in service is temporarily unavailable.", true);
          if (error.status === 0) return block("Couldn’t reach the CRM. Check your connection.", true);
        }
        block("Couldn’t verify your account. Please try again.", true);
      }
    }

    try {
      auth = getFirebaseAuth(config);
      unsubscribe = onAuthStateChanged(auth, observe);
    } catch {
      setGate({ status: "unavailable" });
      return;
    }
    return () => {
      disposed = true;
      active?.abort();
      unsubscribe();
    };
  }, [config]);

  switch (gate.status) {
    case "loading":
      return <Notice><p role="status">Checking your session…</p></Notice>;
    case "unavailable":
      return <Unavailable />;
    case "signed_out":
      return signedOutElement ?? <LoginPage auth={gate.auth} providers={config.providers} expired={gate.expired} />;
    case "blocked":
      return (
        <Notice>
          <p role="alert">{gate.message}</p>
          <div className="flex justify-center gap-3">
            {gate.retry && <Button onClick={gate.retry}>Retry</Button>}
            <Button variant="outline" onClick={() => void gate.logout()}>Sign out</Button>
          </div>
        </Notice>
      );
    case "signed_in":
      return <SessionContext value={gate}>{children}</SessionContext>;
  }
}

export function SessionProvider({ children, signedOutElement }: { children: ReactNode; signedOutElement?: ReactNode }) {
  const [config] = useState(() => readAuthConfig(import.meta.env));
  const existing = useContext(SessionContext);
  if (existing?.status === "signed_in") return children;
  if (MockAuthGate) {
    return <Suspense fallback={null}><MockAuthGate signedOutElement={signedOutElement}>{children}</MockAuthGate></Suspense>;
  }
  return config ? <FirebaseSession config={config} signedOutElement={signedOutElement}>{children}</FirebaseSession> : <Unavailable />;
}
