/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The tape index, read from the browser: which track of which Archive item a
 * song is on a night, known before the tap (supabase/migrations/
 * 20261107010000_tape_index.sql, filled by the index-tapes edge function).
 *
 * The whole point is to take the Archive SEARCH out of the tap. A hit gives
 * the player the track url and the item's own servers in one small read
 * from our own database, so the tap goes straight to bytes. A miss — a night
 * nobody has indexed yet — falls through to the live lookup exactly as
 * before, and asks index-tapes to fill it in for the next fan.
 *
 * The read has its own short budget. A slow or broken index must never make
 * a tap slower than it was without one: past INDEX_BUDGET_MS the answer is
 * "miss", and the live lookup starts.
 *
 * A read past its budget is not thrown away, though. It used to be: the
 * answer still on its way was dropped and the tap went to the Archive, which
 * is slower and more fragile than the read it abandoned. On TapeBench run 6
 * (2026-12-20) eight taps whose night WAS indexed failed exactly like that —
 * 1.2 s of index budget, then the Archive search's 4 s abort, "unreachable"
 * at 5.2 s — while the index row naming the track arrived somewhere in
 * between. Now the late read races the live lookup (`preferLateHit`): a late
 * hit wins, and a live answer still wins when it comes first. The late read
 * is also kept for the next tap rather than asked again.
 *
 * Error contract: same as findRecordingForDate, which `findNight` wraps — it
 * throws when the Archive could not be asked and resolves null only for an
 * answer ("no tape of this night carries the song"). The index never throws.
 */
import { supabase } from "@/integrations/supabase/client";
import { findArchiveRecording, findRecordingForDate, primeMirrorRoots, NIGHT_BUDGET_MS, type ArchiveResult } from "@/lib/archiveOrg";

export interface IndexRow {
  song_id: string;
  show_date: string;
  identifier: string;
  status: "playable" | "no_match" | "no_tape";
  is_default: boolean;
  is_song_default: boolean;
  track_url: string | null;
  servers: string[] | null;
  file_name: string | null;
  duration_s: number | null;
}

/** What the index knows about one night. `rows` empty = a miss. */
export interface IndexedNight {
  rows: IndexRow[];
}

export const INDEX_BUDGET_MS = 1200;
const COLS = "song_id,show_date,identifier,status,is_default,is_song_default,track_url,servers,file_name,duration_s";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const db = supabase as unknown as { from: (t: string) => any };
/**
 * One read of the index, unbudgeted: the budget is applied by whoever waits
 * on it, so a read that misses one tap's budget can still answer that tap
 * late (see preferLateHit) and serve the next tap from memory. `undefined`
 * means the read failed, which is never remembered.
 */
interface Read<T> { raw: Promise<T | undefined>; started: number; settled: boolean }
const nightCache = new Map<string, Read<IndexRow[]>>();
const songDefaultCache = new Map<string, Read<IndexRow | null>>();
const asked = new Set<string>();
/** Answers already in hand, for the screen to read synchronously. */
const settledNights = new Map<string, IndexRow[] | null>();
const nightListeners = new Set<() => void>();
const remember = (k: string, rows: IndexRow[] | null) => {
  settledNights.set(k, rows);
  nightListeners.forEach((l) => { try { l(); } catch { /* */ } });
};

const keyOf = (songId: string, day: string) => `${songId}@${day}`;
const withBudget = <T,>(p: PromiseLike<T>, fallback: T, ms = INDEX_BUDGET_MS): Promise<T> =>
  Promise.race([
    Promise.resolve(p).catch(() => fallback),
    new Promise<T>((r) => setTimeout(() => r(fallback), ms)),
  ]);

/**
 * Start a read and keep it under `k`. A failed read leaves the cache, so the
 * next tap asks again; a read that answers, however late, stays.
 */
