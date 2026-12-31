import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Menu, Shield, MessageCircle, LogOut, User, UserX, Download, ListMusic, Home, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import CharlieMark from "@/components/CharlieMark";
import ShareAppButton from "@/components/ShareAppButton";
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
  const cosmicCharlieCta = !onBuilder ? (
    <button
      onClick={() => navigate("/builder?wizard=true")}
      className="flex items-center gap-1.5 font-display italic text-sm tracking-wide text-[#0D0D0D] bg-gradient-to-r from-[#C9A84C] to-[#E8D48B] hover:from-[#E8D48B] hover:to-[#C9A84C] transition-all duration-300 rounded-md px-3.5 py-2 min-h-[40px] shadow-[0_0_16px_rgba(201,168,76,0.25)] hover:shadow-[0_0_24px_rgba(201,168,76,0.45)] whitespace-nowrap"
      title="Build a setlist with Cosmic Charlie"
    >
      <Sparkles className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Build with Cosmic Charlie</span>
      <span className="sm:hidden">Build</span>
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

  // Below 375px the phone row has no room for this pill: with it, a signed-in
  // row is 274px of controls on a 272px line, and the hamburger (the only route
  // to Delete Account) went off the right edge of a 320px screen. There it
  // moves into the menu as returnToSetlistsMenuRow.
  const returnToSetlistsPill = shouldShowReturn ? (
    <button
      type="button"
      onClick={() => navigate("/my-setlists")}
      className="max-[374px]:hidden flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary/10 border border-primary/30 text-dead-gold hover:bg-primary/20 hover:border-primary/50 transition-colors"
      title="Back to My Setlists"
      aria-label="Back to My Setlists"
    >
      <ListMusic className="w-3.5 h-3.5" />
      <span className="text-[10px] sm:text-xs font-mono tracking-wider uppercase hidden sm:inline">My Setlists</span>
    </button>
  ) : null;

  const returnToSetlistsMenuRow = shouldShowReturn ? (
    <button
      type="button"
      onClick={() => navigate("/my-setlists")}
      className="min-[375px]:hidden min-h-[44px] w-full flex items-center gap-1.5 text-xs font-mono text-dead-gold hover:text-dead-gold/80 transition-colors tracking-wider uppercase"
    >
      <ListMusic className="w-3.5 h-3.5" />
      My Setlists
    </button>
  ) : null;

  // The wordmark gives way before the controls do. Signed in, the row carries
  // the bell and Messages as well as Build, and the two-line wordmark fits
  // beside them only from 375px; signed out it fits from 360px (at 340 Build
  // sat 2px over the landing page's larger wordmark). Below that the mark alone
  // is the way home, so the button carries its own name.
  const wordmarkNarrow = user ? "max-[374px]:hidden" : "max-[359px]:hidden";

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

  return (
    <header className="border-b border-border/50 px-6 max-[374px]:px-4 sm:px-12 py-4 sm:py-5 flex items-center justify-between">
      <button
        onClick={() => navigate("/")}
        aria-label="Dead-Set.Org home"
        className="flex items-center gap-3 sm:gap-4 group"
      >
        <CharlieMark size={large ? (isMobile ? 36 : 48) : (isMobile ? 28 : 40)} />
        <span
          data-wordmark
          className={`font-display text-foreground tracking-tight transition-colors group-hover:text-primary ${wordmarkNarrow} ${
            large ? "text-xl sm:text-2xl md:text-3xl" : "text-lg sm:text-xl md:text-2xl"
          }`}
        >
          Dead-Set.Org
        </span>
      </button>
      {(
        <>
          {/* Desktop nav */}
          <div className="hidden sm:flex items-center gap-4 sm:gap-6">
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
          <div className="sm:hidden flex items-center gap-2">
            {!nowPlaying && returnToSetlistsPill}
            {cosmicCharlieCta}
            {/* Persistent mobile: Announcements + Messages for logged-in, Sign In for repeat guests */}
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
              <button
                onClick={() => navigate("/auth")}
                className="font-mono text-[10px] tracking-[0.15em] text-dead-gold border border-primary/40 rounded-md px-3 py-2.5 min-h-[44px] hover:bg-primary/10 transition-colors uppercase"
              >
                Sign In
              </button>
            )}
            <Sheet>
              <SheetTrigger asChild>
                <button className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-foreground" aria-label="Open menu">
                  <Menu className="w-5 h-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[280px] bg-background border-border p-0">
              <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                <nav className="flex flex-col gap-1 p-5 pt-14">
                  {nowPlaying && <div className="mb-2">{nowPlaying}</div>}
                  {!nowPlaying && returnToSetlistsMenuRow && (
                    <SheetClose asChild>{returnToSetlistsMenuRow}</SheetClose>
                  )}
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
                  <SheetClose asChild>
                    <div className="min-h-[44px] flex items-center">
                      <ShareAppButton variant="full" className="w-full justify-start" />
                    </div>
                  </SheetClose>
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
