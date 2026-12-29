/**
 * "Could not ask the Archive" is not "no tape of this night", on the poster.
 *
 * SetlistPoster's prefetch asks findNight for every dated slot with no stored
 * url. Its catch leaves the night's key UNSET when findNight throws, and only a
 * real null answer is written as null. The page reads that difference: a null
 * greys the row and labels it "no tape" (isKnownUnplayable), and an unset key
 * stays optimistic so the tap can still find the night.
 *
 * The 2026-11-07 pre-release gate mutated the catch to write `[key, null]` and
 * every SetlistPoster test stayed green. At the time nothing on the page read
 * null differently from unset, so the mutant changed nothing a test could see.
 * Now the row does, and these tests render the page and assert what the row
 * says in each case. Both halves are needed: the throw case alone would pass
 * on a page that never says "no tape" at all.
 */
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from "vitest";
import { render, screen, cleanup, act, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  findNight: vi.fn(),
  findSongDefault: vi.fn(),
  playSingle: vi.fn(),
  Stub: () => null,
  SONG: { id: "11111111-1111-4111-8111-111111111111", title: "Althea" },
  NIGHT: "1991-09-10",
  // Per test: does the slot name its night, and what has the precompute job
  // (setlist_slot_playability) said about it.
  fixture: { dated: true, job: null as null | "playable" | "unresolved" | "error" },
}));
const { SONG, NIGHT } = mocks;

vi.mock("@/lib/tapeIndex", () => ({
  findNight: mocks.findNight,
  findSongDefault: mocks.findSongDefault,
}));

