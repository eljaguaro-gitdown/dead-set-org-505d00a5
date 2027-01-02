import { useState } from "react";
import AuthModal from "@/components/AuthModal";

/**
 * Sign in, one tap from any page, without leaving it.
 *
 * It used to go to /auth, which lost the page behind it. Email sign-in and the
 * iOS app finish in place. On the web, Google and Apple still take the tab
 * away, so AuthModal carries this page along and brings the fan back to it.
 */
const SignInButton = ({ className }: { className?: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-haspopup="dialog">
        Sign in
      </button>
      <AuthModal
        open={open}
        onOpenChange={setOpen}
        surface="header"
        returnTo={`${window.location.pathname}${window.location.search}${window.location.hash}`}
      />
    </>
  );
};

export default SignInButton;
