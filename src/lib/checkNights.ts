import { supabase } from "@/integrations/supabase/client";

/**
 * Checking Charlie's picks before a listening guide is saved.
 *
 * Every saved guide can become a song's Songbook entry, and the Songbook is
 * what people read as the record. On 2026-11-24 the desk found 15 of the 82
 * Songbook nights were nights the band didn't play the song (Branford on an
 * Althea that never happened), all from Charlie's picks saved unchecked. The
 * About page now says his picks are checked before a guide saves; this is the
 * check. The judgement is the tape desk's own (check-nights runs
 * _shared/nightCheck.ts against Relisten and JerryBase).
 *
 * The rule is narrow on purpose: a pick is dropped only when BOTH records rule
 * it out. A source that times out says nothing, and a save never waits on, or
 * fails because of, the check. If the function can't be reached, every pick
 * stays and the guide saves as it always did.
 */

export type PickVerdict = "played" | "not_played" | "unknown";

export const checkNights = async (
  songTitle: string,
  dates: string[],
): Promise<Map<string, PickVerdict>> => {
  const verdicts = new Map<string, PickVerdict>();
  const wanted = [...new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))];
  if (!songTitle.trim() || wanted.length === 0) return verdicts;
  try {
    const { data, error } = await supabase.functions.invoke("check-nights", {
      body: { songTitle, dates: wanted },
    });
    if (error) throw error;
    for (const r of (data?.results ?? []) as Array<{ date: string; verdict: string }>) {
      if (r.verdict === "played" || r.verdict === "not_played" || r.verdict === "unknown") {
        verdicts.set(r.date, r.verdict);
      }
    }
  } catch (e) {
    // Never blocks the save: no answer is "unknown" for every night.
    console.warn("[checkNights] check unavailable; keeping every pick", e);
  }
  return verdicts;
};

/** How long the song page waits on the checks, all of them together. */
export const PICK_CHECK_WAIT_MS = 10_000;
/** The function reads three nights at a time, so this asks no more of the records at once. */
const PICK_CHECK_PARALLEL = 3;

/**
 * Check nights one by one, so each can be shown as soon as it clears instead
 * of after the slowest. `onVerdict` is called exactly once per distinct date.
 * At the time limit every date still out is reported "unknown", so its pick
 * stays; an answer that comes later is ignored, and dates not yet asked about
 * never are. Nothing is reported, or asked, after `signal` aborts.
 */
export const checkNightsEach = async (
  songTitle: string,
  dates: string[],
  onVerdict: (date: string, verdict: PickVerdict) => void,
  { waitMs = PICK_CHECK_WAIT_MS, signal }: { waitMs?: number; signal?: AbortSignal } = {},
): Promise<void> => {
  const waiting = new Set(dates);
  const queue = [...waiting];
  const settle = (date: string, verdict: PickVerdict) => {
    if (!signal?.aborted && waiting.delete(date)) onVerdict(date, verdict);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timeUp = false;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(() => { timeUp = true; resolve(); }, waitMs);
  });
  const lane = async () => {
    while (queue.length > 0 && !timeUp && !signal?.aborted) {
      const date = queue.shift()!;
      settle(date, (await checkNights(songTitle, [date])).get(date) ?? "unknown");
    }
  };
  try {
    await Promise.race([Promise.all(Array.from({ length: PICK_CHECK_PARALLEL }, lane)), limit]);
  } finally {
    clearTimeout(timer);
  }
  for (const date of [...waiting]) settle(date, "unknown");
};

/**
 * Split picks into the ones that stay and the ones both records rule out.
 * Picks with no date, or with no verdict, stay.
 */
export const splitByVerdict = <T extends { showDate: string }>(
  picks: T[],
  verdicts: Map<string, PickVerdict>,
): { kept: T[]; dropped: T[] } => {
  const kept: T[] = [];
  const dropped: T[] = [];
  for (const p of picks) {
    if (verdicts.get(p.showDate?.slice(0, 10)) === "not_played") dropped.push(p);
    else kept.push(p);
  }
  return { kept, dropped };
};

/** What we tell the fan when picks come out. Taper voice, no machinery. */
export const droppedPicksMessage = (songTitle: string, dropped: { showDate: string }[]): string => {
  const dates = dropped.map((d) => d.showDate.slice(0, 10));
  const list =
    dates.length === 1
      ? dates[0]
      : `${dates.slice(0, -1).join(", ")} and ${dates[dates.length - 1]}`;
  return dates.length === 1
    ? `Left out ${list}: the setlists don't have ${songTitle} that night.`
    : `Left out ${list}: the setlists don't have ${songTitle} on those nights.`;
};
