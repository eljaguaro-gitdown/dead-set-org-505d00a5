import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, act } from "@testing-library/react";

/**
 * The gating rule, stated by Jay and easy to regress silently:
 *
 *   find it, open it, PLAY it  → open to anyone, no account
 *   save it or share it        → sign in
 *
 * Playback being free is the whole pitch — a visitor who has to register
 * before hearing a note never hears one. These tests assert the line stays
 * exactly where it is.
 */

const navigate = vi.fn();
let mockUser: { id: string } | null = null;
let searchParams = new URLSearchParams();
const setSearchParams = vi.fn();
const playSingle = vi.fn();
const playSetlist = vi.fn();
const reportPlaybackFailure = vi.fn();
/** Plan B for an unaskable night: no sure thing by default, so the toast shows. */
const startPlanB = vi.fn(async (..._a: unknown[]) => false);
/** The oops card's state, as the page sees it. */
let mockOops: { key: number } | null = null;

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useParams: () => ({ slug: "shakedown-street" }),
    useNavigate: () => navigate,
    useSearchParams: () => [searchParams, setSearchParams],
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  };
});

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, loading: false }) }));

vi.mock("@/contexts/AudioPlayerContext", () => ({
  useAudioPlayer: () => ({
    playSingle,
    playSetlist,
    unlockAudio: vi.fn(),
    playingSlot: null,
    reportPlaybackFailure,
    startPlanB,
    playbackOops: mockOops,
  }),
}));

vi.mock("@/components/PageLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/SiteHeader", () => ({ default: () => <header /> }));
vi.mock("@/lib/posthog", () => ({ captureEvent: vi.fn() }));
const findManyArchiveRecordings = vi.fn((..._a: unknown[]) => Promise.resolve([]));
/** Reconfigurable per test: a night can resolve, miss, or be unaskable. */
const findRecordingForDate = vi.fn(async (..._a: unknown[]) => null as unknown);
vi.mock("@/lib/archiveOrg", () => ({
  findRecordingForDate: (...a: unknown[]) => findRecordingForDate(...a),
  findManyArchiveRecordings: (...a: unknown[]) => findManyArchiveRecordings(...a),
}));

const shareToInstagram = vi.fn(async (..._a: unknown[]) => undefined);
vi.mock("@/lib/instagramShare", () => ({
  shareToInstagram: (...a: unknown[]) => shareToInstagram(...a),
}));
vi.mock("@/lib/versionsShareCard", () => ({
  renderVersionsCard: () => null,
  loadCardFonts: async () => undefined,
}));

const toastError = vi.fn();
const toastInfo = vi.fn();
const toastInfoOptions = vi.fn();
const toastDismiss = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    error: (m: string) => toastError(m),
    // toastInfo gets the message alone, on purpose: several assertions below
    // are `not.toHaveBeenCalledWith(stringMatching(...))`, and a second
    // argument would make every one of them pass vacuously.
    info: (m: string, o?: unknown) => {
      toastInfoOptions(m, o);
      return toastInfo(m);
    },
    success: vi.fn(),
    dismiss: (id?: unknown) => toastDismiss(id),
  },
}));

const SONGS = [
  { id: "song-1", title: "Shakedown Street", times_played: 165, first_played: "1978-08-31", last_played: "1995-07-06" },
];
const ERAS = [{ id: "era-1", name: "Touch of Grey" }];
const VERSIONS = [
  {
    id: "v1", show_date: "1985-06-30", venue: "Merriweather Post Pavilion", city: "Columbia, MD",
    era_id: "era-1", votes: 181, vote_source: "headyversion",
    source_url: "https://headyversion.com/song/shakedown-street/",
    blurb: "Fifteen minutes opening Set II.", is_benchmark: true,
    archive_org_url: "https://archive.org/details/gd85-06-30",
  },
  {
    id: "v2", show_date: "1989-04-02", venue: "Civic Arena", city: "Pittsburgh, PA",
    era_id: "era-1", votes: 37, vote_source: "headyversion",
    source_url: "https://headyversion.com/song/shakedown-street/",
    blurb: "The most overlooked stretch.", is_benchmark: false,
    archive_org_url: null,
  },
];

