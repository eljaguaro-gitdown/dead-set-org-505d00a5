
/**
 * The "no tape" badge must not contradict what the player can actually do.
 *
 * `setlist_slot_playability` is written by precompute-slot-playability, which
 * resolves a slot's STORED archive url and nothing else. Since 2026-10-05 the
 * player does more than that: when the stored recording turns out not to carry
 * the song, it goes and finds a recording OF THAT NIGHT that does. So for a
 * slot that names its night, the job's verdict describes one recording, not
 * the night, and the player can succeed where the job gave up.
 *
 * Observed on a phone that day: a Ripple listening guide showing "no tape" on
 * every row, greyed to 50%, while gd70-08-18 and gd71-04-29 both carry a track
 * titled exactly "Ripple". The share surface was telling readers not to bother
 * with music that plays.
 *
 * Both readers of that table have to apply the same rule. A per-row badge and
 * a "4 of 7 on tape" counter that disagree is worse than either alone — same
 * invariant as the gem badge and its reason, asserted together rather than
 * separately.
 *
 * Since 2026-12-23 both readers go through ONE predicate, isKnownUnplayable,
 * rather than two copies of the rule that had to be kept in step by hand. What
 * the page shows for each case (job verdict, findNight's null, findNight's
 * throw) is asserted by rendering it, in posterNightNotAsked.test.tsx; this
 * file is the cheap net that the two readers have not grown their own copies
 * again.
 */
import { describe, it, expect } from "vitest";
import { readSource } from "@/test/sourceFiles";

const SRC = readSource("src/pages/SetlistPoster.tsx");

/** The body of isKnownUnplayable, up to the close of its useCallback. */
const predicate = () => {
  const i = SRC.indexOf("const isKnownUnplayable = useCallback(");
  expect(i).toBeGreaterThan(-1);
  return SRC.slice(i, SRC.indexOf("}, [playability, resolvedArchives]);", i));
};

describe("the no-tape badge defers to the player", () => {
  it("the per-row badge reads the shared predicate", () => {
    expect(SRC).toMatch(/const isUnplayable = isKnownUnplayable\(slot\) && !isNowPlaying;/);
  });

  it("the 'on tape' counter reads the same predicate", () => {
    const i = SRC.indexOf("const playabilityStats");
    expect(SRC.slice(i, i + 300)).toMatch(/slots\.filter\(isKnownUnplayable\)/);
  });

  it("the job's verdict is read only for a slot that names no night", () => {
    const body = predicate();
    const noNight = body.indexOf("if (!date) {");
    expect(noNight).toBeGreaterThan(-1);
    const verdict = body.indexOf("playability[slot.id]");
    expect(verdict).toBeGreaterThan(noNight);
    // Exactly one read of the job's table, inside that branch.
    expect(body.split("playability[").length - 1).toBe(1);
    expect(body.indexOf("}", verdict)).toBeLessThan(body.indexOf("resolvedArchives["));
  });
});
