import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "firebase/auth";
import { SessionProvider } from "./SessionProvider";
import { UserQueryProvider } from "./UserQueryProvider";
import { useSignedInSession } from "./session";
import { useApiClient } from "./apiClient";

const sdk = vi.hoisted(() => ({
  auth: { currentUser: null as User | null },
  initialize: vi.fn(),
  apps: vi.fn((): unknown[] => []),
  observe: vi.fn(),
  unsubscribe: vi.fn(),
  password: vi.fn(),
  popup: vi.fn(),
  logout: vi.fn()
}));

vi.mock("firebase/app", () => ({ initializeApp: sdk.initialize, getApps: sdk.apps }));
vi.mock("firebase/auth", () => ({
  getAuth: () => sdk.auth,
  onAuthStateChanged: sdk.observe,
  signInWithEmailAndPassword: sdk.password,
  signInWithPopup: sdk.popup,
  GoogleAuthProvider: class { setCustomParameters() {} },
  signOut: sdk.logout
}));

const http = vi.fn<typeof fetch>();
const profile = {
  uid: "rep", fullName: "Demo Rep", email: "rep@example.invalid",
  role: "associate", assignedProducts: ["campus"]
};

function identity(uid = "rep", provider = "password") {
  return {
    uid,
    getIdToken: vi.fn(async () => "unit-token"),
    getIdTokenResult: vi.fn(async () => ({
      signInProvider: provider, claims: { role: "super_admin", assignedProducts: ["hmw"] }
    }))
  } as unknown as User;
}

function reply(user: unknown = profile) {
  return Response.json({ ok: true, data: { user }, meta: { requestId: "unit" } });
}

function PrivatePage() {
  const { user, signOut } = useSignedInSession();
  const cache = useQueryClient();
  const api = useApiClient();
  return (
    <>
      <h1>{user.uid} {user.role} {user.assignedProducts.join()}</h1>
      <p>{cache.getQueryData<string>(["private"]) ?? "Empty cache"}</p>
      <button onClick={() => cache.setQueryData(["private"], "old account")}>Cache data</button>
      <button onClick={() => void signOut()}>Log out</button>
      <button onClick={() => void api.get("/me").catch(() => undefined)}>Refresh</button>
    </>
  );
}

function mount(providers = "password", signedOutElement?: ReactNode) {
  vi.stubEnv("VITE_FIREBASE_AUTH_PROVIDERS", providers);
  return render(<SessionProvider signedOutElement={signedOutElement}><UserQueryProvider><PrivatePage /></UserQueryProvider></SessionProvider>);
}

function change(user: User | null) {
  sdk.auth.currentUser = user;
  sdk.observe.mock.calls.at(-1)![1](user);
}

async function emit(user: User | null) {
  await act(async () => { change(user); });
}

beforeEach(() => {
  vi.clearAllMocks();
  sdk.auth.currentUser = null;
  sdk.observe.mockReturnValue(sdk.unsubscribe);
  sdk.logout.mockImplementation(async () => change(null));
  http.mockReset().mockImplementation(async () => reply());
  vi.stubGlobal("fetch", http);
  vi.stubEnv("VITE_USE_MOCK_AUTH", "false");
  vi.stubEnv("VITE_API_BASE_URL", "https://crm.example.invalid/api/crm");
  vi.stubEnv("VITE_FIREBASE_API_KEY", "unit-test-only");
  vi.stubEnv("VITE_FIREBASE_AUTH_DOMAIN", "unit.example.invalid");
  vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "unit-test");
  vi.stubEnv("VITE_FIREBASE_APP_ID", "");
});

afterEach(() => vi.unstubAllGlobals());

