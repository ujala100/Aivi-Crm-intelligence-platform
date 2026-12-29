import { useState, type FormEvent } from "react";
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup, type Auth } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Provider } from "@/lib/firebase";

interface LoginProps {
  auth: Auth;
  providers: readonly Provider[];
  expired: boolean;
}

export function LoginPage({ auth, providers, expired }: LoginProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function login(method: Provider, form?: HTMLFormElement) {
    if (busy || !providers.includes(method)) return;
    setBusy(true);
    setError("");
    try {
      if (method === "google") {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        await signInWithPopup(auth, provider);
      } else if (form) {
        const fields = new FormData(form);
        await signInWithEmailAndPassword(auth, String(fields.get("email")).trim(), String(fields.get("password")));
      }
      // The auth observer verifies CRM access before rendering any private content.
    } catch {
      const password = form?.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
      setError(method === "google"
        ? "Google sign-in didn’t finish. Allow pop-ups and try again."
        : "Couldn’t sign in. Check your email and password and try again.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void login("password", event.currentTarget);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-page-glow p-4">
      <Card className="w-full max-w-sm space-y-6 p-7 shadow-sm">
        <header className="space-y-2">
          <p className="text-sm font-semibold text-primary">AIVI Revenue OS</p>
          <h1 className="text-2xl font-semibold tracking-tight">Sign in to your workspace</h1>
          <p className="text-sm text-muted-foreground">Use your company account to continue.</p>
        </header>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> :
          expired && <p role="status">Your session expired. Please sign in again.</p>}
        {providers.includes("password") && (
          <form className="space-y-4" onSubmit={submit}>
            <label className="grid gap-1.5 text-sm font-medium">
              Work email
              <Input required name="email" type="email" autoComplete="username" disabled={busy} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Password
              <Input required name="password" type="password" autoComplete="current-password" disabled={busy} />
            </label>
            <Button className="w-full" type="submit" disabled={busy}>Sign in</Button>
          </form>
        )}
        {providers.length > 1 && <div className="text-center text-xs text-muted-foreground">or</div>}
        {providers.includes("google") && (
          <Button variant="outline" className="w-full" disabled={busy} onClick={() => void login("google")}>
            Continue with Google
          </Button>
        )}
        {busy && <p role="status" className="text-center text-sm">Signing in…</p>}
      </Card>
    </main>
  );
}
