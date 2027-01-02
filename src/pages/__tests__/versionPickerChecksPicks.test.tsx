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
const NO_PARAMS = new URLSearchParams();
let params = NO_PARAMS;
const toastInfo = vi.fn();
const toastError = vi.fn();
const findNight = vi.fn(async (..._a: unknown[]) => null);
const captureEvent = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useParams: () => ({ slug }),
    useNavigate: () => vi.fn(),
    useSearchParams: () => [params, () => { params = NO_PARAMS; }],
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
vi.mock("@/lib/tapeIndex", () => ({ findNight: (...a: unknown[]) => findNight(...a), prefetchNights: vi.fn() }));
vi.mock("@/lib/instagramShare", () => ({ shareToInstagram: vi.fn() }));
vi.mock("@/lib/versionsShareCard", () => ({ renderVersionsCard: () => null, loadCardFonts: async () => undefined }));
vi.mock("@/lib/songbookContribution", () => ({
  contributeToSongbook: async () => ({ outcome: "taken" }),
  SONGBOOK_ADDED_TITLE: "", SONGBOOK_ADDED_BODY: "",
}));
vi.mock("sonner", () => ({
  toast: { error: (m: string) => toastError(m), info: (m: string) => toastInfo(m), success: vi.fn(), dismiss: vi.fn() },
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
/** Holds back the catalog query when a test sets it. */
let holdCatalog: Promise<void> | null = null;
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
    then: (res: (v: unknown) => unknown) =>
      (name === "notable_versions" && holdCatalog ? holdCatalog : Promise.resolve()).then(() => ({ data: rows, error: null })).then(res),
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
  toastError.mockReset();
  holdCatalog = null;
  captureEvent.mockReset();
  findNight.mockReset();
  findNight.mockImplementation(async () => null);
  params = NO_PARAMS;
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

/** A check the test answers night by night. */
const byHand = () => {
  const waiting = new Map<string, (v: unknown) => void>();
  check = (dates) => new Promise((res) => { for (const d of dates) waiting.set(d, res as (v: unknown) => void); });
  return {
    waiting,
    say: (date: string, verdict: string) => act(async () => {
      waiting.get(date)!({ data: { results: [{ date, verdict }] }, error: null });
    }),
  };
};
/** The nights listed, top to bottom, milestone rows included. */
const rows = () => screen.queryAllByRole("article")
  // The page sheet is an article too; the rows are the ones with none inside.
  .filter((a) => !a.querySelector("article")).map((a) => a.textContent ?? "")
  .flatMap((t) => t.match(/(Jan|Feb|Mar|Apr|May|June|July|Aug|Sept|Oct|Nov|Dec) \d+, \d{4}/)?.[0] ?? []);

describe("Charlie's picks on the song page", () => {
  it("leaves out a night both records rule out, and shows the rest", async () => {
    check = answer({ "1979-10-27": "played", "1983-10-17": "not_played", "1980-05-08": "played" });
    render(<VersionPicker />);
    await waitFor(() => expect(row("Oct 27, 1979")).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText(CRATES)).toBeNull());
    expect(row("May 8, 1980")).toBeInTheDocument();
    expect(row("Oct 17, 1983")).toBeNull();
    // Not on the lifespan line either: that dot is a play button too.
    expect(screen.queryByRole("button", { name: "Play Oct 17, 1983" })).toBeNull();
  });

  it("shows each night as its own check clears, added at the end", async () => {
    const c = byHand();
    render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    // The page view is counted without waiting for any check.
    await waitFor(() => expect(captureEvent).toHaveBeenCalledWith("version_picker_viewed", expect.anything()));
    expect(screen.getByText(CRATES)).toBeInTheDocument();
    expect(row("Oct 27, 1979")).toBeNull();

    // The last of his picks clears first, and is on screen alone.
    await c.say("1980-05-08", "played");
    expect(row("May 8, 1980")).toBeInTheDocument();
    expect(row("Oct 27, 1979")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(CRATES);
    // The lifespan line sits above the list, so it is there from the first
    // night rather than opening on the second and pushing the rows down.
    expect(screen.getByRole("button", { name: "Play May 8, 1980" })).toBeInTheDocument();
    const before = rows();

    await c.say("1983-10-17", "not_played");
    expect(rows()).toEqual(before);
    expect(screen.getByText(CRATES)).toBeInTheDocument();

    await c.say("1979-10-27", "played");
    await waitFor(() => expect(screen.queryByText(CRATES)).toBeNull());
    // What was there is where it was; the new night, then the last-played
    // row, come after it.
    expect(rows().slice(0, before.length)).toEqual(before);
    expect(rows().slice(before.length)).toEqual(["Oct 27, 1979", "Mar 24, 1986"]);
  });

  it("holds the last-played row until the nights are in, so it isn't pushed down", async () => {
    const c = byHand();
    render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    await c.say("1979-10-27", "played");
    expect(rows()).toEqual(["Aug 4, 1979", "Oct 27, 1979"]);
  });

  it.each(["played", "not_played"])("never shows a milestone row for a night Charlie picked (%s)", async (verdict) => {
    picks = [...PICKS, { ...PICKS[0], showDate: "1979-08-04", venue: "Oakland" }];
    const c = byHand();
    render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    await c.say("1979-10-27", "played");
    expect(rows()).toEqual(["Oct 27, 1979"]);
    // The big button's venue line is open already, empty: the venue arrives
    // with the row, and must not open a line above the list when it does.
    const venueLine = () => screen.getByRole("button", { name: "Play Lost Sailor, Aug 4, 1979" }).nextElementSibling!.children[2];
    expect(venueLine()).toBeDefined();
    await c.say("1979-08-04", verdict);
    expect(venueLine()).toBeDefined();
    expect(rows()).toEqual(verdict === "played" ? ["Oct 27, 1979", "Aug 4, 1979"] : ["Oct 27, 1979"]);
  });

  it("doesn't look the milestones up again for every night that arrives", async () => {
    const c = byHand();
    render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    const lookups = findNight.mock.calls.length;
    await c.say("1979-10-27", "played");
    await c.say("1980-05-08", "played");
    expect(findNight).toHaveBeenCalledTimes(lookups);
  });

  it("shows a date that came with stray punctuation as a date", async () => {
    picks = [{ ...PICKS[0], showDate: "1981-10-04," }];
    check = answer({ "1981-10-04": "played" });
    render(<VersionPicker />);
    await waitFor(() => expect(row("Oct 4, 1981")).toBeInTheDocument());
    expect(asked).toEqual([["1981-10-04"]]);
  });

  it("asks once per night, three at a time", async () => {
    picks = ["1979-10-27", "1979-10-27", "1983-10-17", "1980-05-08", "1981-05-02", "1982-08-07"]
      .map((showDate) => ({ ...PICKS[0], showDate }));
    const c = byHand();
    render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    await c.say("1983-10-17", "played");
    expect(asked).toHaveLength(4);
    await c.say("1980-05-08", "played");
    expect(asked).toEqual([["1979-10-27"], ["1983-10-17"], ["1980-05-08"], ["1981-05-02"], ["1982-08-07"]]);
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
    await waitFor(() => expect(screen.queryByText(CRATES)).toBeNull());
    expect(row("Oct 27, 1979")).toBeInTheDocument();
    expect(row("May 8, 1980")).toBeInTheDocument();
  });

  it("stops waiting at the limit, shows what is left, and a late answer takes nothing away", async () => {
    vi.useFakeTimers();
    const c = byHand();
    picks = [...PICKS, { ...PICKS[0], showDate: "1981-05-02" }];
    render(<VersionPicker />);
    await act(async () => { await vi.advanceTimersByTimeAsync(PICK_CHECK_WAIT_MS - 100); });
    expect(row("Oct 17, 1983")).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    for (const d of ["Oct 27, 1979", "Oct 17, 1983", "May 8, 1980", "May 2, 1981"]) expect(row(d)).toBeInTheDocument();
    expect(screen.queryByText(CRATES)).toBeNull();
    await c.say("1983-10-17", "not_played");
    expect(row("Oct 17, 1983")).toBeInTheDocument();
    // Time was up before the fourth night's turn, so it is never asked about.
    expect(asked).toHaveLength(3);
  });

  it("says it has nothing only once every check is in, without the notes about them", async () => {
    const c = byHand();
    render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    await c.say("1979-10-27", "not_played");
    await c.say("1983-10-17", "not_played");
    expect(screen.queryByText("Nothing on this one yet")).toBeNull();
    expect(screen.queryByText(/Notes on the Sailor/)).toBeNull();
    expect(screen.getByText(CRATES)).toBeInTheDocument();
    await c.say("1980-05-08", "not_played");
    expect(await screen.findByText("Nothing on this one yet")).toBeInTheDocument();
    expect(screen.queryByText(/Notes on the Sailor/)).toBeNull();
  });

  it("drops late answers for the last song when the page moves to another", async () => {
    // Five nights: one answered, three out, one still waiting its turn.
    picks = [...PICKS, { ...PICKS[0], showDate: "1981-05-02" }, { ...PICKS[0], showDate: "1982-08-07" }];
    const c = byHand();
    const { rerender } = render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    await c.say("1980-05-08", "played");
    expect(screen.getByText(/Notes on the Sailor/)).toBeInTheDocument();
    slug = "althea";
    rerender(<VersionPicker />);
    await waitFor(() => expect(row("May 16, 1980")).toBeInTheDocument());
    const asks = asked.length;
    await c.say("1979-10-27", "played");
    expect(row("May 16, 1980")).toBeInTheDocument();
    expect(row("Oct 27, 1979")).toBeNull();
    expect(screen.queryByText(/Notes on the Sailor/)).toBeNull();
    expect(screen.queryByText(CRATES)).toBeNull();
    expect(asked).toHaveLength(asks);
  });
});

describe("keeping them as a guide", () => {
  beforeEach(() => { mockUser = { id: "u1" }; });
  const tapKeep = () => fireEvent.click(screen.getByRole("button", { name: /keep as a listening guide/i }));
  const saved = async () => {
    await waitFor(() => expect(inserted.setlist_slots).toHaveLength(1));
    return JSON.stringify(inserted.setlist_slots);
  };
  const settled = async () => {
    await waitFor(() => expect(row("Oct 27, 1979")).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText(CRATES)).toBeNull());
  };

  it("doesn't ask again about nights already answered", async () => {
    check = answer({ "1979-10-27": "played", "1983-10-17": "not_played", "1980-05-08": "played" });
    render(<VersionPicker />);
    await settled();
    tapKeep();
    const guide = await saved();
    expect(asked).toHaveLength(3);
    expect(guide).toContain("1979-10-27");
    expect(guide).not.toContain("1983-10-17");
  });

  it("tapped early, waits for the whole list and then saves it once", async () => {
    const c = byHand();
    render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    await c.say("1980-05-08", "played");
    tapKeep();
    expect(screen.getByRole("button", { name: /keep as a listening guide/i })).toBeDisabled();
    expect(inserted.setlists).toBeUndefined();
    await c.say("1983-10-17", "not_played");
    await c.say("1979-10-27", "played");
    const guide = await saved();
    expect(guide).toContain("1979-10-27");
    expect(guide).toContain("1980-05-08");
    expect(inserted.setlists).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole("button", { name: /keep as a listening guide/i })).toBeEnabled());
  });

  const notes = () => (inserted.setlist_slots[0] as Array<{ notes: string }>).map((n) => n.notes);

  it("tapped early, saves a debut Charlie picked once, as the first time played", async () => {
    picks = [...PICKS, { ...PICKS[0], showDate: "1979-08-04" }];
    const c = byHand();
    render(<VersionPicker />);
    await waitFor(() => expect(c.waiting.size).toBe(3));
    await c.say("1980-05-08", "played");
    tapKeep();
    await c.say("1983-10-17", "not_played");
    await c.say("1979-10-27", "played");
    await c.say("1979-08-04", "played");
    await saved();
    const debut = notes().filter((n) => n.includes("1979-08-04"));
    expect(debut).toHaveLength(1);
    expect(debut[0]).toMatch(/first time played/i);
    // Two other picks, the debut, and the last night.
    expect(notes()).toHaveLength(4);
  });

  it("waits for the first and last nights when their lookup is still out", async () => {
    const release: Array<() => void> = [];
    findNight.mockImplementation(() => new Promise((res) => { release.push(() => res(null)); }));
    check = answer({ "1979-10-27": "played", "1983-10-17": "not_played", "1980-05-08": "played" });
    render(<VersionPicker />);
    await settled();
    tapKeep();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(inserted.setlists).toBeUndefined();
    await act(async () => release.forEach((r) => r()));
    await saved();
    expect(notes().some((n) => n.includes("1979-08-04"))).toBe(true);
    expect(notes().some((n) => n.includes("1986-03-24"))).toBe(true);
    expect(notes()).toHaveLength(4);
  });

  it("coming back from sign-in to save, saves the finished list", async () => {
    params = new URLSearchParams("then=save");
    picks = [...PICKS, { ...PICKS[0], showDate: "1979-08-04" }];
    check = answer({ "1979-08-04": "played", "1979-10-27": "played", "1983-10-17": "not_played", "1980-05-08": "played" });
    render(<VersionPicker />);
    await saved();
    expect(notes().filter((n) => n.includes("1979-08-04"))).toHaveLength(1);
    expect(notes()).toHaveLength(4);
    expect(inserted.setlists).toHaveLength(1);
  });

  it.each([
    ["Charlie comes back with no picks", []],
    ["every pick is ruled out", PICKS],
  ])("saves nothing when %s", async (_n, p) => {
    params = new URLSearchParams("then=save");
    picks = p;
    check = answer(Object.fromEntries(PICKS.map((x) => [x.showDate, "not_played"])));
    render(<VersionPicker />);
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/None of these nights hold up/)));
    expect(inserted.setlists).toBeUndefined();
  });

  it("coming back to save a catalog song, waits for its nights to load", async () => {
    let release!: () => void;
    holdCatalog = new Promise<void>((r) => { release = r; });
    slug = "althea";
    params = new URLSearchParams("then=save");
    render(<VersionPicker />);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(inserted.setlists).toBeUndefined();
    expect(toastError).not.toHaveBeenCalled();
    await act(async () => release());
    await saved();
    expect(notes().some((n) => n.includes("1980-05-16"))).toBe(true);
  });

  it("asks again about a night that got no answer, and leaves it out if it fails then", async () => {
    check = answer({ "1979-10-27": "played", "1980-05-08": "played" });
    render(<VersionPicker />);
    await settled();
    check = answer({ "1983-10-17": "not_played" });
    tapKeep();
    const guide = await saved();
    expect(asked[3]).toEqual(["1983-10-17"]);
    expect(guide).not.toContain("1983-10-17");
    expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining("Left out 1983-10-17"));
  });

  it("doesn't save a ruled-out pick back in as the song's first night", async () => {
    // The catalog's own first_played, picked by Charlie and ruled out.
    picks = [...PICKS, { ...PICKS[0], showDate: "1979-08-04" }];
    check = answer({ "1979-08-04": "not_played", "1979-10-27": "played", "1983-10-17": "played", "1980-05-08": "played" });
    render(<VersionPicker />);
    await settled();
    tapKeep();
    const guide = await saved();
    expect(guide).toContain("1979-10-27");
    expect(guide).not.toContain("1979-08-04");
  });
});
