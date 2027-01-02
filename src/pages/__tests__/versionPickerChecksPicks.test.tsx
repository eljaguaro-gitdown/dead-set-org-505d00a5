import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * Charlie's picks are checked before /versions/:slug shows them.
 *
 * Ticket 178: a fan tapped Lost Sailor 1983-10-17 on this page, a night the
 * band never played it. The check existed, but ran only when a guide was
 * saved. These render the page and read the nights on screen, because every
 * step before that can be right while the wrong row still shows.
 */

let slug = "lost-sailor";
let mockUser: { id: string } | null = null;
const toastInfo = vi.fn();
const captureEvent = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useParams: () => ({ slug }),
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  };
});
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, loading: false }) }));
vi.mock("@/contexts/AudioPlayerContext", () => ({
  useAudioPlayer: () => ({
    playSingle: vi.fn(), playSetlist: vi.fn(), unlockAudio: vi.fn(), playingSlot: null,
    reportPlaybackFailure: vi.fn(), startPlanB: vi.fn(), playbackOops: null,
  }),
}));
vi.mock("@/components/PageLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/SiteHeader", () => ({ default: () => <header /> }));
vi.mock("@/components/NoTapeNote", () => ({ default: () => null }));
vi.mock("@/lib/posthog", () => ({ captureEvent: (...a: unknown[]) => captureEvent(...a) }));
vi.mock("@/lib/archiveOrg", () => ({
  findRecordingForDate: async () => null,
  findManyArchiveRecordings: async () => [],
}));
vi.mock("@/lib/tapeIndex", () => ({ findNight: async () => null, prefetchNights: vi.fn() }));
vi.mock("@/lib/instagramShare", () => ({ shareToInstagram: vi.fn() }));
vi.mock("@/lib/versionsShareCard", () => ({ renderVersionsCard: () => null, loadCardFonts: async () => undefined }));
vi.mock("@/lib/songbookContribution", () => ({
  contributeToSongbook: async () => ({ outcome: "taken" }),
  SONGBOOK_ADDED_TITLE: "", SONGBOOK_ADDED_BODY: "",
}));
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), info: (m: string) => toastInfo(m), success: vi.fn(), dismiss: vi.fn() },
}));

const SONGS = [
  { id: "s1", title: "Lost Sailor", times_played: 127, first_played: "1979-08-04", last_played: "1986-03-24" },
  { id: "s2", title: "Althea", times_played: 270, first_played: "1979-08-04", last_played: "1995-07-08" },
];
const ALTHEA = [{
  id: "a1", show_date: "1980-05-16", venue: "Nassau", city: null, era_id: null, votes: null, vote_source: null,
  source_url: null, blurb: "Nassau.", is_benchmark: false, archive_org_url: null,
}];
const PICKS = [
  { showDate: "1979-10-27", venue: "Cape Cod", city: null, eraName: null, archiveUrl: null, whyThisVersion: "Early one." },
  { showDate: "1983-10-17", venue: "Olympic Arena", city: null, eraName: null, archiveUrl: null, whyThisVersion: "Never was." },
  { showDate: "1980-05-08", venue: "Glens Falls", city: null, eraName: null, archiveUrl: null, whyThisVersion: "Spring." },
];
let picks = PICKS;
const inserted: Record<string, unknown[]> = {};

/** `eq` filters by song, so a catalog song and an uncatalogued one differ. */
const table = (name: string) => {
  let rows: unknown[] = name === "songs" ? SONGS : name === "notable_versions" ? ALTHEA : [];
  const api: Record<string, unknown> = {
    select: () => api,
    eq: (col: string, v: unknown) => {
      if (name === "notable_versions" && col === "song_id" && v !== "s2") rows = [];
      return api;
    },
    order: () => api,
    insert: (r: unknown) => { (inserted[name] ??= []).push(r); return api; },
    single: async () => ({ data: { id: "new" }, error: null }),
    maybeSingle: async () => ({ data: null, error: null }),
    then: (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(res),
  };
  return api;
};

/** What check-nights does. Each call's dates are kept. */
let check: (dates: string[]) => Promise<{ data: unknown; error: unknown }>;
const asked: string[][] = [];
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => table(t),
    functions: {
      invoke: (name: string, o: { body: { dates: string[] } }) => {
        if (name === "ai-deadhead") return Promise.resolve({ data: { linerNotes: "Notes on the Sailor.", versions: picks }, error: null });
        asked.push(o.body.dates);
        return check(o.body.dates);
      },
    },
  },
}));
vi.mock("@/lib/songbookDb", () => ({ songbookDb: { from: (t: string) => table(t) } }));

import VersionPicker from "@/pages/VersionPicker";
import { PICK_CHECK_WAIT_MS } from "@/lib/checkNights";

const answer = (verdicts: Record<string, string>) => async (dates: string[]) => ({
  data: { results: dates.map((date) => ({ date, verdict: verdicts[date] ?? "unknown" })) },
  error: null,
});
const row = (d: string) => screen.queryByRole("button", { name: `Play this version — ${d}` });
const CRATES = /Charlie's going through the crates/;

