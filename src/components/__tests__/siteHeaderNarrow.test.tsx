import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

/**
 * The phone header below 375px.
 *
 * Signed in at 320px the row was wider than the screen: with the My Setlists
 * pill it ran 54px over and the hamburger, the only route to Delete Account
 * (App Store 5.1.1(v)), was entirely off-screen. Below 375px the wordmark and
 * the pill now give way, and the pill's link moves into the menu.
 *
 * jsdom applies no media queries, so this file pins the WIRING: which element
 * carries which breakpoint, and that the pill and its menu row can never both
 * show or both hide at one width. That the row then fits is a measurement, and
 * it was taken in a browser with the real fonts at 320-430px (see the commit).
 */

const navigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => navigate };
});

let mockUser: { id: string } | null = null;
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, loading: false, signOut: vi.fn() }),
}));
let mockPlayingSlot: { song: { title: string } } | null = null;
vi.mock("@/contexts/AudioPlayerContext", () => ({
  useAudioPlayer: () => ({
    playingSlot: mockPlayingSlot,
    playlistMode: false,
    playlistIndex: 0,
    playlistSlots: [],
    activeSetlistId: null,
  }),
}));
vi.mock("@/hooks/useUnreadMessages", () => ({ useUnreadMessages: () => ({ unreadCount: 0 }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/components/ShareAppButton", () => ({ default: () => <span>share</span> }));
vi.mock("@/components/AnnouncementsBell", () => ({ default: () => <span>bell</span> }));
vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.maybeSingle = () => Promise.resolve({ data: null });
  return { supabase: { from: () => chain } };
});

import SiteHeader from "@/components/SiteHeader";

const HOME_BASE = "dead_set_home_base";

const renderHeader = (path = "/about") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <SiteHeader />
    </MemoryRouter>,
  );

const wordmark = () => {
  const el = document.querySelector("[data-wordmark]");
  if (!el) throw new Error("no wordmark rendered");
  return el as HTMLElement;
};

/** The pixel value in a `max-[Npx]:` or `min-[Npx]:` class that hides the element. */
const hiddenAt = (el: Element, bound: "max" | "min"): number => {
  const hit = [...el.classList].map((c) => new RegExp(`^${bound}-\\[(\\d+)px\\]:hidden$`).exec(c)).find(Boolean);
  if (!hit) throw new Error(`no ${bound}-[Npx]:hidden class on: ${el.className}`);
  return Number(hit[1]);
};

const openMenu = () => {
  fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
  return within(screen.getByRole("dialog"));
};

beforeEach(() => {
  navigate.mockClear();
  mockUser = null;
  mockPlayingSlot = null;
  sessionStorage.clear();
  localStorage.clear();
});

describe("SiteHeader below 375px", () => {
  it("signed in, the wordmark gives way below 375px", () => {
    mockUser = { id: "u1" };
    renderHeader();
    expect(wordmark()).toHaveTextContent("Dead-Set.Org");
    expect(hiddenAt(wordmark(), "max")).toBe(374);
  });

  it("signed out, the wordmark stays down to 360px", () => {
    renderHeader();
    expect(hiddenAt(wordmark(), "max")).toBe(359);
  });

  it("the home button is named for where it goes, with or without the wordmark", () => {
    // With the wordmark hidden the only content left is the mark, whose alt is
    // "Cosmic Charlie": not a name for the way home.
    for (const user of [null, { id: "u1" }]) {
      mockUser = user;
      const { unmount } = renderHeader();
      const home = screen.getByRole("button", { name: "Dead-Set.Org home" });
      fireEvent.click(home);
      expect(navigate).toHaveBeenLastCalledWith("/");
      unmount();
    }
  });

  it("the header tightens its side padding below 375px", () => {
    renderHeader();
    expect(screen.getByRole("banner").classList.contains("max-[374px]:px-4")).toBe(true);
  });

  describe("with My Setlists as the home base", () => {
    beforeEach(() => {
      mockUser = { id: "u1" };
      sessionStorage.setItem(HOME_BASE, "/my-setlists");
    });

    it("the pill leaves the row exactly where its menu row appears", () => {
      renderHeader();
      const pills = screen.getAllByRole("button", { name: "Back to My Setlists" });
      expect(pills.length).toBeGreaterThan(0);
      const pillHiddenUpTo = pills.map((p) => hiddenAt(p, "max"));
      expect(new Set(pillHiddenUpTo).size).toBe(1);

      const row = openMenu().getByRole("button", { name: "My Setlists" });
      // Hidden up to N, shown from N+1: no width shows both, none shows neither.
      expect(hiddenAt(row, "min")).toBe(pillHiddenUpTo[0] + 1);
      // And the signed-in wordmark gives way at the same width as the pill.
      expect(hiddenAt(wordmark(), "max")).toBe(pillHiddenUpTo[0]);
    });

    it("the menu row goes to My Setlists", () => {
      renderHeader();
      fireEvent.click(openMenu().getByRole("button", { name: "My Setlists" }));
      expect(navigate).toHaveBeenCalledWith("/my-setlists");
    });

    it("Delete Account is still in the menu beside it", () => {
      renderHeader();
      const menu = openMenu();
      fireEvent.click(menu.getByRole("button", { name: "Delete Account" }));
      expect(navigate).toHaveBeenCalledWith("/profile#delete-account");
    });

    it("while a song plays, the now-playing chip carries the way back and the row stays out", () => {
      // The chip in the menu already ends in a Back to My Setlists button; a
      // second row under it would say the same thing twice.
      mockPlayingSlot = { song: { title: "Bertha" } };
      renderHeader();
      const menu = openMenu();
      expect(menu.getByRole("button", { name: "Back to My Setlists" })).toBeInTheDocument();
      expect(menu.queryByRole("button", { name: "My Setlists" })).toBeNull();
    });

    it("on My Setlists itself there is nothing to return to", () => {
      renderHeader("/my-setlists");
      expect(screen.queryByRole("button", { name: "Back to My Setlists" })).toBeNull();
      expect(openMenu().queryByRole("button", { name: "My Setlists" })).toBeNull();
    });
  });

  it("with no home base the menu has no My Setlists row", () => {
    mockUser = { id: "u1" };
    renderHeader();
    expect(screen.queryByRole("button", { name: "Back to My Setlists" })).toBeNull();
    expect(openMenu().queryByRole("button", { name: "My Setlists" })).toBeNull();
  });
});
