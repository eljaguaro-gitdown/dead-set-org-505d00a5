/**
 * Save on the setlist page, for someone who is not signed in yet.
 *
 * The tap has to survive the sign-in: in place (email, the iOS app) and across
 * a page load (Google and Apple on the web). And a sheet closed without
 * signing in has to drop it.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string },
  saved: false,
  saveFavorite: vi.fn(async (_id: string) => true),
  toggleFavorite: vi.fn(async (_id: string) => true),
  modal: {} as {
    open?: boolean;
    returnTo?: string;
    onOpenChange?: (o: boolean) => void;
    onAuthenticated?: () => void;
  },
  Stub: () => null,
}));

vi.mock("@/integrations/supabase/client", () => {
  const single: Record<string, unknown> = {
    setlists: {
      id: "s1", title: "Althea nights", creator_id: "someone-else", description: null, era_id: null,
      is_public: true, is_collaborative: false, play_count: 0, upvote_count: 12,
      created_at: "2026-10-01", updated_at: "2026-10-01", playable_slot_count: 1,
    },
    profiles: { display_name: "A Head" },
    songs: { id: "song", title: "Althea", tags: [], times_played: 270 },
  };
  const rows = (t: string) =>
    t === "setlist_slots"
      ? [{ id: "slot-1", setlist_id: "s1", song_id: "song", notable_version_id: null, set_number: 1, position: 0, segue_to_next: false, notes: null }]
      : [];
  const chain = (t: string): unknown =>
    new Proxy({}, {
      get(_, p) {
        if (p === "then") return (res: (v: unknown) => unknown) => Promise.resolve({ data: rows(t), error: null }).then(res);
        if (p === "single" || p === "maybeSingle") return () => Promise.resolve({ data: single[t] ?? null, error: null });
        return () => chain(t);
      },
    });
  return {
    supabase: {
      from: (t: string) => chain(t),
      rpc: () => Promise.resolve({ data: null, error: null }),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    },
  };
});
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mocks.user, loading: false }) }));
vi.mock("@/hooks/useFavorites", () => ({
  useFavorites: () => ({
    isFavorite: () => mocks.saved,
    toggleFavorite: mocks.toggleFavorite,
    saveFavorite: mocks.saveFavorite,
  }),
}));
vi.mock("@/components/AuthModal", () => ({
  default: (props: typeof mocks.modal) => {
    mocks.modal = props;
    return props.open ? <p>sign-in sheet</p> : null;
  },
}));
vi.mock("@/lib/tapeIndex", () => ({ findNight: vi.fn(async () => null), findSongDefault: vi.fn(async () => null) }));
vi.mock("@/contexts/AudioPlayerContext", () => ({
  useAudioPlayer: () => ({ playSingle: vi.fn(), playSetlist: vi.fn(), playingSlot: null }),
}));
vi.mock("@/hooks/useFavoriteSongs", () => ({
  useFavoriteSongs: () => ({ isFavoriteVersion: () => false, toggleFavoriteSong: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/trackCtaClick", () => ({ trackCtaClick: vi.fn() }));
vi.mock("@/components/SetlistComments", () => ({ default: mocks.Stub }));
vi.mock("@/components/ReportDialog", () => ({ default: mocks.Stub }));
vi.mock("@/components/SafetyMenu", () => ({ default: mocks.Stub }));
vi.mock("@/components/ShareDropdown", () => ({ default: mocks.Stub }));
vi.mock("@/components/ShareFlow", () => ({ default: mocks.Stub }));
vi.mock("@/components/ShowPlate", () => ({ default: mocks.Stub }));
vi.mock("@/components/TapeHunt", () => ({ default: mocks.Stub }));
vi.mock("@/components/EraArt", () => ({ EraBorder: mocks.Stub }));

import SetlistPoster from "@/pages/SetlistPoster";

const Where = () => <output>{useLocation().pathname}</output>;
const tree = () => (
  <MemoryRouter initialEntries={["/setlist/s1"]}>
    <Where />
    <Routes>
      <Route path="/setlist/:id" element={<SetlistPoster />} />
      <Route path="*" element={null} />
    </Routes>
  </MemoryRouter>
);
const save = () => screen.findByRole("button", { name: "Save" });

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  mocks.user = null;
  mocks.saved = false;
});

describe("Save on the setlist page", () => {
  it("has hearts and no upvotes, even on a setlist that had them", async () => {
    const { container } = render(tree());
    await save();
    expect(container.textContent).not.toMatch(/upvote/i);
    expect(container.textContent).not.toContain("12");
  });

  it("signed out, opens the sheet without leaving, and will come back to this page", async () => {
    render(tree());
    fireEvent.click(await save());
    expect(screen.getByText("sign-in sheet")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("/setlist/s1");
    expect(mocks.modal.returnTo).toBe("/setlist/s1");
    expect(mocks.toggleFavorite).not.toHaveBeenCalled();
  });

  it.each(["session first", "sheet first"])("saves after an in-place sign-in, once (%s)", async (order) => {
    const view = render(tree());
    fireEvent.click(await save());
    const session = () => { mocks.user = { id: "u" }; view.rerender(tree()); };
    const sheet = () => act(() => { mocks.modal.onOpenChange!(false); mocks.modal.onAuthenticated!(); });
    if (order === "session first") { session(); sheet(); } else { sheet(); session(); }
    await waitFor(() => expect(mocks.saveFavorite).toHaveBeenCalledWith("s1"));
    // Nothing is left waiting to save it again on a later visit.
    expect(sessionStorage.length).toBe(0);
  });

  it("saves when Google or Apple brings them back on a fresh page load", async () => {
    const before = render(tree());
    fireEvent.click(await save());
    before.unmount();
    mocks.user = { id: "u" };
    render(tree());
    await waitFor(() => expect(mocks.saveFavorite).toHaveBeenCalledTimes(1));
  });

  it("forgets the save when they close the sheet instead", async () => {
    const view = render(tree());
    fireEvent.click(await save());
    act(() => mocks.modal.onOpenChange!(false));
    mocks.user = { id: "u" };
    view.rerender(tree());
    await save();
    expect(mocks.saveFavorite).not.toHaveBeenCalled();
  });

  it("signed in, one tap saves, and a saved one says so", async () => {
    mocks.user = { id: "u" };
    const view = render(tree());
    fireEvent.click(await save());
    expect(mocks.toggleFavorite).toHaveBeenCalledWith("s1");
    mocks.saved = true;
    view.rerender(tree());
    expect(await screen.findByRole("button", { name: "Saved" })).toHaveAttribute("aria-pressed", "true");
  });
});
