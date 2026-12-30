// TODO(Kiran): replace this file with your AuthContext provider and login page.
// Keep providing the `Session` value from ./session.ts. Then delete src/mocks/mockAuth.tsx
// and src/mocks/MockSignIn.tsx.
import { lazy, Suspense, type ReactNode } from "react";

/**
 * Both conditions are needed, and they are written inline on purpose: a production
 * build turns this into `false`, so the mock files are not bundled at all.
 */
const MockAuthGate =
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_AUTH === "true"
    ? lazy(() => import("@/mocks/mockAuth"))
    : null;

function SignInUnavailable() {
  return (
    <main className="grid min-h-dvh place-items-center bg-page-glow p-6 text-center">
      <div className="max-w-md space-y-2">
        <h1 className="text-xl font-semibold">Sign-in isn’t set up yet</h1>
        <p className="text-muted-foreground">Real sign-in is still being built.</p>
        {import.meta.env.DEV && (
          <p className="text-muted-foreground">
            To use the development sign-in, add <code>VITE_USE_MOCK_AUTH=true</code> to <code>apps/web/.env</code> and
            restart the dev server.
          </p>
        )}
      </div>
    </main>
  );
}

/** Renders `children` only when someone is signed in. */
export function SessionProvider({ children }: { children: ReactNode }) {
  if (!MockAuthGate) return <SignInUnavailable />;
  return (
    <Suspense fallback={null}>
      <MockAuthGate>{children}</MockAuthGate>
    </Suspense>
  );
}
