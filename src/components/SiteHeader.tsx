import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Menu, Shield, MessageCircle, LogOut, User, UserX, Download, ListMusic, Home, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import CharlieMark from "@/components/CharlieMark";
import ShareAppButton from "@/components/ShareAppButton";
import SignInButton from "@/components/SignInButton";
import AnnouncementsBell from "@/components/AnnouncementsBell";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/hooks/useAuth";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
import { useHomeBase } from "@/hooks/useHomeBase";
import { isNativeApp } from "@/lib/nativeApp";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetClose,
  SheetTitle,
} from "@/components/ui/sheet";

interface SiteHeaderProps {
  children?: React.ReactNode;
  large?: boolean;
}

const SiteHeader = ({ children, large = false }: SiteHeaderProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const { user, signOut } = useAuth();
  const { playingSlot, playlistMode, playlistIndex, playlistSlots, activeSetlistId } = useAudioPlayer();
  const [isAdmin, setIsAdmin] = useState(false);
  const { unreadCount } = useUnreadMessages(user);
  const { shouldShowReturn } = useHomeBase();
  const onBuilder = location.pathname.startsWith("/builder");
  const onHome = location.pathname === "/";
  const cosmicCharlieCta = !onBuilder ? (
    <button
      onClick={() => navigate("/builder?wizard=true")}
      className="flex items-center gap-1.5 font-display italic text-sm tracking-wide text-[#0D0D0D] bg-gradient-to-r from-[#C9A84C] to-[#E8D48B] hover:from-[#E8D48B] hover:to-[#C9A84C] transition-all duration-300 rounded-md px-3.5 py-2 min-h-[40px] shadow-[0_0_16px_rgba(201,168,76,0.25)] hover:shadow-[0_0_24px_rgba(201,168,76,0.45)] whitespace-nowrap"
      title="Build a setlist with Cosmic Charlie"
    >
      <Sparkles className="w-3.5 h-3.5" />
      <span className="hidden lg:inline">Build with Cosmic Charlie</span>
      <span className="lg:hidden">Build</span>
    </button>
  ) : null;
  useEffect(() => {
    if (!user) { setIsAdmin(false); return; }
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle()
      .then(({ data }) => setIsAdmin(!!data));
  }, [user]);

  const adminLink = isAdmin ? (
    <button
      onClick={() => navigate("/admin")}
      className="flex items-center gap-1.5 text-xs font-mono text-dead-gold hover:text-dead-gold/80 transition-colors tracking-wider uppercase"
      title="Admin Dashboard"
    >
      <Shield className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Admin</span>
    </button>
  ) : null;

  const profileLink = user ? (
    <button
      onClick={() => navigate("/profile")}
      className="flex items-center gap-1.5 text-xs font-mono text-foreground/75 hover:text-foreground transition-colors tracking-wider uppercase"
      title="Profile"
    >
      <User className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Profile</span>
    </button>
  ) : null;

  const messagesLink = user ? (
    <button
      onClick={() => navigate("/messages")}
      className="relative flex items-center gap-1.5 text-xs font-mono text-foreground/75 hover:text-foreground transition-colors tracking-wider uppercase"
      title="Messages"
    >
      <MessageCircle className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Messages</span>
      {unreadCount > 0 && (
        <>
          <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-mono flex items-center justify-center z-10">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
          <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-primary animate-ping opacity-75" />
        </>
      )}
    </button>
  ) : null;

  const nowPlaying = playingSlot ? (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex items-stretch rounded-md bg-primary/10 border border-primary/20 max-w-[220px] sm:max-w-[260px] overflow-hidden"
    >
      <button
        type="button"
        onClick={() => activeSetlistId && navigate(`/setlist/${activeSetlistId}`)}
        disabled={!activeSetlistId}
        className="flex items-center gap-1.5 px-2 py-1 hover:bg-primary/15 transition-colors disabled:cursor-default disabled:hover:bg-transparent min-w-0"
        title={activeSetlistId ? "Open setlist" : "Now playing"}
        aria-label={activeSetlistId ? `Open setlist for ${playingSlot.song.title}` : `Now playing: ${playingSlot.song.title}`}
      >
        <div className="flex items-end gap-[2px] h-3 shrink-0">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-[2px] bg-primary rounded-full"
              animate={{ height: ["4px", "12px", "6px", "10px", "4px"] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
            />
          ))}
        </div>
        <span className="text-[10px] sm:text-xs font-body text-foreground truncate">
          {playingSlot.song.title}
        </span>
        {playlistMode && (
          <span className="text-[9px] font-mono text-foreground/75 tabular-nums shrink-0">
            {playlistIndex + 1}/{playlistSlots.length}
          </span>
        )}
      </button>
      {shouldShowReturn && (
        <button
          type="button"
          onClick={() => navigate("/my-setlists")}
          className="flex items-center justify-center px-1.5 border-l border-primary/20 text-primary/80 hover:text-primary hover:bg-primary/15 transition-colors shrink-0"
          title="Back to My Setlists"
          aria-label="Back to My Setlists"
        >
          <Home className="w-3.5 h-3.5" />
        </button>
      )}
    </motion.div>
  ) : null;

  const returnToSetlistsPill = shouldShowReturn ? (
    <button
      type="button"
      onClick={() => navigate("/my-setlists")}
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary/10 border border-primary/30 text-dead-gold hover:bg-primary/20 hover:border-primary/50 transition-colors"
      title="Back to My Setlists"
      aria-label="Back to My Setlists"
    >
      <ListMusic className="w-3.5 h-3.5" />
      <span className="text-[10px] sm:text-xs font-mono tracking-wider uppercase hidden lg:inline">My Setlists</span>
    </button>
  ) : null;

  // The Songbook is new — draw the eye until we decide to stop.
  // Flip to false to keep the link but drop the NEW treatment.
  const SONGBOOK_IS_NEW = true;

  // In the phone menu it fills its row like the other menu items, so a tap
  // anywhere on the row opens the Songbook instead of just closing the menu.
  const songbookLink = (inMenu = false) => (
    <button
      onClick={() => navigate("/songbook")}
      className={`relative flex items-center gap-1.5 font-mono tracking-wider uppercase transition-colors text-xs text-foreground/85 hover:text-primary${
        inMenu ? " min-h-[44px] w-full" : ""
      }`}
      title="The Songbook — one song a week, by era"
    >
      <span>Songbook</span>
      {SONGBOOK_IS_NEW && (
        <span className="relative flex items-center">
          <span className="font-mono text-[9px] tracking-[0.1em] text-primary-foreground bg-primary rounded-[3px] px-1 py-[1px] leading-none">
            NEW
          </span>
          <span className="absolute inset-0 rounded-[3px] bg-primary animate-ping opacity-40" />
        </span>
      )}
    </button>
  );

  const isRepeatVisitor = typeof window !== "undefined" && !!localStorage.getItem("dead_set_visited");

  useEffect(() => {
    localStorage.setItem("dead_set_visited", "1");
  }, []);

  // The full row needs about 1050px for a guest and 1420px for an admin. Until it
  // fits, tablets and sideways phones keep the short row and the menu.
  const fullRow = user ? "hidden min-[1440px]:flex" : "hidden min-[1100px]:flex";
  const shortRow = user ? "flex min-[1440px]:hidden" : "flex min-[1100px]:hidden";

  return (
    <header className="border-b border-border/50 px-6 sm:px-12 py-4 sm:py-5 flex items-center justify-between">
      <button
        onClick={() => navigate("/")}
        className="flex max-sm:shrink-0 items-center gap-3 sm:gap-4 group"
      >
        <CharlieMark size={large ? (isMobile ? 36 : 48) : (isMobile ? 28 : 40)} />
        <span
          className={`font-display text-foreground tracking-tight transition-colors group-hover:text-primary ${
            large ? "text-xl sm:text-2xl md:text-3xl" : "text-lg sm:text-xl md:text-2xl"
          } ${
            // One line beside Sign in on the narrowest phones (320px).
            user ? "max-[369px]:sr-only sm:max-[1439px]:whitespace-nowrap" : "whitespace-nowrap max-[359px]:text-base"
          } ${
            // Away from home the phone row also holds Build, and the name
            // would run under it. The mark still goes home, and is still named.
            !onHome ? "max-sm:sr-only" : ""
          }`}
        >
          Dead-Set.Org
        </span>
      </button>
      {(
        <>
          {/* Desktop nav */}
          <div className={`${fullRow} items-center gap-4 sm:gap-6`}>
            {nowPlaying}
            {!nowPlaying && returnToSetlistsPill}
            {songbookLink()}
            {cosmicCharlieCta}
            <ShareAppButton />
            {user && <AnnouncementsBell variant="desktop" />}
            {messagesLink}
            {profileLink}
            {adminLink}
            {children}
            {!user && (
              <SignInButton className="font-mono text-xs tracking-wider text-foreground border border-foreground/50 rounded-md px-3 min-h-[44px] hover:bg-foreground/10 transition-colors uppercase whitespace-nowrap" />
            )}
            {user && (
              <button
                onClick={async () => { await signOut(); navigate("/"); }}
                className="flex items-center gap-1.5 text-xs font-mono text-foreground/75 hover:text-foreground transition-colors tracking-wider uppercase"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
          {/* Mobile: persistent top-level actions + hamburger. The Songbook
              lives in the menu here: as a pill it pushed the hamburger, the
              only route to Delete Account, off a 375–390px screen. */}
          <div className={`${shortRow} items-center gap-2`}>
            {/* No room for this and Build at 320px; the browser's Back does the same. */}
            {!nowPlaying && returnToSetlistsPill && (
              <div className={onHome ? "" : "max-[359px]:hidden"}>{returnToSetlistsPill}</div>
            )}
            {/* On the home page building has its own button under the search,
                so the top row belongs to Sign in and the menu. */}
            {!onHome && cosmicCharlieCta}
            {/* Always in reach: announcements and messages when signed in, Sign in when not */}
            {user ? (
              <>
                <AnnouncementsBell variant="mobile" />
                <button
                  onClick={() => navigate("/messages")}
                  className="relative p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-foreground/75 hover:text-foreground transition-colors"
                  title="Messages"
                >
                  <MessageCircle className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <>
                      <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-mono flex items-center justify-center z-10">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                      <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary animate-ping opacity-75" />
                    </>
                  )}
                </button>
              </>
            ) : (
              <SignInButton className="font-body text-sm font-semibold text-foreground border border-foreground/60 rounded-md px-3.5 min-h-[44px] hover:bg-foreground/10 transition-colors whitespace-nowrap" />
            )}
            <Sheet>
              <SheetTrigger asChild>
                <button className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-foreground" aria-label="Open menu">
                  <Menu className="w-5 h-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[280px] bg-background border-border p-0">
              <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                {/* Scrolls, or a phone on its side cannot reach Delete Account
                    and Sign Out at the foot of it. */}
                <nav className="flex h-full flex-col gap-1 overflow-y-auto overscroll-contain p-5 pt-14">
                  {nowPlaying && <div className="mb-2">{nowPlaying}</div>}
                  <SheetClose asChild>{songbookLink(true)}</SheetClose>
                  {React.Children.map(children, (child) =>
                    child ? (
                      <SheetClose asChild>
                        <div className="min-h-[44px] flex items-center">{child}</div>
                      </SheetClose>
                    ) : null
                  )}
                  <div className="h-px bg-border/40 my-2" />
                  {messagesLink && (
                    <SheetClose asChild>
                      <div className="min-h-[44px] flex items-center">{messagesLink}</div>
                    </SheetClose>
                  )}
                  {adminLink && (
                    <SheetClose asChild>
                      <div className="min-h-[44px] flex items-center">{adminLink}</div>
                    </SheetClose>
                  )}
                  {!isNativeApp() && !window.matchMedia("(display-mode: standalone)").matches && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) && (
                    <SheetClose asChild>
                      <button
                        onClick={() => {
                          const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
                          if (standalone) return;
                          // Try native prompt if available
                          const evt = (window as any).__pwaInstallPrompt;
                          if (evt) {
                            evt.prompt();
                          } else if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) {
                            alert('Tap the Share button (square with arrow) then "Add to Home Screen"');
                          } else {
                            alert('Tap the browser menu (⋮) then "Add to Home Screen"');
                          }
                        }}
                        className="min-h-[44px] flex items-center gap-1.5 text-xs font-mono text-dead-gold hover:text-dead-gold/80 transition-colors tracking-wider uppercase"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Install App
                      </button>
                    </SheetClose>
                  )}
                  {/* Not a SheetClose: without a native share sheet (desktop
                      Firefox) this opens its own list of ways to share, and
                      closing the menu on the same tap took the list with it. */}
                  <div className="min-h-[44px] flex items-center">
                    <ShareAppButton variant="full" className="w-full justify-start" />
                  </div>
                  {user && (
                    <>
                      <div className="h-px bg-border/40 my-2" />
                      <SheetClose asChild>
                        <button
                          onClick={() => navigate("/profile")}
                          className="min-h-[44px] flex items-center gap-1.5 text-xs font-mono text-foreground/75 hover:text-foreground transition-colors tracking-wider uppercase"
                        >
                          <User className="w-3.5 h-3.5" />
                          Profile
                        </button>
                      </SheetClose>
                      {/* App Store guideline 5.1.1(v): one tap from the menu,
                          named for what it does. */}
                      <SheetClose asChild>
                        <button
                          onClick={() => navigate("/profile#delete-account")}
                          className="min-h-[44px] flex items-center gap-1.5 text-xs font-mono text-foreground/75 hover:text-destructive transition-colors tracking-wider uppercase"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          Delete Account
                        </button>
                      </SheetClose>
                      <SheetClose asChild>
                        <button
                          onClick={async () => { await signOut(); navigate("/"); }}
                          className="min-h-[44px] flex items-center gap-1.5 text-xs font-mono text-foreground/75 hover:text-foreground transition-colors tracking-wider uppercase"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign Out
                        </button>
                      </SheetClose>
                    </>
                  )}
                </nav>
              </SheetContent>
            </Sheet>
          </div>
        </>
      )}
    </header>
  );
};

export default SiteHeader;
