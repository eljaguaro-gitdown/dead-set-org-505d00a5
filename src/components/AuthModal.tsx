import { useEffect, useMemo, useState } from "react";
import { authRedirectTo } from "@/lib/authRedirect";
import { supabase } from "@/integrations/supabase/client";
import { setActiveSessionFlag } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { trackAuthEvent } from "@/lib/authFunnel";
import { describeAuthError } from "@/lib/authErrors";
import { signInWithProvider, type OAuthProvider } from "@/lib/oauthSignIn";
import { detectInAppBrowser } from "@/lib/inAppBrowser";
import TermsAgreement from "@/components/TermsAgreement";
import { useTermsAgreement } from "@/hooks/useTermsAgreement";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Signed in without leaving the page (email, or the iOS app). */
  onAuthenticated?: () => void;
  /** Called right before an OAuth redirect so the caller can persist state */
  onBeforeRedirect?: () => void;
  /**
   * The page to come back to after Google or Apple takes the tab away. Leave
   * it out (the builder does) to land on the usual post-sign-in page.
   */
  returnTo?: string;
  /** Which button opened this, for the sign-in funnel. */
  surface?: "header" | "setlist_save" | "builder";
}


const AuthModal = ({ open, onOpenChange, onAuthenticated, onBeforeRedirect, returnTo, surface = "builder" }: AuthModalProps) => {
  const [isSignUp, setIsSignUp] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { isInApp, appName } = useMemo(() => detectInAppBrowser(), []);
  // Google and Apple refuse to run inside Instagram and friends, so email is
  // the way in there and it is already open.
  const [showEmail, setShowEmail] = useState(isInApp);
  const terms = useTermsAgreement();

  useEffect(() => {
    if (open) void trackAuthEvent("auth_modal_opened", { metadata: { surface } });
  }, [open, surface]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terms.requireAgreement()) return;
    setLoading(true);
    void trackAuthEvent(
      isSignUp ? "signup_email_attempted" : "signin_email_attempted",
      { provider: "email" },
    );
    try {
      if (isSignUp) {
        const { error, data } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: authRedirectTo() },
        });
        if (error) throw error;
        // Send welcome email regardless of session
        if (data.user) {
          const displayName = data.user.user_metadata?.full_name || email.split("@")[0];
          await supabase.functions.invoke("send-transactional-email", {
            body: {
              templateName: "welcome-email",
              recipientEmail: email,
              idempotencyKey: `welcome-${data.user.id}`,
              templateData: { displayName },
            },
          }).catch(() => {});
          // Admin signup notification is handled server-side by the
          // on_auth_user_created_emails trigger (covers every provider).
        }
        if (data.session) {
          setActiveSessionFlag();
          void trackAuthEvent("signup_email_succeeded", {
            provider: "email",
            userId: data.user?.id ?? null,
          });
          onOpenChange(false);
          onAuthenticated?.();
        } else {
          void trackAuthEvent("signup_email_needs_confirmation", {
            provider: "email",
            userId: data.user?.id ?? null,
          });
          toast.success("Check your email to confirm your account!");
        }
      } else {
        const { error, data } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        if (data.session) {
          setActiveSessionFlag();
        }
        void trackAuthEvent("signin_email_succeeded", {
          provider: "email",
          userId: data.user?.id ?? null,
        });
        onOpenChange(false);
        onAuthenticated?.();
      }
    } catch (err: any) {
      void trackAuthEvent(
        isSignUp ? "signup_email_failed" : "signin_email_failed",
        { provider: "email", metadata: { message: err?.message } },
      );
      const { message, action } = describeAuthError(err?.message);
      toast.error(message);
      if (action === "switch-to-signin") setIsSignUp(false);
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async () => {
    if (!email.trim()) {
      toast.error("Type your email first, then tap this again.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authRedirectTo("/reset-password"),
      });
      if (error) toast.error(describeAuthError(error.message).message);
      else toast.success("Check your email for a reset link!");
    } catch {
      toast.error("Couldn't send that just now. Give it another go.");
    } finally {
      setLoading(false);
    }
  };

  const handleOAuthLogin = async (provider: OAuthProvider) => {
    if (!terms.requireAgreement()) return;
    if (isInApp) {
      const label = provider === "google" ? "Google" : "Apple";
      toast.error(
        `${label} sign-in doesn't work inside ${appName}. Tap the ⋯ menu and choose "Open in Safari", or use email below.`,
        { duration: 7000 },
      );
      setShowEmail(true);
      return;
    }
    // Still called on native even though nothing redirects: the caller uses it
    // to persist in-progress builder state, and an OAuth sheet that the fan
    // cancels should not be the thing that loses their setlist.
    onBeforeRedirect?.();

    setLoading(true);
    try {
      const result = await signInWithProvider(provider, "/", returnTo);
      if (result.status === "error") {
        toast.error(result.message);
        return;
      }
      // "cancelled" is the fan closing the sheet; "redirecting" is the web
      // tab on its way out. Neither wants a message.
      if (result.status !== "signed-in") return;

      // Native completes in-process, so there is no page load to pick the
      // session up — close the sheet and tell the caller, exactly as the
      // email path does.
      setActiveSessionFlag();
      onOpenChange(false);
      onAuthenticated?.();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="bg-card text-card-foreground border-border rounded-t-2xl max-h-[85vh] overflow-y-auto">
        <SheetHeader className="text-left sm:text-left pb-1 pr-8 max-w-sm mx-auto w-full">
          <SheetTitle className="font-display text-2xl text-card-foreground">Come on in</SheetTitle>
          <SheetDescription className="font-body text-card-foreground/80">
            {isInApp
              ? "New or returning, your email gets you in."
              : "New or returning, it's the same two buttons."}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 pt-3 max-w-sm mx-auto">
          {isInApp && (
            <p className="rounded-lg border border-primary/40 p-3 font-body text-sm text-card-foreground">
              You're inside {appName}, where Google and Apple sign-in won't work. Use email below,
              or tap <span className="font-mono">⋯</span> and choose Open in Safari.
            </p>
          )}

          {/* Before any way in — App Store guideline 1.2 */}
          <TermsAgreement
            agreed={terms.agreed}
            onAgreedChange={terms.setAgreed}
            nudged={terms.nudged}
            onCard
          />

          {/* Apple OAuth */}
          <Button
            variant="outline"
            className="w-full border-card-foreground/40 text-card-foreground hover:bg-muted/40 hover:text-card-foreground font-body gap-2 py-6 text-base"
            disabled={loading}
            onClick={() => void handleOAuthLogin("apple")}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
            </svg>
            Continue with Apple
          </Button>

          {/* Google OAuth — native Supabase */}
          <Button
            variant="outline"
            className="w-full border-card-foreground/40 text-card-foreground hover:bg-muted/40 hover:text-card-foreground font-body gap-2 py-6 text-base"
            disabled={loading}
            onClick={() => void handleOAuthLogin("google")}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            Continue with Google
          </Button>

          {!showEmail ? (
            <button
              type="button"
              onClick={() => setShowEmail(true)}
              className="w-full min-h-[44px] font-body text-sm text-card-foreground underline underline-offset-4"
            >
              Use email instead
            </button>
          ) : (
          <>
          <div className="flex rounded-lg border border-border overflow-hidden" role="group" aria-label="New or returning">
            {[true, false].map((signUp) => (
              <button
                key={String(signUp)}
                type="button"
                aria-pressed={isSignUp === signUp}
                onClick={() => setIsSignUp(signUp)}
                className={`flex-1 min-h-[44px] text-sm font-body font-medium transition-colors ${
                  isSignUp === signUp
                    ? "bg-primary text-primary-foreground"
                    : "bg-transparent text-card-foreground"
                }`}
              >
                {signUp ? "I'm new here" : "I have an account"}
              </button>
            ))}
          </div>

          {/* Email/password */}
          <form onSubmit={handleAuth} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="auth-email" className="font-body text-card-foreground text-sm">
                Email
              </Label>
              <Input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="bg-card/80 backdrop-blur-sm border-border text-card-foreground"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auth-password" className="font-body text-card-foreground text-sm">
                Password
              </Label>
              <Input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="bg-card/80 backdrop-blur-sm border-border text-card-foreground"
              />
            </div>
            <Button
              type="submit"
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-body"
              disabled={loading}
            >
              {loading ? "..." : isSignUp ? "Create my account" : "Sign in"}
            </Button>
            {!isSignUp && (
              <button
                type="button"
                onClick={() => void handleForgot()}
                disabled={loading}
                className="w-full min-h-[44px] font-body text-sm text-card-foreground underline underline-offset-4"
              >
                Forgot your password?
              </button>
            )}
          </form>
          </>
          )}

          <div className="pb-4" />
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default AuthModal;
