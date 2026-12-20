import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * The client half of the tape index. A query builder that FILTERS (so a
 * wrong .eq() is caught — CLAUDE.md on mocks that prove only that code ran)
 * and records every call.
 */
const db = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  calls: [] as string[],
  delayMs: 0,
  fail: false,
}));
vi.mock("@/integrations/supabase/client", () => {
  const builder = () => {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    let lim = Infinity;
    const q: Record<string, unknown> = {
      select: (cols: string) => { db.calls.push(`select ${cols}`); return q; },
      eq: (c: string, v: unknown) => { db.calls.push(`eq ${c}=${v}`); filters.push((r) => r[c] === v); return q; },
      in: (c: string, vs: unknown[]) => { db.calls.push(`in ${c}`); filters.push((r) => vs.includes(r[c])); return q; },
      limit: (n: number) => { lim = n; return q; },
      then: (res: (v: unknown) => void, rej: (e: unknown) => void) =>
        new Promise((r) => setTimeout(r, db.delayMs)).then(() =>
          db.fail ? { data: null, error: { message: "no such table" } } : { data: db.rows.filter((r) => filters.every((f) => f(r))).slice(0, lim), error: null },
        ).then(res, rej),
    };
    return q;
  };
  return { supabase: { from: (t: string) => { db.calls.push(`from ${t}`); return builder(); } } };
});
const archive = vi.hoisted(() => ({ findRecordingForDate: vi.fn(), findArchiveRecording: vi.fn() }));
vi.mock("@/lib/archiveOrg", async (orig) => ({
  ...(await orig<typeof import("@/lib/archiveOrg")>()),
  findRecordingForDate: archive.findRecordingForDate,
  findArchiveRecording: archive.findArchiveRecording,
}));

import { askIndex, findNight, findSongDefault, peekNight, prefetchNights, resetTapeIndex, streamUrlFor, subscribeNights, INDEX_BUDGET_MS } from "@/lib/tapeIndex";
import { archiveMirrorUrls, resetArchiveMirrors } from "@/lib/archiveOrg";

const S = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const row = (o: Record<string, unknown>) => ({
  song_id: S, show_date: "1971-02-18", identifier: "gd71", status: "playable", is_default: true, is_song_default: false,
  track_url: "https://archive.org/download/gd71/t01.mp3", servers: ["https://ia800107.us.archive.org/1/items/gd71"], file_name: "t01.mp3", duration_s: 300, ...o,
});