const table = (rows: unknown[]) => {
  const api: Record<string, unknown> = {
    select: () => api,
    eq: () => api,
    order: () => Promise.resolve({ data: rows, error: null }),
    insert: () => api,
    single: () => Promise.resolve({ data: { id: "new-setlist" }, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (res: (v: { data: unknown[]; error: null }) => unknown) => Promise.resolve({ data: rows, error: null }).then(res),
  };
  return api;
};

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => table(t === "songs" ? SONGS : t === "eras" ? ERAS : VERSIONS),
  },
}));
vi.mock("@/lib/songbookDb", () => ({
  songbookDb: { from: () => table(VERSIONS) },
}));

import VersionPicker from "@/pages/VersionPicker";

beforeEach(() => {
  navigate.mockReset();
  playSingle.mockReset();
  playSetlist.mockReset();
  reportPlaybackFailure.mockReset();
  startPlanB.mockReset();
  startPlanB.mockResolvedValue(false);
  mockUser = null;
  searchParams = new URLSearchParams();
  findManyArchiveRecordings.mockClear();
  findRecordingForDate.mockReset();
  findRecordingForDate.mockResolvedValue(null);
  toastError.mockReset();
  toastInfo.mockReset();
  toastInfoOptions.mockReset();
  toastDismiss.mockReset();
  mockOops = null;
  setSearchParams.mockReset();
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

const openPage = async () => {
  render(<VersionPicker />);
  await screen.findByText("Shakedown Street");
};

describe("VersionPicker — signed out", () => {
  it("shows the versions without asking anyone to sign in", async () => {
    await openPage();
    // The leader shows twice now — once in the play-first hero, once in the
    // list — so assert on the count rather than a single match.
    expect((await screen.findAllByText(/June 30, 1985/)).length).toBeGreaterThan(0);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("PLAYS without an account — the pitch depends on this", async () => {
    await openPage();
    const play = (await screen.findAllByRole("button", { name: /play this version/i }))[0];
    fireEvent.click(play);
    await waitFor(() => expect(playSingle).toHaveBeenCalledTimes(1));
    // Playing must never bounce a visitor to the auth page.
    expect(navigate).not.toHaveBeenCalled();
  });

  /**
   * The gate is an invitation now, not a trapdoor. The old path fired a toast
   * and navigated to /auth on the next line, so the tape someone had just
   * discovered vanished mid-excitement and a login form took its place. The
   * page has to stay on screen while they decide.
   */
  it("invites rather than redirecting when keeping a guide", async () => {
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /keep as a listening guide/i }));
    expect(await screen.findByText(/Keep it on your shelf/i)).toBeInTheDocument();
    // The page is still there behind it.
    expect(screen.getByText("Shakedown Street")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("invites rather than redirecting when sharing", async () => {
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /share/i }));
    expect(await screen.findByText(/Pass it on/i)).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("offers one Share, and it is not in the bottom bar", async () => {
    await openPage();
    // Two identical share buttons is how the wrong one got hit: the labelled
    // copy sat in the fixed bottom bar, under a scrolling thumb.
    expect(await screen.findAllByRole("button", { name: /share/i })).toHaveLength(1);
  });

  it("carries the interrupted action through sign-in", async () => {
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /share/i }));
    fireEvent.click(await screen.findByRole("button", { name: /sign in and send it/i }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const href = decodeURIComponent(navigate.mock.calls[0][0] as string);
    expect(href).toContain("/versions/shakedown-street");
    expect(href).toContain("then=share");
  });

  it("lets them take the plain link without an account", async () => {
    // /versions/:slug is a public url — it reads fine signed out and is two
    // taps out of the address bar. Walling it buys nothing and costs goodwill.
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText }, share: undefined });
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /share/i }));
    fireEvent.click(await screen.findByRole("button", { name: /just copy the link/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(navigate).not.toHaveBeenCalled();
  });

  it("gives saving no second door — a guide needs an account to exist", async () => {
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /keep as a listening guide/i }));
    await screen.findByText(/Keep it on your shelf/i);
    expect(screen.queryByRole("button", { name: /just copy the link/i })).not.toBeInTheDocument();
  });
});