function startRead<T>(cache: Map<string, Read<T>>, k: string, query: () => Promise<T | undefined>, onRows?: (rows: T) => void): Read<T> {
  const r: Read<T> = { raw: query().catch(() => undefined), started: Date.now(), settled: false };
  cache.set(k, r);
  void r.raw.then((v) => {
    r.settled = true;
    if (v === undefined) { if (cache.get(k) === r) cache.delete(k); }
    else onRows?.(v);
  });
  return r;
}

/**
 * The read for `k`, reusing one in flight. A read still unanswered after a
 * whole night's budget is treated as dead and asked again: supabase-js sets
 * no timeout of its own, and a hung request must not hold the key forever.
 */
function readFor<T>(cache: Map<string, Read<T>>, k: string, query: () => Promise<T | undefined>, onRows?: (rows: T) => void): Read<T> {
  const r = cache.get(k);
  if (r && (r.settled || Date.now() - r.started < NIGHT_BUDGET_MS)) return r;
  return startRead(cache, k, query, onRows);
}

/**
 * What a read that missed its budget says when it does answer, for as long
 * as the night's own budget allows (counted from when the read began).
 * null when there is no such read to wait on.
 */
function lateAnswer<T>(r: Read<T> | undefined): Promise<T | null> | null {
  if (!r) return null;
  const left = NIGHT_BUDGET_MS - (Date.now() - r.started);
  if (left <= 0) return null;
  return withBudget(r.raw.then((v) => (v === undefined ? null : v)), null, left);
}

/**
 * The live lookup's answer, unless the index's late answer names a tape
 * first. `found(v)` says whether a live answer settles the question (it
 * found the track); one that does not (no track, or a throw: could not ask)
 * waits for the late read, which can still name the tape, and stands if it
 * does not. A late `null` never overrides anything — it only means the index
 * had nothing to add. Live's rejection is always handled here, so a lookup
 * that loses the race cannot surface as an unhandled rejection.
 */
export function preferLateHit<T>(live: Promise<T>, late: Promise<T | null>, found: (v: T) => boolean): Promise<T> {
  const lateHit = late.catch(() => null);
  return new Promise<T>((resolve, reject) => {
    let done = false;
    const finish = (f: () => void) => { if (!done) { done = true; f(); } };
    void lateHit.then((hit) => { if (hit !== null) finish(() => resolve(hit)); });
    live.then(
      (v) => {
        if (found(v)) finish(() => resolve(v));
        else void lateHit.then((hit) => finish(() => resolve(hit ?? v)));
      },
      (e) => { void lateHit.then((hit) => finish(() => (hit !== null ? resolve(hit) : reject(e)))); },
    );
  });
}

const nightQuery = (songId: string, day: string) => async (): Promise<IndexRow[] | undefined> => {
  const { data, error } = await db.from("tape_index").select(COLS).eq("song_id", songId).eq("show_date", day);
  return error || !Array.isArray(data) ? undefined : (data as IndexRow[]);
};

/** The index's rows for a night, or null when the index could not be read in budget. */
export function readNight(songId: string, showDate: string): Promise<IndexRow[] | null> {
  const day = (showDate || "").slice(0, 10);
  if (!UUID.test(songId) || !DAY.test(day)) return Promise.resolve(null);
  const k = keyOf(songId, day);
  const r = readFor(nightCache, k, nightQuery(songId, day), (rows) => remember(k, rows));
  // A prefetch in flight is waited on under the same budget as a read of
  // its own. It used to be returned bare, with no budget at all.
  return withBudget(r.raw.then((v) => (v === undefined ? null : v)), null);
}

/**
 * Warm the index for the nights on screen, in one request, so the tap that
 * follows reads from memory. Fire and forget.
 */