vi.mock("@/integrations/supabase/client", () => {
  const { SONG, NIGHT } = mocks;
  const single: Record<string, unknown> = {
    setlists: {
      id: "s1", title: "Althea nights", creator_id: "someone-else", description: null,
      era_id: null, is_public: true, is_collaborative: false, play_count: 0,
      upvote_count: 0, created_at: "2026-10-01", updated_at: "2026-10-01", playable_slot_count: 1,
    },
    profiles: { display_name: "A Head" },
    songs: { ...SONG, tags: [], times_played: 270 },
    // Names its night, carries no tape: exactly the slot the prefetch asks
    // findNight about.
    notable_versions: {
      id: "v1", song_id: SONG.id, show_date: NIGHT, archive_org_url: null,
      venue: "Madison Square Garden", city: null, era_id: null, rating: null, description: null,
    },
  };
  const rows = (table: string): unknown[] => {
    const { dated, job } = mocks.fixture;
    if (table === "setlist_slots") {
      return [{
        id: "slot-1", setlist_id: "s1", song_id: SONG.id, notable_version_id: dated ? "v1" : null,
        set_number: 1, position: 0, segue_to_next: false, notes: null,
      }];
    }
    if (table === "setlist_slot_playability") return job ? [{ slot_id: "slot-1", status: job }] : [];
    return [];
  };
  const chain = (table: string): unknown =>
    new Proxy({}, {
      get(_, prop) {
        if (prop === "then") {
          return (res: (v: unknown) => unknown) =>
            Promise.resolve({ data: rows(table), error: null }).then(res);
        }
        if (prop === "single" || prop === "maybeSingle") {
          return () => Promise.resolve({ data: single[table] ?? null, error: null });
        }
        return () => chain(table);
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

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("@/contexts/AudioPlayerContext", () => ({
  useAudioPlayer: () => ({ playSingle: mocks.playSingle, playSetlist: vi.fn(), playingSlot: null }),
}));
vi.mock("@/hooks/useFavorites", () => ({ useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn() }) }));
vi.mock("@/hooks/useFavoriteSongs", () => ({
  useFavoriteSongs: () => ({ isFavoriteVersion: () => false, toggleFavoriteSong: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/trackCtaClick", () => ({ trackCtaClick: vi.fn() }));
// Widgets with their own data, not under test.
vi.mock("@/components/SetlistComments", () => ({ default: mocks.Stub }));
vi.mock("@/components/ReportDialog", () => ({ default: mocks.Stub }));
vi.mock("@/components/SafetyMenu", () => ({ default: mocks.Stub }));
vi.mock("@/components/ShareDropdown", () => ({ default: mocks.Stub }));
vi.mock("@/components/ShareFlow", () => ({ default: mocks.Stub }));
vi.mock("@/components/ShowPlate", () => ({ default: mocks.Stub }));
vi.mock("@/components/TapeHunt", () => ({ default: mocks.Stub }));
vi.mock("@/components/EraArt", () => ({ EraBorder: mocks.Stub }));

import { MotionGlobalConfig } from "framer-motion";
import SetlistPoster from "@/pages/SetlistPoster";

const renderPoster = () =>
  render(
    <MemoryRouter initialEntries={["/setlist/s1"]}>
      <Routes><Route path="/setlist/:id" element={<SetlistPoster />} /></Routes>
    </MemoryRouter>,
  );

/** The ruled line for the slot: the clickable row that carries its title. */
const row = async () => {
  const titles = await screen.findAllByText(SONG.title);
  const r = titles.map((t) => t.closest("div.group")).find(Boolean) as HTMLElement | undefined;
  if (!r) throw new Error("no setlist row for the slot");
  return r;
};

/** Let the prefetch's awaits and its one state write run to the end. */
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

/**
 * What a no-tape row RENDERS, measured with getComputedStyle rather than read
 * off a class name: the row is a motion.div whose inline opacity beats any
 * class, so a className check passed on a row that rendered at full opacity
 * until the 2026-12-29 gate measured it. The title fades to 0.65; the row and
 * its "no tape" label stay at full strength, because 50% on the row failed
 * contrast. Animations are skipped below so the row's value is the animation's
 * target, not a frame of it.
 */
const titleOf = (r: HTMLElement) => r.querySelector<HTMLElement>(".font-hand")!;
// jsdom reports an unset opacity as "", where a browser reports "1".
const opacityOf = (el: HTMLElement) => getComputedStyle(el).opacity || "1";
const expectDimmed = (r: HTMLElement) => waitFor(() => {
  expect(titleOf(r).textContent).toBe(SONG.title);
  expect(opacityOf(titleOf(r))).toBe("0.65");
  expect(opacityOf(r)).toBe("1"); // never the whole row: the label must stay legible
});
const expectFullOpacity = (r: HTMLElement) => waitFor(() => {
  expect(opacityOf(titleOf(r))).toBe("1");
  expect(opacityOf(r)).toBe("1");
});

beforeAll(() => { MotionGlobalConfig.skipAnimations = true; });
afterAll(() => { MotionGlobalConfig.skipAnimations = false; });

beforeEach(() => {
  mocks.findNight.mockReset();
  mocks.findSongDefault.mockReset().mockResolvedValue(null);
  mocks.playSingle.mockReset();
  mocks.fixture = { dated: true, job: null };
});
afterEach(cleanup);

describe("SetlistPoster prefetch: a night it could not ask about stays playable", () => {
  it("findNight THROWS: no 'no tape' on the row, no count, and the tap still names the night", async () => {
    mocks.findNight.mockRejectedValue(new Error("archive.org 503"));
    renderPoster();
    const r = await row();
    await waitFor(() => expect(mocks.findNight).toHaveBeenCalledWith(SONG.title, NIGHT, SONG.id));
    await settle();

    expect(r.textContent).not.toMatch(/no tape/i);
    await expectFullOpacity(r);
    expect(screen.queryByText(/\d+\/\d+ on tape/)).toBeNull();

    // The player gets the night itself, with no url, so it resolves it at play
    // time rather than being told there is nothing to find.
    fireEvent.click(r);
    expect(mocks.playSingle).toHaveBeenCalledTimes(1);
    const slot = mocks.playSingle.mock.calls[0][0];
    expect(slot.version).toMatchObject({ show_date: NIGHT, archive_org_url: null });
    expect(slot.directTrackUrl).toBeNull();
  });

  it("findNight answers NULL: the row says 'no tape', its title fades, and the count agrees", async () => {
    mocks.findNight.mockResolvedValue(null);
    renderPoster();
    const r = await row();
    await waitFor(() => expect(r.textContent).toMatch(/no tape/i));
    await expectDimmed(r);
    expect(screen.getByText("0/1 on tape")).toBeInTheDocument();
  });

  it("findNight finds the tape: the row stays clean and the tap carries the track", async () => {
    mocks.findNight.mockResolvedValue({
      url: "https://archive.org/details/gd1991-09-10.sbd", date: NIGHT, venue: "MSG",
      directTrackUrl: "https://archive.org/download/gd1991-09-10.sbd/althea.mp3", streamUrl: null,
    });
    renderPoster();
    const r = await row();
    await waitFor(() => expect(mocks.findNight).toHaveBeenCalled());
    await settle();

    expect(r.textContent).not.toMatch(/no tape/i);
    fireEvent.click(r);
    expect(mocks.playSingle.mock.calls[0][0].directTrackUrl).toBe(
      "https://archive.org/download/gd1991-09-10.sbd/althea.mp3",
    );
  });
});

/**
 * The precompute job resolves a slot's STORED url only, so its verdict
 * condemns a slot with no night and never one that names its night: the
 * player finds a recording of that night on its own (the Ripple guide that
 * showed "no tape" on rows that play, 2026-10-05). The badge and the count
 * apply that rule through one predicate, so both are asserted on screen.
 */
describe("SetlistPoster: the job's verdict and the night's own answer", () => {
  it("a dated night the job called unresolved stays clean when findNight finds it", async () => {
    mocks.fixture = { dated: true, job: "unresolved" };
    mocks.findNight.mockResolvedValue({ url: "https://archive.org/details/gd1991-09-10.sbd", date: NIGHT, venue: "MSG", directTrackUrl: null, streamUrl: null });
    renderPoster();
    const r = await row();
    await waitFor(() => expect(mocks.findNight).toHaveBeenCalled());
    await settle();
    expect(r.textContent).not.toMatch(/no tape/i);
    await expectFullOpacity(r);
    expect(screen.queryByText(/\d+\/\d+ on tape/)).toBeNull();
  });

  it.each(["unresolved", "error"] as const)("a slot with no night the job called %s is badged and counted", async (job) => {
    mocks.fixture = { dated: false, job };
    renderPoster();
    const r = await row();
    await waitFor(() => expect(r.textContent).toMatch(/no tape/i));
    await expectDimmed(r);
    expect(screen.getByText("0/1 on tape")).toBeInTheDocument();
    expect(mocks.findNight).not.toHaveBeenCalled();
  });

  it("a slot with no night the job called playable is left alone", async () => {
    mocks.fixture = { dated: false, job: "playable" };
    renderPoster();
    const r = await row();
    await settle();
    expect(r.textContent).not.toMatch(/no tape/i);
    expect(screen.queryByText(/\d+\/\d+ on tape/)).toBeNull();
  });
});