describe("VersionPicker — signed in", () => {
  it("shares straight through, with no sheet in the way", async () => {
    mockUser = { id: "user-1" };
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText }, share: undefined });
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /share/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(screen.queryByText(/Pass it on/i)).not.toBeInTheDocument();
  });
});

/**
 * Reported from the iOS app on 2026-12-20: Share on every /versions/:slug page
 * said "Couldn't open the share sheet". The link was built from
 * window.location.origin, which inside the app is capacitor://localhost, and
 * WebKit's navigator.share rejects any url that is not http(s) with a
 * TypeError. Every test above stubs `share: undefined`, so the sheet's own
 * path, and the url it is handed, had never been exercised.
 *
 * The mock below refuses a non-http(s) url the way WebKit does, and the
 * assertions pin the exact url, so they fail on this page's own origin too
 * (jsdom's is http://localhost:3000): the link must be the public site's
 * whatever origin the page happens to be served from.
 */
describe("VersionPicker — the link it shares is the public site's", () => {
  const PUBLIC = "https://dead-set.org/versions/shakedown-street";

  const webkitShare = () =>
    vi.fn(async (data: { url?: string }) => {
      if (data.url && !/^https?:\/\//.test(data.url)) {
        throw new TypeError("Type error");
      }
    });

  it("hands the share sheet https://dead-set.org, never the page's own origin", async () => {
    mockUser = { id: "user-1" };
    const share = webkitShare();
    Object.assign(navigator, { share, clipboard: undefined });
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /share/i }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0].url).toBe(PUBLIC);
    // And the sheet opened: no apology on the page.
    await act(async () => {});
    expect(toastError).not.toHaveBeenCalled();
  });

  it("copies the public link where there is no share sheet", async () => {
    mockUser = { id: "user-1" };
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText }, share: undefined });
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /share/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied.trimEnd().endsWith(PUBLIC)).toBe(true);
    expect(copied.split("://").length - 1).toBe(1);
  });

  it("puts the public link in the Instagram caption", async () => {
    shareToInstagram.mockClear();
    await openPage();
    fireEvent.click(await screen.findByRole("button", { name: /share/i }));
    fireEvent.click(await screen.findByRole("button", { name: /share to instagram/i }));
    await waitFor(() => expect(shareToInstagram).toHaveBeenCalledTimes(1));
    expect((shareToInstagram.mock.calls[0][0] as { pageUrl: string }).pageUrl).toBe(PUBLIC);
  });
});