const fetchSpy = vi.fn(async (_url: string, _init?: RequestInit) => ({ ok: true }) as Response);
beforeEach(() => {
  resetTapeIndex(); resetArchiveMirrors();
  db.rows = []; db.calls = []; db.delayMs = 0; db.fail = false;
  archive.findRecordingForDate.mockReset(); archive.findArchiveRecording.mockReset();
  fetchSpy.mockClear(); vi.stubGlobal("fetch", fetchSpy);
  vi.stubEnv("VITE_SUPABASE_URL", "https://proj.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "anon-key");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("askIndex", () => {
  it("a hit carries the track, the item, and a stream address on the item's own server", async () => {
    db.rows = [row({})];
    const a = await askIndex(S, "1971-02-18");
    expect(a).toEqual({ kind: "hit", result: expect.objectContaining({
      url: "https://archive.org/details/gd71",
      directTrackUrl: "https://archive.org/download/gd71/t01.mp3",
      streamUrl: "https://ia800107.us.archive.org/1/items/gd71/t01.mp3",
    }) });
    // It asked for THIS song on THIS night.
    expect(db.calls).toEqual(expect.arrayContaining(["from tape_index", `eq song_id=${S}`, "eq show_date=1971-02-18"]));
  });

  it("primes failover with the item's servers, so a dead stream needs no metadata read", async () => {
    db.rows = [row({ servers: ["https://ia800107.us.archive.org/1/items/gd71", "https://ia600107.us.archive.org/1/items/gd71"] })];
    await askIndex(S, "1971-02-18");
    const m = await archiveMirrorUrls("https://archive.org/download/gd71/t01.mp3");
    expect(m.urls).toEqual(["https://ia800107.us.archive.org/1/items/gd71/t01.mp3", "https://ia600107.us.archive.org/1/items/gd71/t01.mp3"]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("a night the index knows has no tape is an answer, not a miss", async () => {
    db.rows = [row({ identifier: "", status: "no_tape", track_url: null, servers: [] })];
    expect(await askIndex(S, "1971-02-18")).toEqual({ kind: "none", why: "no_tape" });
    db.rows = [row({ show_date: "1977-04-27", identifier: "", status: "no_match", track_url: null, servers: [] })];
    expect(await askIndex(S, "1977-04-27")).toEqual({ kind: "none", why: "no_match" });
  });

  it("another song's row on the same night is not this song's answer", async () => {
    db.rows = [row({ song_id: OTHER })];
    expect(await askIndex(S, "1971-02-18")).toEqual({ kind: "miss" });
  });

  it("a miss asks index-tapes to fill the night in — once", async () => {
    await askIndex(S, "1971-02-18");
    await askIndex(S, "1971-02-18");
    const posts = fetchSpy.mock.calls.filter((c) => String(c[0]).includes("/functions/v1/index-tapes"));
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String((posts[0][1] as RequestInit).body))).toEqual({ song_id: S, show_date: "1971-02-18" });
  });

  it("prefers the recording the slot names, and does not substitute another for it", async () => {
    db.rows = [row({}), row({ identifier: "stored", is_default: false, track_url: "https://archive.org/download/stored/x.mp3", servers: [] })];
    const own = await askIndex(S, "1971-02-18", "stored");
    expect(own.kind === "hit" && own.result.directTrackUrl).toBe("https://archive.org/download/stored/x.mp3");
    expect(own.kind === "hit" && own.result.streamUrl).toBeNull(); // no servers known: the redirect
    // A named recording the index has not read is a miss — never the night's default instead.
    expect(await askIndex(S, "1971-02-18", "unread")).toEqual({ kind: "miss" });
  });

  it("a named recording the index knows lacks the song goes straight to the night's tape", async () => {
    db.rows = [row({}), row({ identifier: "stored", is_default: false, status: "no_match", track_url: null, servers: [] })];
    const a = await askIndex(S, "1971-02-18", "stored");
    expect(a.kind === "hit" && a.result.directTrackUrl).toBe(row({}).track_url);
  });

  it("…and is a miss when the night has no playable tape of its own", async () => {
    db.rows = [row({ status: "no_match", identifier: "", track_url: null, servers: [] }), row({ identifier: "stored", is_default: false, status: "no_match", track_url: null, servers: [] })];
    expect(await askIndex(S, "1971-02-18", "stored")).toEqual({ kind: "miss" });
  });

  it("an index slower than its budget is a miss, not a wait — and its late answer is still delivered", async () => {
    db.rows = [row({})];
    db.delayMs = INDEX_BUDGET_MS + 400;
    const t0 = Date.now();
    const a = await askIndex(S, "1971-02-18");
    expect(a.kind).toBe("miss");
    expect(Date.now() - t0).toBeLessThan(INDEX_BUDGET_MS + 300);
    // It used to stop there: the answer on its way was dropped (TapeBench run 6).
    const late = a.kind === "miss" ? await a.late : undefined;
    expect(late?.directTrackUrl).toBe("https://archive.org/download/gd71/t01.mp3");
  });

  it("an unreadable index (no table yet) is a miss and is asked again next time", async () => {
    db.fail = true;
    expect(await askIndex(S, "1971-02-18")).toEqual({ kind: "miss" });
    db.fail = false; db.rows = [row({})];
    expect((await askIndex(S, "1971-02-18")).kind).toBe("hit");
  });

  it("a synthetic song id or a missing night never queries", async () => {
    expect(await askIndex("picker-song", "1971-02-18")).toEqual({ kind: "miss" });
    expect(await askIndex(S, null)).toEqual({ kind: "miss" });
    expect(db.calls).toEqual([]);
  });
});

describe("findNight keeps findRecordingForDate's contract", () => {
  it("a hit never asks the Archive", async () => {
    db.rows = [row({})];
    const r = await findNight("Bertha", "1971-02-18", S);
    expect(r?.directTrackUrl).toBe("https://archive.org/download/gd71/t01.mp3");
    expect(archive.findRecordingForDate).not.toHaveBeenCalled();
  });
  it("an indexed no-tape night resolves null without asking the Archive", async () => {
    db.rows = [row({ identifier: "", status: "no_tape", track_url: null, servers: [] })];
    expect(await findNight("Bertha", "1971-02-18", S)).toBeNull();
    expect(archive.findRecordingForDate).not.toHaveBeenCalled();
  });
  it("a miss falls through to the live lookup, and its THROW still escapes (could not ask ≠ no tape)", async () => {
    archive.findRecordingForDate.mockRejectedValue(new Error("archive.org search 503"));
    await expect(findNight("Bertha", "1971-02-18", S)).rejects.toThrow("503");
  });
  it("without a song id it is exactly the live lookup", async () => {
    archive.findRecordingForDate.mockResolvedValue(null);
    expect(await findNight("Bertha", "1971-02-18")).toBeNull();
    expect(archive.findRecordingForDate).toHaveBeenCalledWith("Bertha", "1971-02-18");
  });
});

describe("findSongDefault", () => {
  it("uses the indexed undated answer, and only it", async () => {
    db.rows = [row({ is_default: false }), row({ show_date: "1972-08-27", identifier: "best", is_song_default: true, track_url: "https://archive.org/download/best/b.mp3" })];
    const r = await findSongDefault("Bertha", S);
    expect(r?.directTrackUrl).toBe("https://archive.org/download/best/b.mp3");
    expect(archive.findArchiveRecording).not.toHaveBeenCalled();
  });
  it("falls back to the generic search when the song has none", async () => {
    archive.findArchiveRecording.mockResolvedValue(null);
    expect(await findSongDefault("Bertha", S)).toBeNull();
    expect(archive.findArchiveRecording).toHaveBeenCalledWith("Bertha");
  });
});

describe("prefetchNights", () => {
  it("warms several nights in one request, and the tap then reads from memory", async () => {
    db.rows = [row({}), row({ show_date: "1995-06-27", identifier: "late", track_url: "https://archive.org/download/late/x.mp3" })];
    prefetchNights([{ songId: S, showDate: "1971-02-18" }, { songId: S, showDate: "1995-06-27" }]);
    const before = db.calls.filter((c) => c === "from tape_index").length;
    const a = await askIndex(S, "1995-06-27");
    expect(a.kind === "hit" && a.result.directTrackUrl).toBe("https://archive.org/download/late/x.mp3");
    expect(db.calls.filter((c) => c === "from tape_index").length).toBe(before);
    expect(before).toBe(1);
  });
});

/**
 * A read past its budget races the live lookup instead of being dropped.
 * Times are from the tap. The index answers at `db.delayMs`; the live lookup
 * starts when the budget runs out (INDEX_BUDGET_MS) and settles when its
 * mock says. Both orderings of every pair are here on purpose: a recovery
 * that awaits something must be tested with its answer arriving before AND
 * after the other event (CLAUDE.md, the mirror-failover correction).
 */
describe("a late index answer", () => {
  const B = INDEX_BUDGET_MS;
  const INDEX_TRACK = "https://archive.org/download/gd71/t01.mp3";
  const LIVE_TRACK = "https://archive.org/download/live/l01.mp3";
  const NIGHT_BUDGET = 8000; // NIGHT_BUDGET_MS in archiveOrg
  const liveAt = <T,>(ms: number, v: T) => () => new Promise<T>((r) => setTimeout(() => r(v), ms));
  const liveFailsAt = (ms: number) => () => new Promise((_, rej) => setTimeout(() => rej(new Error("archive.org search aborted")), ms));
  /** Watch a promise's outcome without awaiting it. */
  const watch = <T,>(p: Promise<T>) => {
    const s: { value?: T; error?: unknown; done: boolean } = { done: false };
    p.then((v) => { s.value = v; s.done = true; }, (e) => { s.error = e; s.done = true; });
    return s;
  };
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("names the tape before a slow live lookup fails (the run 6 shape: 1.2 s, then a 4 s abort)", async () => {
    db.rows = [row({})]; db.delayMs = B + 400;
    archive.findRecordingForDate.mockImplementation(liveFailsAt(4000));
    const s = watch(findNight("Bertha", "1971-02-18", S));
    await vi.advanceTimersByTimeAsync(B + 400);
    expect(s.done).toBe(true);
    expect(s.value?.directTrackUrl).toBe(INDEX_TRACK);
    // The live lookup was started (it is the fallback) and is left to fail
    // on its own, without an unhandled rejection.
    expect(archive.findRecordingForDate).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("…and rescues a live lookup that has ALREADY failed when it arrives", async () => {
    db.rows = [row({})]; db.delayMs = B + 1800;
    archive.findRecordingForDate.mockImplementation(liveFailsAt(1000));
    const s = watch(findNight("Bertha", "1971-02-18", S));
    await vi.advanceTimersByTimeAsync(B + 1000 + 1);
    expect(s.done).toBe(false); // live has thrown; the index is still on its way
    await vi.advanceTimersByTimeAsync(800);
    expect(s.error).toBeUndefined();
    expect(s.value?.directTrackUrl).toBe(INDEX_TRACK);
  });

  it("a live lookup that finds the track first still wins", async () => {
    db.rows = [row({})]; db.delayMs = B + 1800;
    archive.findRecordingForDate.mockImplementation(liveAt(500, { url: "https://archive.org/details/live", date: "1971-02-18", venue: null, directTrackUrl: LIVE_TRACK }));
    const s = watch(findNight("Bertha", "1971-02-18", S));
    await vi.advanceTimersByTimeAsync(B + 500);
    expect(s.value?.directTrackUrl).toBe(LIVE_TRACK);
    await vi.advanceTimersByTimeAsync(2000);
    expect(s.value?.directTrackUrl).toBe(LIVE_TRACK); // the late index does not replace it
  });

  it("a live answer with no track waits for the index, which names one", async () => {
    db.rows = [row({})]; db.delayMs = B + 1800;
    archive.findRecordingForDate.mockImplementation(liveAt(300, { url: "https://archive.org/details/live", date: "1971-02-18", venue: null, directTrackUrl: null }));
    const s = watch(findNight("Bertha", "1971-02-18", S));
    await vi.advanceTimersByTimeAsync(B + 300 + 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1500);
    expect(s.value?.directTrackUrl).toBe(INDEX_TRACK);
  });

  it("with nothing to add, a live answer with no track stands (the night, for the card)", async () => {
    db.rows = []; db.delayMs = B + 400;
    archive.findRecordingForDate.mockImplementation(liveAt(300, { url: "https://archive.org/details/live", date: "1971-02-18", venue: null, directTrackUrl: null }));
    const s = watch(findNight("Bertha", "1971-02-18", S));
    await vi.advanceTimersByTimeAsync(B + 400 + 1);
    expect(s.value).toEqual(expect.objectContaining({ url: "https://archive.org/details/live", directTrackUrl: null }));
  });

  it("with nothing to add, the live answer stands — and its throw still escapes (could not ask ≠ no tape)", async () => {
    db.rows = []; db.delayMs = B + 400; // the index answers late, with no row
    archive.findRecordingForDate.mockImplementation(liveFailsAt(1000));
    const s = watch(findNight("Bertha", "1971-02-18", S));
    await vi.advanceTimersByTimeAsync(B + 1000 + 1);
    expect(String(s.error)).toMatch(/aborted/);
    // A late "no tape" is not an answer that overrides "could not ask".
    db.rows = [row({ identifier: "", status: "no_tape", track_url: null, servers: [] })]; resetTapeIndex();
    archive.findRecordingForDate.mockImplementation(liveFailsAt(1000));
    const t = watch(findNight("Bertha", "1971-02-18", S));
    await vi.advanceTimersByTimeAsync(B + 1000 + 1);
    expect(String(t.error)).toMatch(/aborted/);
  });

  it("a read that never answers ends with the night's budget, not never", async () => {
    db.rows = [row({})]; db.delayMs = 60_000;
    archive.findRecordingForDate.mockImplementation(liveFailsAt(4000));
    const s = watch(findNight("Bertha", "1971-02-18", S));
    await vi.advanceTimersByTimeAsync(NIGHT_BUDGET - 50);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(String(s.error)).toMatch(/aborted/);
    await vi.advanceTimersByTimeAsync(60_000);
  });

  it("a read hung past the night's budget is asked again, not waited on forever", async () => {
    db.rows = [row({})]; db.delayMs = 60_000;
    const first = watch(askIndex(S, "1971-02-18"));
    await vi.advanceTimersByTimeAsync(B + 1);
    expect(first.value?.kind).toBe("miss");
    await vi.advanceTimersByTimeAsync(NIGHT_BUDGET);
    db.delayMs = 0; // the database is healthy again
    const again = watch(askIndex(S, "1971-02-18"));
    await vi.advanceTimersByTimeAsync(1);
    expect(again.value?.kind).toBe("hit");
    expect(db.calls.filter((c) => c === "from tape_index").length).toBe(2);
    await vi.advanceTimersByTimeAsync(60_000);
  });

  it("reaches the screen as well as the tap: the row's mark updates when it lands", async () => {
    db.rows = [row({})]; db.delayMs = B + 400;
    const heard = vi.fn();
    const off = subscribeNights(heard);
    void askIndex(S, "1971-02-18");
    await vi.advanceTimersByTimeAsync(B + 1);
    expect(peekNight(S, "1971-02-18")).toBeNull();
    await vi.advanceTimersByTimeAsync(400);
    expect(peekNight(S, "1971-02-18")).toBe("playable");
    expect(heard).toHaveBeenCalled();
    off();
  });

  it("is kept for the next tap, which reads it from memory", async () => {
    db.rows = [row({})]; db.delayMs = B + 400;
    expect((await (async () => { const p = askIndex(S, "1971-02-18"); await vi.advanceTimersByTimeAsync(B); return p; })()).kind).toBe("miss");
    await vi.advanceTimersByTimeAsync(400);
    const queries = db.calls.filter((c) => c === "from tape_index").length;
    const again = askIndex(S, "1971-02-18");
    await vi.advanceTimersByTimeAsync(0);
    expect((await again).kind).toBe("hit");
    expect(db.calls.filter((c) => c === "from tape_index").length).toBe(queries);
    expect(queries).toBe(1);
  });

  it("a prefetch still in flight is waited on under the same budget, then answers late", async () => {
    db.rows = [row({})]; db.delayMs = 5000;
    prefetchNights([{ songId: S, showDate: "1971-02-18" }]);
    const s = watch(askIndex(S, "1971-02-18"));
    await vi.advanceTimersByTimeAsync(B + 1);
    expect(s.value?.kind).toBe("miss"); // it used to wait the whole 5 s
    const late = s.value?.kind === "miss" ? watch(s.value.late!) : null;
    await vi.advanceTimersByTimeAsync(5000);
    expect(late?.value?.directTrackUrl).toBe(INDEX_TRACK);
    expect(db.calls.filter((c) => c === "from tape_index").length).toBe(1); // the prefetch, reused
  });

  it("findSongDefault: a late row rescues a generic search that swallowed its failure", async () => {
    db.rows = [row({ show_date: "1972-08-27", identifier: "best", is_default: false, is_song_default: true, track_url: "https://archive.org/download/best/b.mp3" })];
    db.delayMs = B + 800;
    archive.findArchiveRecording.mockImplementation(liveAt(300, null)); // its "null" can be the network
    const s = watch(findSongDefault("Bertha", S));
    await vi.advanceTimersByTimeAsync(B + 300 + 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(s.value?.directTrackUrl).toBe("https://archive.org/download/best/b.mp3");
    // A budget miss used to be cached as "no default" for the whole session.
    const again = watch(findSongDefault("Bertha", S));
    await vi.advanceTimersByTimeAsync(0);
    expect(again.value?.directTrackUrl).toBe("https://archive.org/download/best/b.mp3");
    expect(archive.findArchiveRecording).toHaveBeenCalledTimes(1);
  });

  it("findSongDefault: a generic search that finds a track first still wins", async () => {
    db.rows = [row({ show_date: "1972-08-27", identifier: "best", is_default: false, is_song_default: true, track_url: "https://archive.org/download/best/b.mp3" })];
    db.delayMs = B + 1800;
    archive.findArchiveRecording.mockImplementation(liveAt(300, { url: "https://archive.org/details/live", date: "1977-05-08", venue: null, directTrackUrl: LIVE_TRACK }));
    const s = watch(findSongDefault("Bertha", S));
    await vi.advanceTimersByTimeAsync(B + 300);
    expect(s.value?.directTrackUrl).toBe(LIVE_TRACK);
    await vi.advanceTimersByTimeAsync(2000);
  });
});

describe("streamUrlFor", () => {
  it("joins the first server root with the file, keeping its encoding", () => {
    expect(streamUrlFor({ servers: ["https://ia1.us.archive.org/1/items/x"], track_url: "https://archive.org/download/x/04%20Sugaree.mp3" }))
      .toBe("https://ia1.us.archive.org/1/items/x/04%20Sugaree.mp3");
    expect(streamUrlFor({ servers: [], track_url: "https://archive.org/download/x/a.mp3" })).toBeNull();
  });
});