beforeEach(() => {
  slug = "lost-sailor";
  mockUser = null;
  picks = PICKS;
  asked.length = 0;
  for (const k of Object.keys(inserted)) delete inserted[k];
  toastInfo.mockReset();
  captureEvent.mockReset();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Charlie's picks on the song page", () => {
  it("leaves out a night both records rule out, and shows the rest", async () => {
    check = answer({ "1979-10-27": "played", "1983-10-17": "not_played", "1980-05-08": "played" });
    render(<VersionPicker />);
    await waitFor(() => expect(row("Oct 27, 1979")).toBeInTheDocument());
    expect(row("May 8, 1980")).toBeInTheDocument();
    expect(row("Oct 17, 1983")).toBeNull();
    // Not on the lifespan line either: that dot is a play button too.
    expect(screen.queryByRole("button", { name: "Play Oct 17, 1983" })).toBeNull();
    expect(screen.queryByText(CRATES)).toBeNull();
  });

  it("shows no pick until the check has answered", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    check = async (d) => { await gate; return answer({ "1983-10-17": "not_played" })(d); };
    render(<VersionPicker />);
    await waitFor(() => expect(asked).toHaveLength(1));
    // The page view is counted without waiting for the check.
    await waitFor(() => expect(captureEvent).toHaveBeenCalledWith("version_picker_viewed", expect.anything()));
    expect(screen.getByText(CRATES)).toBeInTheDocument();
    expect(row("Oct 27, 1979")).toBeNull();
    expect(row("Oct 17, 1983")).toBeNull();
    await act(async () => release());
    await waitFor(() => expect(row("Oct 27, 1979")).toBeInTheDocument());
    expect(row("Oct 17, 1983")).toBeNull();
  });

  it.each([
    ["a record that didn't answer", answer({})],
    ["an error from the check", async () => ({ data: null, error: new Error("503") })],
    ["a check that can't be reached", async () => { throw new Error("network"); }],
  ])("keeps every night on %s", async (_n, c) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    check = c as typeof check;
    render(<VersionPicker />);
    await waitFor(() => expect(row("Oct 17, 1983")).toBeInTheDocument());
    expect(row("Oct 27, 1979")).toBeInTheDocument();
    expect(row("May 8, 1980")).toBeInTheDocument();
    expect(screen.queryByText(CRATES)).toBeNull();
  });

  it("stops waiting on a check that never answers, and keeps every night", async () => {
    vi.useFakeTimers();
    check = () => new Promise(() => {});
    render(<VersionPicker />);
    await act(async () => { await vi.advanceTimersByTimeAsync(PICK_CHECK_WAIT_MS - 100); });
    expect(asked).toHaveLength(1);
    expect(row("Oct 17, 1983")).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(row("Oct 17, 1983")).toBeInTheDocument();
    expect(screen.queryByText(CRATES)).toBeNull();
  });

  it("says it has nothing when no pick holds up, and drops the notes about them", async () => {
    check = answer({ "1979-10-27": "not_played", "1983-10-17": "not_played", "1980-05-08": "not_played" });
    render(<VersionPicker />);
    expect(await screen.findByText("Nothing on this one yet")).toBeInTheDocument();
    expect(screen.queryByText(/Notes on the Sailor/)).toBeNull();
  });

  it("doesn't carry one song's check over to the next song", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    check = async (d) => { await gate; return answer({})(d); };
    const { rerender } = render(<VersionPicker />);
    await waitFor(() => expect(asked).toHaveLength(1));
    slug = "althea";
    rerender(<VersionPicker />);
    await waitFor(() => expect(row("May 16, 1980")).toBeInTheDocument());
    await act(async () => release());
    expect(row("May 16, 1980")).toBeInTheDocument();
    expect(row("Oct 27, 1979")).toBeNull();
    expect(screen.queryByText(/Notes on the Sailor/)).toBeNull();
  });

  it("takes the last song's notes down when the page moves to another song", async () => {
    check = answer({});
    const { rerender } = render(<VersionPicker />);
    expect(await screen.findByText(/Notes on the Sailor/)).toBeInTheDocument();
    slug = "althea";
    rerender(<VersionPicker />);
    await waitFor(() => expect(row("May 16, 1980")).toBeInTheDocument());
    expect(screen.queryByText(/Notes on the Sailor/)).toBeNull();
  });
});

describe("keeping them as a guide", () => {
  beforeEach(() => { mockUser = { id: "u1" }; });
  const keep = async () => {
    await waitFor(() => expect(row("Oct 27, 1979")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /keep as a listening guide/i }));
    await waitFor(() => expect(inserted.setlist_slots).toHaveLength(1));
    return JSON.stringify(inserted.setlist_slots);
  };

  it("doesn't ask again about nights already answered", async () => {
    check = answer({ "1979-10-27": "played", "1983-10-17": "not_played", "1980-05-08": "played" });
    render(<VersionPicker />);
    const saved = await keep();
    expect(asked).toHaveLength(1);
    expect(saved).toContain("1979-10-27");
    expect(saved).not.toContain("1983-10-17");
  });

  it("asks again about a night that got no answer, and leaves it out if it fails then", async () => {
    check = answer({ "1979-10-27": "played", "1980-05-08": "played" });
    render(<VersionPicker />);
    await waitFor(() => expect(row("Oct 17, 1983")).toBeInTheDocument());
    check = answer({ "1983-10-17": "not_played" });
    const saved = await keep();
    expect(asked[1]).toEqual(["1983-10-17"]);
    expect(saved).not.toContain("1983-10-17");
    expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining("Left out 1983-10-17"));
  });

  it("doesn't save a ruled-out pick back in as the song's first night", async () => {
    // The catalog's own first_played, picked by Charlie and ruled out.
    picks = [...PICKS, { ...PICKS[0], showDate: "1979-08-04" }];
    check = answer({ "1979-08-04": "not_played", "1979-10-27": "played", "1983-10-17": "played", "1980-05-08": "played" });
    render(<VersionPicker />);
    const saved = await keep();
    expect(saved).toContain("1979-10-27");
    expect(saved).not.toContain("1979-08-04");
  });
});