describe("VersionPicker — the method is explained, not asserted", () => {
  it("states the rule and shows the sleeper count off real vote counts", async () => {
    await openPage();
    // 181 leader → cutoff 54.3 → the 37-vote version is the sleeper.
    expect(await screen.findByText(/polling under 30% of the leader/i)).toBeInTheDocument();
    expect(screen.getByText(/1 you probably haven't heard/i)).toBeInTheDocument();
  });

  it("keeps the arithmetic behind a disclosure rather than on screen", async () => {
    await openPage();
    expect(screen.queryByText(/Era benchmark/)).toBeInTheDocument(); // chip on the card
    expect(screen.queryByText(/fewer than 55 votes against 181/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /the arithmetic/i }));
    expect(await screen.findByText(/fewer than 55 votes against 181/)).toBeInTheDocument();
  });
});

/**
 * The gem signal on this page. sleeperMath covers 2 songs; this covers the
 * other 232, so it has to actually reach the screen — and it has to stay off
 * the screen for the two that have a real poll, where a second lookup would
 * buy nothing.
 */
describe("VersionPicker — quiet gems where no poll exists", () => {
  it("does not go looking when the song already has votes", async () => {
    await openPage();
    // SONGS/VERSIONS fixtures carry votes, so the archive lookup is pointless.
    await waitFor(() => expect(screen.getByText("Shakedown Street")).toBeInTheDocument());
    expect(findManyArchiveRecordings).not.toHaveBeenCalled();
  });
});

/**
 * findRecordingForDate throws when the Archive could not be ASKED, which is a
 * different thing from a night with no tape. That throw used to be reachable
 * only from the search leg; once the metadata leg began counting unreadable
 * candidates, any one of ten requests could raise it — and this page awaited
 * it in three places with no guard.
 *
 * The worst was playVersion: `setResolving(null)` sat AFTER the await, so a
 * rejection skipped it and left the button disabled under "Looking for the
 * tape…" forever, with no toast and an unhandled rejection. A reader tapped
 * play and the page simply stopped.
 */
describe("VersionPicker — when the Archive cannot be asked", () => {
  const unaskable = () => findRecordingForDate.mockRejectedValue(new Error("archive.org unreadable"));

  /** v2 carries no archive_org_url, so playing it must resolve by night. */
  const playUnstoredVersion = async () => {
    await openPage();
    const buttons = await screen.findAllByRole("button", { name: /play this version/i });
    const target = buttons[buttons.length - 1];
    fireEvent.click(target);
    return target;
  };

  it("clears the busy state instead of freezing the button", async () => {
    unaskable();
    const button = await playUnstoredVersion();
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(button).not.toBeDisabled();
    expect(screen.queryByText(/Looking for the tape/i)).not.toBeInTheDocument();
  });

  it("says it could not reach the Archive, NOT that no tape circulates", async () => {
    unaskable();
    await playUnstoredVersion();
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/couldn't reach the archive/i)));
    // The two are different claims and must never be collapsed.
    expect(toastInfo).not.toHaveBeenCalledWith(expect.stringMatching(/no tape/i));
  });

  it("asks Plan B first — for THIS song on THIS night — and says nothing more when it plays", async () => {
    unaskable();
    startPlanB.mockResolvedValueOnce(true);
    await playUnstoredVersion();
    await waitFor(() => expect(startPlanB).toHaveBeenCalled());
    // The ROW's night (v2, 1989-04-02), not the song's debut (1978-08-31).
    expect(startPlanB.mock.calls[0][0]).toEqual({ songId: "song-1", songTitle: "Shakedown Street", showDate: "1989-04-02" });
    await new Promise((r) => setTimeout(r, 20));
    expect(toastError).not.toHaveBeenCalled();
  });

  it("does not try to play anything", async () => {
    unaskable();
    await playUnstoredVersion();
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(playSingle).not.toHaveBeenCalled();
  });

  it("still answers 'no tape' when the night genuinely has none", async () => {
    // Said by the oops card now (apology, report, a tape we know plays), not a
    // toast. The claim is unchanged: a miss is an answer about the music, and
    // it must never be reported as "couldn't reach the Archive".
    findRecordingForDate.mockResolvedValue(null);
    await playUnstoredVersion();
    await waitFor(() =>
      expect(reportPlaybackFailure).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "no_tape", songTitle: expect.any(String), showDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}/) }),
        { from: window.location.pathname },
      ),
    );
    expect(toastError).not.toHaveBeenCalled();
    expect(playSingle).not.toHaveBeenCalled();
  });

  it("names the page the tap was made on, not the one the answer lands on", async () => {
    // The card for this answer is only shown if the fan is still on that
    // page (AudioPlayerContext.raisePlaybackOops). Read at report time, the
    // path would always be the current one and the check could never fire.
    let answer: (v: null) => void = () => undefined;
    findRecordingForDate.mockImplementation(() => new Promise((r) => { answer = r; }));
    window.history.pushState({}, "", "/versions/shakedown-street");
    try {
      await playUnstoredVersion();
      await waitFor(() => expect(findRecordingForDate).toHaveBeenCalled());
      window.history.pushState({}, "", "/songbook");
      await act(async () => answer(null));
      await waitFor(() => expect(reportPlaybackFailure).toHaveBeenCalled());
      expect(reportPlaybackFailure.mock.calls[0][1]).toEqual({ from: "/versions/shakedown-street" });
    } finally {
      window.history.pushState({}, "", "/");
    }
  });

  it("does not file a report when the Archive could not be asked", async () => {
    unaskable();
    await playUnstoredVersion();
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(reportPlaybackFailure).not.toHaveBeenCalled();
  });

  /**
   * The hero is the one-tap path the whole front door points at, and it awaits
   * the same resolver. Its `finally` always cleared the spinner, so the button
   * recovered — but the rejection left with nothing said, so the reader tapped
   * the biggest control on the page and got silence.
   */
  it("the hero tap says something when the Archive cannot be asked", async () => {
    unaskable();
    await openPage();
    const hero = await screen.findByRole("button", { name: /^Play Shakedown Street, /i });
    fireEvent.click(hero);
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/couldn't reach the archive/i)));
    expect(hero).not.toBeDisabled();
    expect(screen.queryByText(/Finding the tape/i)).not.toBeInTheDocument();
    // The playVersion test asserted this and the hero test did not, so a hero
    // catch that ALSO claimed "no tape" survived mutation.
    expect(toastInfo).not.toHaveBeenCalledWith(expect.stringMatching(/no tape/i));
  });

  it("renders the page even when a milestone night cannot be asked", async () => {
    unaskable();
    await openPage();
    // One rejected night used to reject the whole Promise.all, so setMilestones
    // never ran and the page silently lost its first/last-played row.
    expect(await screen.findByText("Shakedown Street")).toBeInTheDocument();
    expect((await screen.findAllByText(/June 30, 1985/)).length).toBeGreaterThan(0);
  });

  /**
   * The one that matters, and the one the first two rounds missed. Collecting
   * `unchecked` and passing it to buildMilestones is worth nothing while the
   * card branches on `!m.tapeFound`: the data knew the lookup had failed and
   * the screen still printed "No tape of this night circulates — the date is
   * on record, the music isn't."
   *
   * That is a claim about the tapers, asserted in their own voice, on the
   * evidence of a 503. Assert the SENTENCE, not the field.
   */
  it("never claims no tape circulates when the lookup merely failed", async () => {
    unaskable();
    await openPage();
    await waitFor(() => expect(findRecordingForDate).toHaveBeenCalled());
    expect(screen.queryByText(/No tape of this night circulates/i)).not.toBeInTheDocument();
  });

  it("still says it when the night genuinely has no tape", async () => {
    findRecordingForDate.mockResolvedValue(null);
    await openPage();
    await waitFor(() => expect(findRecordingForDate).toHaveBeenCalled());
    // Both milestones render the line, so this is findAll — a findByText here
    // throws on the second match and reads like the code failed.
    expect((await screen.findAllByText(/No tape of this night circulates/i)).length).toBe(2);
  });
});

