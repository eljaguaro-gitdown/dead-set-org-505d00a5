/**
 * Sign in from the top of any page: one tap, no page change, and the fan comes
 * back to the page they were on.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  signInWithProvider: vi.fn(async (..._a: unknown[]) => ({ status: "redirecting" })),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(async (..._a: unknown[]) => ({ error: null })),
  inApp: { isInApp: false, appName: null as string | null },
}));
vi.mock("@/lib/oauthSignIn", () => ({ signInWithProvider: mocks.signInWithProvider }));
vi.mock("@/lib/inAppBrowser", () => ({ detectInAppBrowser: () => mocks.inApp }));
vi.mock("@/lib/authFunnel", () => ({ trackAuthEvent: vi.fn(async () => {}) }));
vi.mock("@/hooks/useAuth", () => ({ setActiveSessionFlag: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword: mocks.signInWithPassword, resetPasswordForEmail: mocks.resetPasswordForEmail } },
}));

import SignInButton from "@/components/SignInButton";

const open = () => {
  render(<MemoryRouter><SignInButton /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
};
const agree = () => fireEvent.click(screen.getByRole("checkbox"));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  mocks.inApp = { isInApp: false, appName: null };
  window.history.pushState({}, "", "/songbook/althea?x=1#nights");
});

describe("the sign-in sheet", () => {
  it("opens in place with two buttons, and email one tap further", () => {
    open();
    expect(screen.getByRole("dialog", { name: "Come on in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/songbook/althea");
    expect(screen.queryByLabelText("Email")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Use email instead" }));
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("asks for the terms before any way in (App Store guideline 1.2)", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Apple" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(mocks.signInWithProvider).not.toHaveBeenCalled();
  });

  it("carries this page through Apple and Google, query and all", async () => {
    open();
    agree();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Apple" }));
    await waitFor(() =>
      expect(mocks.signInWithProvider).toHaveBeenCalledWith("apple", "/", "/songbook/althea?x=1#nights"));
  });

  it("closes on an email sign-in and stays on the page", async () => {
    mocks.signInWithPassword.mockResolvedValue({ data: { session: {}, user: { id: "u" } }, error: null });
    open();
    agree();
    fireEvent.click(screen.getByRole("button", { name: "Use email instead" }));
    fireEvent.click(screen.getByRole("button", { name: "I have an account" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "head@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "ripple-1970" } });
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.pathname).toBe("/songbook/althea");
  });

  it("sends a reset link from the sheet, to the email already typed", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Use email instead" }));
    fireEvent.click(screen.getByRole("button", { name: "I have an account" }));
    fireEvent.click(screen.getByRole("button", { name: "Forgot your password?" }));
    expect(mocks.resetPasswordForEmail).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "head@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Forgot your password?" }));
    await waitFor(() => expect(mocks.resetPasswordForEmail.mock.calls[0][0]).toBe("head@example.com"));
  });

  it("inside Instagram, says so and has email open instead of a button that cannot work", () => {
    mocks.inApp = { isInApp: true, appName: "Instagram" };
    open();
    agree();
    expect(screen.getByText(/You're inside Instagram/)).toBeInTheDocument();
    expect(screen.queryByText(/same two buttons/)).toBeNull();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(mocks.signInWithProvider).not.toHaveBeenCalled();
  });
});