describe("configuration and sign-in", () => {
  it.each([
    ["VITE_FIREBASE_API_KEY", ""],
    ["VITE_FIREBASE_PROJECT_ID", "your-firebase-project-id"],
    ["VITE_FIREBASE_AUTH_DOMAIN", "https://wrong.invalid"],
    ["VITE_API_BASE_URL", "http://public.example.invalid/api/crm"]
  ])("does not initialize on invalid %s", (key, value) => {
    vi.stubEnv(key, value);
    mount();
    expect(screen.getByText(/isn’t set up yet/)).toBeInTheDocument();
    expect(sdk.initialize).not.toHaveBeenCalled();
    expect(http).not.toHaveBeenCalled();
  });

  it.each(["", "google,unknown"])("fails closed for provider list '%s'", providers => {
    mount(providers);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(sdk.observe).not.toHaveBeenCalled();
  });

  it("reuses an initialized app and unsubscribes on unmount", () => {
    sdk.apps.mockReturnValueOnce([{ name: "aivi-crm", options: {
      apiKey: "unit-test-only", projectId: "unit-test", authDomain: "unit.example.invalid"
    } }]);
    const { unmount } = mount();
    expect(sdk.initialize).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Checking");
    unmount();
    expect(sdk.unsubscribe).toHaveBeenCalledOnce();
  });

  it("fails closed on SDK initialization errors", () => {
    sdk.initialize.mockImplementationOnce(() => { throw new Error("configuration"); });
    mount();
    expect(screen.getByText(/isn’t set up yet/)).toBeInTheDocument();
    expect(http).not.toHaveBeenCalled();
  });

  it("shows only password login when signed out and waits for a verified profile", async () => {
    mount();
    await emit(null);
    expect(screen.queryByText(/Google/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: profile.email } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "unit-input" } });
    await act(async () => { fireEvent.click(screen.getByText("Sign in")); });
    expect(sdk.password).toHaveBeenCalledWith(sdk.auth, profile.email, "unit-input");
    expect(http).not.toHaveBeenCalled();
    await emit(identity());
    expect(screen.getByText("rep associate campus")).toBeInTheDocument();
  });

  it("renders the public root fallback for a signed-out Firebase session", async () => {
    mount("password", <main><h1>Public landing</h1></main>);
    await emit(null);
    expect(screen.getByRole("heading", { name: "Public landing" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Work email")).not.toBeInTheDocument();
  });

  it("keeps the email and clears the password after failure so the user can retry", async () => {
    sdk.password.mockRejectedValueOnce(new Error("internal detail"));
    mount();
    await emit(null);
    const email = screen.getByLabelText("Work email");
    const password = screen.getByLabelText("Password");
    const submit = screen.getByText("Sign in");
    fireEvent.change(email, { target: { value: profile.email } });
    fireEvent.change(password, { target: { value: "wrong" } });
    fireEvent.click(submit);
    expect(submit).toBeDisabled();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t sign in. Check your email and password and try again."
    );
    expect(email).toHaveValue(profile.email);
    expect(password).toHaveValue("");
    expect(submit).toBeEnabled();

    fireEvent.change(password, { target: { value: "retry" } });
    await act(async () => { fireEvent.click(submit); });
    expect(sdk.password).toHaveBeenLastCalledWith(sdk.auth, profile.email, "retry");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(http).not.toHaveBeenCalled();
    await emit(identity());
    expect(screen.getByText("rep associate campus")).toBeInTheDocument();
  });

  it("uses popup login only when Google is configured", async () => {
    mount("google");
    await emit(null);
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText("Continue with Google")); });
    expect(sdk.popup).toHaveBeenCalledOnce();
    await emit(identity("rep", "google.com"));
    expect(screen.getByText("rep associate campus")).toBeInTheDocument();
  });

  it("allows both configured methods and sanitizes sign-in failures", async () => {
    sdk.popup.mockRejectedValueOnce(new Error("internal detail"));
    mount("password, google");
    await emit(null);
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Continue with Google"));
    expect(await screen.findByRole("alert")).not.toHaveTextContent("internal detail");
    expect(http).not.toHaveBeenCalled();
  });

  it("rejects a restored login using a disabled method", async () => {
    mount("google");
    await emit(identity());
    expect(screen.getByRole("alert")).toHaveTextContent("method");
    expect(http).not.toHaveBeenCalled();
  });
});

