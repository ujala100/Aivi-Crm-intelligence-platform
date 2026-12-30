import type { Auth } from "firebase/auth";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "./LoginPage";

const { passwordSignIn, popupSignIn } = vi.hoisted(() => ({ passwordSignIn: vi.fn(), popupSignIn: vi.fn() }));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class { setCustomParameters() {} },
  signInWithEmailAndPassword: passwordSignIn,
  signInWithPopup: popupSignIn
}));

describe("Login page", () => {
  beforeEach(() => { passwordSignIn.mockReset().mockResolvedValue(undefined); popupSignIn.mockReset(); });
  it("keeps Firebase password sign-in available in the new layout", async () => {
    const auth = {} as Auth;
    render(<LoginPage auth={auth} providers={["password"]} expired={false} />);
    expect(screen.getByRole("heading", { name: "Sign in to your workspace" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "rep@example.invalid" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(passwordSignIn).toHaveBeenCalledWith(auth, "rep@example.invalid", "example-password"));
  });
});
