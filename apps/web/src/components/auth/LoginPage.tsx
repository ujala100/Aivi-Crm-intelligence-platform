import { useState, type FormEvent } from "react";
import { ArrowRight, GraduationCap, ShieldCheck } from "lucide-react";
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup, type Auth } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Provider } from "@/lib/firebase";
import { LoginInteractiveBg } from "@/components/shell/LoginInteractiveBg";

interface LoginProps {
  auth: Auth;
  providers: readonly Provider[];
  expired: boolean;
}

type WorkspaceChoice = "campus" | "hmw";

export function LoginPage({ auth, providers, expired }: LoginProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [workspace, setWorkspace] = useState<WorkspaceChoice>("campus");
  const [account, setAccount] = useState(false);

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
    <main className="workspace-login">
      <section className="entry-shell">
        <div className="entry-illustration">
          <LoginInteractiveBg offset={{ x: 0, y: 0 }} />
          <div className="entry-badge" aria-hidden="true">
            {workspace === "campus" ? <GraduationCap /> : <ShieldCheck />}
          </div>
        </div>
        <div className="entry-content">
          <div className="site-brand">
            <img src="/favicon.svg" width="26" height="26" alt="" />
            Revenue OS
          </div>
          <div className="entry-inner">
            <h1>{account ? "Sign in with email" : "Choose your workspace"}</h1>
            <p>{account ? "Use your CRM account to continue." : "Sign in to your team’s pipeline."}</p>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            {!account ? (
              <>
                {[
                  { id: "campus" as const, label: "Campus OS", copy: "Colleges and partnerships", Icon: GraduationCap },
                  { id: "hmw" as const, label: "Hack My Website", copy: "Security and audits", Icon: ShieldCheck },
                ].map(({ id, label, copy, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className="entry-option"
                    aria-label={`Sign in to ${label}`}
                    aria-current={workspace === id}
                    onClick={() => setWorkspace(id)}
                    onDoubleClick={() => setAccount(true)}
                  >
                    <Icon />
                    <span><strong>{label}</strong><small>{copy}</small></span>
                    <ArrowRight size={18} />
                  </button>
                ))}
                <button type="button" className="entry-submit" onClick={() => setAccount(true)}>
                  {providers.includes("google") ? "Sign in with email or Google" : "Sign in with email"}
                </button>
                {expired && <small role="status">Your previous session expired.</small>}
              </>
            ) : null}
            <div className={account ? "space-y-3" : "hidden"} aria-hidden={!account}>
              {providers.includes("password") && (
                <form className="space-y-3" onSubmit={submit}>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Work email
                    <Input required name="email" type="email" autoComplete="username" disabled={busy} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Password
                    <Input required name="password" type="password" autoComplete="current-password" disabled={busy} />
                  </label>
                  <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
                </form>
              )}
              {providers.includes("google") && (
                <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void login("google")}>
                  Continue with Google
                </Button>
              )}
              <Button type="button" variant="ghost" onClick={() => setAccount(false)}>Back to workspaces</Button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