describe("CRM session", () => {
  it("restores through GET /me with a Bearer token and only accepts CRM permissions", async () => {
    const user = identity();
    mount();
    await emit(user);
    expect(screen.getByText("rep associate campus")).toBeInTheDocument();
    expect(user.getIdToken).toHaveBeenCalledOnce();
    expect(http).toHaveBeenCalledWith("https://crm.example.invalid/api/crm/me", expect.objectContaining({
      method: "GET", headers: expect.objectContaining({ Authorization: "Bearer unit-token" })
    }));
    expect(sessionStorage.length).toBe(0);
    vi.mocked(user.getIdToken).mockResolvedValueOnce("current-token");
    fireEvent.click(screen.getByText("Refresh"));
    await waitFor(() => expect(http).toHaveBeenCalledTimes(2));
    expect(http.mock.calls[1]?.[1]?.headers).toMatchObject({ Authorization: "Bearer current-token" });
  });

  it.each([
    { uid: "other" }, { role: "root" }, { assignedProducts: ["invalid"] },
    { assignedProducts: "campus" }, { email: null }, { fullName: "" }
  ])("rejects an invalid or mismatched profile %j", async overrides => {
    http.mockResolvedValueOnce(reply({ ...profile, ...overrides }));
    mount();
    await emit(identity());
    expect(screen.getByRole("alert")).toHaveTextContent("profile");
    expect(screen.queryByText(/associate/)).not.toBeInTheDocument();
    expect(screen.queryByText("Retry")).not.toBeInTheDocument();
  });

  it("rejects a malformed success envelope", async () => {
    http.mockResolvedValueOnce(Response.json({ user: profile }));
    mount();
    await emit(identity());
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid CRM");
  });

  it("ends an unauthorized session on 401", async () => {
    http.mockResolvedValueOnce(new Response(null, { status: 401 }));
    mount();
    await emit(identity());
    expect(sdk.logout).toHaveBeenCalledWith(sdk.auth);
    expect(screen.getByText(/session expired/)).toBeInTheDocument();
  });

  it("blocks inactive accounts on 403 with an option to switch", async () => {
    http.mockResolvedValueOnce(new Response(null, { status: 403 }));
    mount();
    await emit(identity());
    expect(screen.getByRole("alert")).toHaveTextContent("does not have CRM access");
    expect(sdk.logout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Sign out"));
    expect(await screen.findByLabelText("Password")).toBeInTheDocument();
  });

  it.each([
    [429, "Too many requests"], [500, "verify your account"],
    [503, "temporarily unavailable"], [0, "Check your connection"]
  ] as const)("supports retry without logout for status %i", async (status, message) => {
    if (status) http.mockResolvedValueOnce(new Response(null, { status }));
    else http.mockRejectedValueOnce(new TypeError("offline"));
    mount();
    await emit(identity());
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(sdk.logout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Retry"));
    expect(await screen.findByText("rep associate campus")).toBeInTheDocument();
  });

  it("handles token retrieval failure before requesting CRM data", async () => {
    const user = identity();
    vi.mocked(user.getIdToken).mockRejectedValueOnce(new Error("token unavailable"));
    mount();
    await emit(user);
    expect(screen.getByText("Retry")).toBeInTheDocument();
    expect(http).not.toHaveBeenCalled();
  });

  it("signs out and removes protected content", async () => {
    mount();
    await emit(identity());
    fireEvent.click(screen.getByText("Log out"));
    expect(await screen.findByLabelText("Password")).toBeInTheDocument();
    expect(screen.queryByText(/associate/)).not.toBeInTheDocument();
    expect(sdk.logout).toHaveBeenCalledOnce();
  });

  it("hides data even if sign-out fails and offers another attempt", async () => {
    sdk.logout.mockRejectedValueOnce(new Error("offline"));
    mount();
    await emit(identity());
    fireEvent.click(screen.getByText("Log out"));
    expect(await screen.findByRole("alert")).toHaveTextContent("sign out");
    expect(screen.queryByText(/associate/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Sign out"));
    expect(await screen.findByLabelText("Password")).toBeInTheDocument();
  });

  it("isolates query caches when switching accounts", async () => {
    mount();
    await emit(identity());
    fireEvent.click(screen.getByText("Cache data"));
    http.mockResolvedValueOnce(reply({ ...profile, uid: "next" }));
    await emit(identity("next"));
    expect(screen.getByText("next associate campus")).toBeInTheDocument();
    expect(screen.getByText("Empty cache")).toBeInTheDocument();
  });

  it.each(["logout", "switch", "stale 401"])("ignores delayed requests after %s", async scenario => {
    let resolve!: (response: Response) => void;
    http.mockImplementationOnce(() => new Promise<Response>(done => { resolve = done; }));
    mount();
    await emit(identity());
    expect(screen.getByRole("status")).toHaveTextContent("Checking");
    const signal = http.mock.calls[0]?.[1]?.signal;
    http.mockResolvedValueOnce(reply({ ...profile, uid: "next" }));
    await emit(scenario === "logout" ? null : identity("next"));
    expect(signal?.aborted).toBe(true);
    await act(async () => { resolve(scenario === "stale 401" ? new Response(null, { status: 401 }) : reply()); });
    expect(screen.queryByText("rep associate campus")).not.toBeInTheDocument();
    expect(sdk.logout).not.toHaveBeenCalled();
    if (scenario === "logout") expect(screen.getByLabelText("Password")).toBeInTheDocument();
    else expect(screen.getByText("next associate campus")).toBeInTheDocument();
  });
});
