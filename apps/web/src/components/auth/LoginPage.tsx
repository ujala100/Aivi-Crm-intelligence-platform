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
    <main className="login-scene grid min-h-dvh place-items-center bg-page-glow p-4 sm:p-8">
      <section className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-border/70 bg-card/70 shadow-2xl shadow-primary/10 backdrop-blur-2xl md:min-h-[620px] md:grid-cols-[1.05fr_0.95fr]">
        <div className="login-visual relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 md:flex">
          <div className="relative z-10 flex items-center gap-2 text-sm font-semibold tracking-tight"><img src="/revenue-os-mark.svg" width="28" height="28" alt="" />Revenue <span className="text-primary">OS</span></div>
          <div className="relative z-10 max-w-md pb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Workspace intelligence</p>
            <h2 className="mt-4 text-4xl font-semibold leading-tight tracking-tight text-foreground">A clearer view of every next step.</h2>
            <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">Keep conversations, pipeline movement, and team activity together in one focused workspace.</p>
          </div>
          <div className="login-preview relative z-10 rounded-2xl border border-border/60 bg-card/70 p-4 shadow-lg backdrop-blur-xl">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold text-muted-foreground">Your workspace</span><span className="size-2 rounded-full bg-primary" /></div>
            <div className="mt-4 grid grid-cols-3 gap-2"><div className="h-2 rounded-full bg-primary/70"/><div className="h-2 rounded-full bg-primary/35"/><div className="h-2 rounded-full bg-secondary"/></div>
            <div className="mt-4 h-24 rounded-xl border border-border/50 bg-background/60 p-3"><div className="flex h-full items-end gap-2">{[35, 54, 43, 70, 58, 88, 75].map((height, index) => <span key={index} style={{ height: `${height}%` }} className="flex-1 rounded-t-md bg-linear-to-t from-primary/70 to-highlight-to/30" />)}</div></div>
            <p className="mt-3 text-[10px] text-muted-foreground">Sample data · TODO(api)</p>
          </div>
          <img src="/campus-glass.svg" alt="" aria-hidden className="login-glow login-glow-a" />
          <img src="/security-glass.svg" alt="" aria-hidden className="login-glow login-glow-b" />
        </div>
        <div className="flex items-center justify-center p-6 sm:p-10">
          <Card className="w-full max-w-sm space-y-6 border-0 bg-transparent p-0 shadow-none">
            <header className="space-y-2">
              <p className="text-sm font-semibold text-primary md:hidden">AIVI Revenue OS</p>
              <h1 className="text-2xl font-semibold tracking-tight">Sign in to your workspace</h1>
              <p className="text-sm text-muted-foreground">Use your company account to continue.</p>
            </header>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> :
              expired && <p role="status">Your session expired. Please sign in again.</p>}
            {providers.includes("password") && (
              <form className="space-y-4" onSubmit={submit}>
                <label className="grid gap-1.5 text-sm font-medium">
                  Work email
                  <Input required name="email" type="email" autoComplete="username" disabled={busy} className="h-11 rounded-xl bg-background/60" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Password
                  <Input required name="password" type="password" autoComplete="current-password" disabled={busy} className="h-11 rounded-xl bg-background/60" />
                </label>
                <Button className="h-11 w-full rounded-xl shadow-md shadow-primary/15" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
              </form>
            )}
            {providers.length > 1 && <div className="text-center text-xs text-muted-foreground">or</div>}
            {providers.includes("google") && (
              <Button variant="outline" className="h-11 w-full rounded-xl bg-card/70" disabled={busy} onClick={() => void login("google")}>
                Continue with Google
              </Button>
            )}
            {busy && <p role="status" className="text-center text-sm">Signing in…</p>}
          </Card>
        </div>
      </section>
    </main>
  );
}
