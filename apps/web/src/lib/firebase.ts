import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

export type Provider = "password" | "google";

function normalizeApiBase(value: string): string | null {
  if (!value || /[\\?#\s]/.test(value)) return null;
  try {
    const url = new URL(value, window.location.origin);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    const path = url.pathname.replace(/\/+$/, "");
    if (url.username || url.password ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
      (path !== "" && path !== "/api/crm")) return null;
    return path === "/api/crm" ? `${url.origin}/api/crm` : `${url.origin}/api/crm`;
  } catch {
    return null;
  }
}

export function readAuthConfig(env: ImportMetaEnv) {
  const apiKey = env.VITE_FIREBASE_API_KEY?.trim();
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim();
  const appId = env.VITE_FIREBASE_APP_ID?.trim();
  const baseUrl = normalizeApiBase(env.VITE_API_BASE_URL ?? "");
  const providers = (env.VITE_FIREBASE_AUTH_PROVIDERS ?? "").split(",").map(p => p.trim());
  if (!providers.every((p): p is Provider => p === "password" || p === "google")) return null;

  if (!baseUrl || !apiKey || !/^[A-Za-z0-9_-]+$/.test(apiKey) ||
      apiKey.startsWith("your-") || !projectId || projectId.startsWith("your-") ||
      !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) ||
      !authDomain || authDomain.startsWith("your-") ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(authDomain) ||
      (appId && !/^1:\d+:web:[a-z0-9]+$/i.test(appId))) return null;

  return { baseUrl, providers: [...new Set(providers)], options: { apiKey, authDomain, projectId, ...(appId ? { appId } : {}) } };
}

export type AuthConfig = NonNullable<ReturnType<typeof readAuthConfig>>;

export function getFirebaseAuth({ options }: AuthConfig) {
  const name = "aivi-crm";
  const existing = getApps().find(app => app.name === name);
  if (existing && Object.entries(options).some(([key, value]) =>
    existing.options[key as keyof typeof options] !== value)) {
    throw new Error("Firebase configuration changed. Reload the app.");
  }
  return getAuth(existing ?? initializeApp(options, name));
}
