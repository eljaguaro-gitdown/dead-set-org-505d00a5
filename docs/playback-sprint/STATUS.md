# Playback sprint — status

Resume file. A fresh session reads this and DECISIONS.md and continues.

## Where we are (2026-12-20)

**Live:** `3e4f9ba` (published 11:36 UTC). It keeps a tape-index answer that misses its 1.2 s budget and races it against the Archive lookup, instead of dropping it (#177). The iOS app gets this only with the next build after 35.

**Runner results, chromium-iphone, same seeded 60-tap sample** (success = night has a tape → sound ≤ 15 s; p90 is over taps that sounded):

| Run | When (UTC) | Build | Success | p90 | Floor p50 |
|---|---|---|---|---|---|
| 6 | 10:13 | 7ff2bb0 (old index code) | 37/52 | 5.84 s | 3.63 s |
| 7 | 10:52 | 999cb59 before / 28cef69 after | 37/52 → 36/52 | 5.91 → 5.78 s | 3.78 / 3.03 s |
| 9 | 11:54 | 999cb59 / live, interleaved B A B A | 50, 51 / 51, 52 of 52 | 5.85, 5.65 → 3.76, 3.55 s | 3.25–5.28 s |

Run 7's ~70% was the hour, not the build: the old build scored the same. Run 9, an hour later, put both builds near target. There the live code lost 1 tap of 104 against the old code's 3, and cut the p90 of sounded taps by about 2 s. The median of sounded taps was 0.3–0.4 s higher on the live code (1.99/1.67 s against 2.31/2.13 s), which is inside the run-to-run spread (the two old-build runs differ by 0.32 s).

**What still fails, from run 9's `net` lines** (run.mjs prints the index and Archive requests under every failed tap): five of the six failures share one shape. The tap's own index read stalled for 7–11 s while every index read around it answered in 0.2–0.3 s, and the Archive search was aborted at its 4 s cap in the same window, with nothing else completing between. The sixth, Playing in the Band 1995-07-09 on the live code, is a different case: its index read answered at 1.6 s but named no track, and the live lookup, after one metadata read aborted at 4 s, asked for the track at 7.67 s, just past the 7.6 s ceiling. In the five, both legs stalled together, so this looks like the runner's network rather than the app; a second index request would probably have stalled too. The old code loses such a tap at 5.2 s (`unreachable@lookup`). The live code waits for the late read and loses it at 7.0–7.6 s, or as `timeout@lookup` when the read takes longer than the 7.6 s ceiling. That ceiling case is the signature run 7 showed nine times on the after build.

**Bench practice learned today:**

- One before/after pair per job is not enough to call a regression. Two taps that "regressed on both engines" in run 7 were the same network stalls landing on different taps. Interleave two pairs (B A B A) and read the `net` lines before reasoning about code.
- GitHub's `paths` filter does not exclude a force-push. Restarting a `claude/**` branch from main started a full bench run (run 8, cancelled) although `ci-request.json` was byte-identical to the old tip.

## Where we were (2026-11-07, branch `claude/dead-set-playback-sprint-k87tl2`)

**How the gate is judged now** (owner decision, DECISIONS.md 2026-11-07):

- WebKit iPhone latency = the app's share over a bare-`<audio>` floor, p50 ≤ 300 ms and p90 ≤ 1.0 s.
- The absolute p50 ≤ 1.5 s / p90 ≤ 3.0 s are judged on `chromium-iphone`.
- Every other row is absolute on both profiles.
- Field confirmation happens after publish, over a rolling **30 days** since 2026-12-20 (was 7; DECISIONS.md).

**Where the bench runs:** `.github/workflows/tapebench.yml` on a GitHub runner. Edit `scripts/tapebench/ci-request.json` and push. Results are in the job log; the artifact host is unreachable from this sandbox. This sandbox's own egress is below Fast-4G, so local runs are for diagnosis only.

**Last runner results** (60-tap samples, build `5dbf402`, before the poster, Plan B timing, shim and proxy fixes):

| Profile | Success | p50 / p90 | Ack ≤ 300 ms | Silent > 8 s | Blocked | Plan B | Floor p50 / p90 | App's share p50 / p90 |
|---|---|---|---|---|---|---|---|---|
| chromium-desktop | 52/52 | 587 ms / 1.49 s | 59/59 | 0 | 0 | 6/6 | 451 / 776 ms | 118 / 440 ms |
| webkit-iphone | 31/52 | — | 59/59 | 24 | 15 | 3/6 | 4.53 / 8.12 s | 664 ms / 3.18 s |

**Fixed since then:**

- Poster prefetch goes index-first. It had filled the link for ~3 s.
- Named recordings get index rows (migration `20261107020000`).
- Plan B steps in at 7.6 s with the sure thing prefetched at 4 s. At 8.0 s every rescued tap had still counted as silent.
- The shim reports its activation window, so the 15 "blocked" were silent-pool blessings refused outside a gesture.
- The proxy drains its queue before closing a tunnel.

A local 20-tap check after these showed blocked 0, ack 20/20 and silent 2. The runner run on `7991bf4` (webkit-iphone + chromium-iphone) was requested at the time of writing.

**Open on WebKit:**

- Plan B tapes that start at 7.6 s and stay silent on WebKitGTK. Traced; the floor alone reaches 8 s at p90.
- WebKitGTK re-probes the file's end several times, one connection per probe. That is the instrument, not the app.

**Deploy order when the gate passes:**

1. Apply migration `20261107020000_tape_index_stored_recordings.sql` to production. It must come first, or index-tapes' new no_match rows violate the old constraint.
2. Ask the Lovable agent to deploy `index-tapes` and `admin-users`.
3. Verify the hourly refresh with a probe.
4. Publish the frontend.
5. Add the `web_releases` row.
6. Confirm `build_sha` in PostHog.

The first two tape-index migrations are already applied.

**Also fixed in passing:** `stamp-build-sha.yml` was invalid YAML (`'chore: stamp build'` unquoted inside `${{ }}`). It had never run, and on main it would never have stamped. It is quoted now, and `workflowsParse.test.ts` parses every workflow.

## Runs

Sandbox runs below the baseline are for diagnosis; the deciding runs are the runner's.

### Run `2026-11-07T0043-webkit-iphone-baseline-0383bf5`

webkit-iphone · build `baseline-0383bf5` · 2026-11-07T00:43:22.211Z · 27.29 min · 319 taps scored (0 bench errors, 16 blocked by the sandbox's network policy and not scored) · baseline: pre-sprint player (0383bf5 engine, live Archive lookups, 12 s caps), telemetry only

| Metric | Value | Target | |
|---|---|---|---|
| Play success (night has a tape → sound ≤ 15 s) | 0.3% (1/295) | ≥ 98% | fail |
| Tap-to-first-sound p50 (strict) | ∞ | ≤ 1.5 s | fail |
| Tap-to-first-sound p90 (strict) | ∞ | ≤ 3.0 s | fail |
| — over taps that sounded: p50 / p90 | 14.67 s / 14.67 s | | |
| Acknowledged within 300 ms | 0.0% (0/319) (p50 578 ms) | every tap | fail |
| Silent wait over 8 s | 98 taps | 0 | fail |
| Autoplay blocked / NotSupportedError | 252 taps | 0 | fail |
| No-tape nights covered by Plan B | 0.0% (0/22) | 100% | fail |
| Unknown-truth nights that sounded (matcher) | 0.0% (0/2) | report | |
| Production writes stubbed | 443 | (none reached production) | |

**Verdict:** targets not met

By surface (tape exists): songbook_spotlight 0/9, p90 ∞ · version_picker 0/124, p90 ∞ · landing_pick 0/39, p90 ∞ · setlist_poster 1/121, p90 ∞ · issue 0/2, p90 ∞

Failures on nights that have a tape:
- **autoplay_blocked@gesture** × 251: Althea 1979-08-04 (songbook_spotlight); Ripple 1989-09-27 (songbook_spotlight); Bird Song 1971-02-19 (songbook_spotlight); Bird Song 1995-06-30 (songbook_spotlight); Stella Blue 1995-07-06 (songbook_spotlight); Slipknot! 1974-06-20 (songbook_spotlight); …
- **no answer** × 27: The Other One 1995-07-08 (version_picker); Playing in the Band 1971-02-18 (version_picker); Scarlet Begonias 1974-03-23 (version_picker); Slipknot! 1974-06-20 (version_picker); Sugaree 1972-05-26 (version_picker); Shakedown Street 1979-10-25 (version_picker); …
- **uncertain@lookup** × 12: Scarlet Begonias  (setlist_poster); Stella Blue  (setlist_poster); Going Down the Road Feeling Bad  (setlist_poster); Eyes of the World  (setlist_poster); Uncle John's Band  (setlist_poster); El Paso  (setlist_poster); …
- **unreachable@lookup** × 4: Crazy Fingers 1975-02-28 (songbook_spotlight); Eyes of the World 1973-02-09 (songbook_spotlight); Stella Blue 1972-06-17 (songbook_spotlight); Ripple 1980-10-04 (setlist_poster)