export function prefetchNights(keys: Array<{ songId: string; showDate: string | null | undefined }>): void {
  const want = keys
    .map((k) => ({ songId: k.songId, day: (k.showDate || "").slice(0, 10) }))
    .filter((k) => UUID.test(k.songId) && DAY.test(k.day) && !nightCache.has(keyOf(k.songId, k.day)));
  if (want.length === 0) return;
  const songIds = [...new Set(want.map((k) => k.songId))];
  const days = [...new Set(want.map((k) => k.day))];
  const batch = (async () => {
    const { data, error } = await db.from("tape_index").select(COLS).in("song_id", songIds).in("show_date", days);
    return error || !Array.isArray(data) ? undefined : (data as IndexRow[]);
  })().catch(() => undefined);
  for (const k of want) {
    const key = keyOf(k.songId, k.day);
    startRead(
      nightCache,
      key,
      () => batch.then((rows) => rows?.filter((r) => r.song_id === k.songId && r.show_date.slice(0, 10) === k.day)),
      (mine) => remember(key, mine),
    );
  }
}

/** Ask index-tapes to fill a night for the next fan. Once per key per session; never awaited. */
export function requestIndexing(songId: string, showDate: string | null, identifier?: string | null): void {
  const day = (showDate || "").slice(0, 10);
  if (!UUID.test(songId) || !DAY.test(day)) return;
  const k = `${keyOf(songId, day)}#${identifier ?? ""}`;
  if (asked.has(k)) return;
  asked.add(k);
  try {
    const base = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if (!base || !key) return;
    void fetch(`${base}/functions/v1/index-tapes`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: key, authorization: `Bearer ${key}` },
      body: JSON.stringify({ song_id: songId, show_date: day, ...(identifier ? { identifier } : {}) }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* the next fan can ask again */
  }
}

/** A stream address on the item's own server, for the engine. The /download/ url stays the identity. */
export function streamUrlFor(row: Pick<IndexRow, "servers" | "track_url">): string | null {
  const root = row.servers?.[0];
  const file = row.track_url?.match(/^https:\/\/archive\.org\/download\/[^/]+\/(.+)$/)?.[1];
  return root && file ? `${root}/${file}` : null;
}

const toResult = (row: IndexRow): ArchiveResult => {
  // Failover needs the item's servers; hand them over so it never has to ask.
  if (row.servers?.length) primeMirrorRoots(row.identifier, row.servers);
  return {
    url: `https://archive.org/details/${row.identifier}`,
    date: row.show_date.slice(0, 10),
    venue: null,
    directTrackUrl: row.track_url,
    streamUrl: streamUrlFor(row),
  };
};

export type IndexAnswer =
  | { kind: "hit"; result: ArchiveResult }
  | { kind: "none"; why: "no_tape" | "no_match" }
  /**
   * `late`: the read missed its budget and is still on its way. It resolves
   * to the hit if the index does name a tape when it answers, else null.
   * Race it against the live lookup with preferLateHit; never wait on it alone.
   */
  | { kind: "miss"; late?: Promise<ArchiveResult | null> };

/**
 * What the index says about a song on a night, preferring a recording the
 * slot already names. Never throws, never waits past the budget.
 */
export async function askIndex(songId: string | null | undefined, showDate: string | null | undefined, storedIdentifier?: string | null): Promise<IndexAnswer> {
  if (!songId || !showDate) return { kind: "miss" };
  const rows = await readNight(songId, showDate);
  if (rows === null) {
    const late = lateAnswer(nightCache.get(keyOf(songId, showDate.slice(0, 10))));
    if (!late) return { kind: "miss" };
    return {
      kind: "miss",
      late: late.then((r) => {
        if (!r) return null;
        const a = answerFrom(r, songId, showDate, storedIdentifier);
        return a.kind === "hit" ? a.result : null;
      }),
    };
  }
  return answerFrom(rows, songId, showDate, storedIdentifier);
}

function answerFrom(rows: IndexRow[], songId: string, showDate: string, storedIdentifier?: string | null): IndexAnswer {
  if (rows.length === 0) {
    requestIndexing(songId, showDate, storedIdentifier);
    return { kind: "miss" };
  }
  if (storedIdentifier) {
    const own = rows.find((r) => r.identifier === storedIdentifier);
    if (own?.status === "playable") return { kind: "hit", result: toResult(own) };
    // The named recording is known NOT to carry the song. The live path would
    // read its metadata (seconds on a phone) only to find that, then heal to
    // the night's best tape; the index already holds that tape, so go there.
    if (own?.status === "no_match") {
      const def = rows.find((r) => r.is_default && r.status === "playable");
      if (def) return { kind: "hit", result: toResult(def) };
      return { kind: "miss" };
    }
    // The night is indexed but not this recording: say nothing about it, and
    // let the live path read it (it may carry the song). Fill it in for later.
    requestIndexing(songId, showDate, storedIdentifier);
    return { kind: "miss" };
  }
  const def = rows.find((r) => r.is_default);
  if (!def) return { kind: "miss" };
  if (def.status === "playable") return { kind: "hit", result: toResult(def) };
  return { kind: "none", why: def.status };
}

/**
 * findRecordingForDate, with the index in front of it. Same contract: an
 * ArchiveResult, null for "no tape of this night carries the song", or a
 * throw for "could not ask the Archive".
 */
export async function findNight(songTitle: string, showDate: string, songId?: string | null): Promise<ArchiveResult | null> {
  const a = await askIndex(songId, showDate);
  if (a.kind === "hit") return a.result;
  if (a.kind === "none") return null;
  const live = findRecordingForDate(songTitle, showDate);
  return a.late ? preferLateHit(live, a.late, (v) => !!v?.directTrackUrl) : live;
}

/** The song's undated answer — the generic search, ahead of time. */
export async function findSongDefault(songTitle: string, songId?: string | null): Promise<ArchiveResult | null> {
  if (!songId || !UUID.test(songId)) return findArchiveRecording(songTitle);
  const r = readFor(songDefaultCache, songId, async () => {
    const { data, error } = await db.from("tape_index").select(COLS).eq("song_id", songId).eq("is_song_default", true).limit(1);
    return error || !Array.isArray(data) ? undefined : ((data[0] as IndexRow | undefined) ?? null);
  });
  const asResult = (row: IndexRow | null | undefined) => (row?.track_url ? toResult(row) : null);
  const row = await withBudget(r.raw, undefined);
  if (row !== undefined || r.settled) {
    // Answered in budget (or failed outright): the index has said all it will.
    const hit = asResult(row);
    return hit ?? findArchiveRecording(songTitle);
  }
  // Past budget and still on its way: the generic search starts now, and the
  // index can still beat it. findArchiveRecording swallows its own failures
  // into null, so a late row also rescues a search that could not ask.
  const late = lateAnswer(r);
  const live = findArchiveRecording(songTitle);
  return late ? preferLateHit(live, late.then(asResult), (v) => !!v?.directTrackUrl) : live;
}

/**
 * What the index already knows about a night, without asking: "none" when it
 * knows no tape carries the song, "playable" when it has a track, null when
 * it has not been read (or holds nothing). For marking a row BEFORE the tap.
 */
export function peekNight(songId: string | null | undefined, showDate: string | null | undefined): "playable" | "none" | null {
  const day = (showDate || "").slice(0, 10);
  if (!songId || !DAY.test(day)) return null;
  const rows = settledNights.get(keyOf(songId, day));
  const def = rows?.find((r) => r.is_default);
  if (!def) return null;
  return def.status === "playable" ? "playable" : "none";
}
export function subscribeNights(cb: () => void): () => void {
  nightListeners.add(cb);
  return () => nightListeners.delete(cb);
}

/** Test seam. */
export function resetTapeIndex(): void {
  settledNights.clear();
  nightCache.clear();
  songDefaultCache.clear();
  asked.clear();
}