/**
 * The hero leads with the debut. With no tape of it, the tap falls through to
 * the top pick and a toast says "starting with the next best thing". The
 * 2026-10-26 gate found that toast fired BEFORE the fallback was looked up: it
 * was false whenever the fallback had no tape either, and either way it sat
 * over the oops card's suggestion for its whole four seconds.
 */
describe("VersionPicker — the hero's fallback to the next best thing", () => {
  const NEXT_BEST = /next best thing/;
  const STORED_TOP = VERSIONS[0].archive_org_url;
  afterEach(() => {
    VERSIONS[0].archive_org_url = STORED_TOP;
  });
  const tapHero = async () =>
    fireEvent.click(await screen.findByRole("button", { name: /^Play Shakedown Street, /i }));

  it("falling back to the top pick, that pick's report still names the page the tap was made on", async () => {
    // P18 in the 2026-10-26 gate's mutation run (run 6). The fallback is a
    // second lookup that starts only after the debut's has answered, so if it
    // read the page for itself it would read wherever the fan had gone by then.
    VERSIONS[0].archive_org_url = null;
    const answers: Array<(v: null) => void> = [];
    findRecordingForDate.mockImplementation(() => new Promise((r) => { answers.push(r); }));
    const answerAll = () => act(async () => { answers.splice(0).forEach((a) => a(null)); });
    window.history.pushState({}, "", "/versions/shakedown-street");
    try {
      await openPage();
      const before = findRecordingForDate.mock.calls.length;
      await tapHero();
      await waitFor(() => expect(findRecordingForDate.mock.calls.length).toBeGreaterThan(before));
      window.history.pushState({}, "", "/songbook");
      const debutAsked = findRecordingForDate.mock.calls.length;
      await answerAll(); // no tape of the debut: on to the top pick
      await waitFor(() => expect(findRecordingForDate.mock.calls.length).toBeGreaterThan(debutAsked));
      expect(findRecordingForDate.mock.calls[findRecordingForDate.mock.calls.length - 1][1]).toBe(VERSIONS[0].show_date);
      await answerAll(); // none of the top pick either
      await waitFor(() => expect(reportPlaybackFailure).toHaveBeenCalled());
      expect(reportPlaybackFailure.mock.calls[0]).toEqual([
        expect.objectContaining({ kind: "no_tape", showDate: VERSIONS[0].show_date }),
        { from: "/versions/shakedown-street" },
      ]);
    } finally {
      window.history.pushState({}, "", "/");
    }
  });

  it("with nothing to fall back on, its own report names the page the tap was made on", async () => {
    // The hero files the debut's "no tape" itself only when there is no top
    // pick to try next; otherwise playVersion files it. Neither may read the
    // page at report time, or a fan who has left gets the card anyway.
    const saved = VERSIONS.splice(0, VERSIONS.length);
    const answers: Array<(v: null) => void> = [];
    findRecordingForDate.mockImplementation(() => new Promise((r) => { answers.push(r); }));
    window.history.pushState({}, "", "/versions/shakedown-street");
    try {
      await openPage();
      const before = findRecordingForDate.mock.calls.length;
      await tapHero();
      await waitFor(() => expect(findRecordingForDate.mock.calls.length).toBeGreaterThan(before));
      window.history.pushState({}, "", "/songbook");
      await act(async () => answers.forEach((a) => a(null)));
      await waitFor(() => expect(reportPlaybackFailure).toHaveBeenCalled());
      expect(reportPlaybackFailure.mock.calls[0]).toEqual([
        expect.objectContaining({ kind: "no_tape", showDate: "1978-08-31" }),
        { from: "/versions/shakedown-street" },
      ]);
    } finally {
      VERSIONS.push(...saved);
      window.history.pushState({}, "", "/");
    }
  });

  it("never announces it when the next best thing has no tape either", async () => {
    // No tape of the debut, and the top pick carries none to fall back on.
    VERSIONS[0].archive_org_url = null;
    await openPage();
    await tapHero();
    await waitFor(() =>
      expect(reportPlaybackFailure).toHaveBeenCalledWith(expect.objectContaining({ kind: "no_tape" }), { from: window.location.pathname }),
    );
    expect(playSingle).not.toHaveBeenCalled();
    expect(toastInfo).not.toHaveBeenCalledWith(expect.stringMatching(NEXT_BEST));
  });

  it("says it once the fallback starts, and takes it down when the card comes after", async () => {
    const view = render(<VersionPicker />);
    await screen.findByText("Shakedown Street");
    await tapHero();
    await waitFor(() => expect(playSingle).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toastInfo).toHaveBeenCalledWith(expect.stringMatching(NEXT_BEST)));
    const id = (toastInfoOptions.mock.calls.find(([msg]) => NEXT_BEST.test(String(msg)))?.[1] as { id?: unknown })?.id;
    expect(id).toEqual(expect.any(String));
    expect(toastDismiss).not.toHaveBeenCalled();
    // The fallback tape then fails inside the player (the song is not on it,
    // or it will not spin), and the oops card goes up.
    mockOops = { key: 1 };
    view.rerender(<VersionPicker />);
    expect(toastDismiss).toHaveBeenCalledWith(id);
  });
});
