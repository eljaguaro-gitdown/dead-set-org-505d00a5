# App Store submission — current state

**Read this before doing anything toward the iOS submission.** It exists because
the submission's state does not live in this repo: most of it lives in App Store
Connect, Lovable Cloud, and the Supabase auth config, and a session that reads
only the repo will draw confident wrong conclusions. That happened repeatedly on
2026-09-17; the corrections are banked in `CLAUDE.md`.

**Last updated:** 2026-12-31 (build 36 uploaded, below). Before that: 2026-12-20 (build 35 uploaded after two refused runs), 2026-10-26 (builds 30–32; build 32 uploaded 05:35 UTC), and 2026-10-02/03.
**Build 27 was rejected a second time** (2026-09-30), under **5.1.1(v)** (account
deletion) and **1.2** (user-generated content). The fixes merged to `main` in PR
#79 (`93a894c`). Builds 29, 30, 31, 32, 35 and **36** have been uploaded since. **36 (2026-12-31) is the newest build and the same code as the live web (`ae737f7`); check 35's state in App Store Connect before choosing which to submit** (section below). 35 (2026-12-20) superseded 32 as the review candidate: same code as the live web (`999cb59`). Its gate (`/pre-release` on `7ff2bb0`, PASS WITH NOTES) found the App Review surfaces byte-identical to 32's.
Submission ID `f8593d8a-e9fc-4a91-a4b5-dabad5b63632`.

## 2026-12-31: build 36 uploaded

| Build | Run | Dispatched (UTC) | Ref / sha | State |
|---|---|---|---|---|
| **36** | run 35 (`53040431448`) | 21:22:31 | `main` @ `ae737f7`, **the same sha as the live web** (`web_releases`, 2026-12-29 08:39:08; the live bundle carries it) | `Upload succeeded` 21:26:21. The log shows `CURRENT_PROJECT_VERSION = 36`, `** ARCHIVE SUCCEEDED **` and `** EXPORT SUCCEEDED **`; the run concluded success 21:26:31. **Confirm 36 in App Store Connect.** Not submitted |

**Gate:** `/pre-release` on `ae737f7`, PASS WITH NOTES, no blocks. `npm ci`, `tsc -p tsconfig.app.json`,
`vitest` (excluding anonDraftRls; 1484 passed, no `Errors` line) and `vite build` all exit 0 on that sha.
Lovable sync: `latest_commit_sha` = `published_commit_sha` = `ae737f7`. `ios/`, `capacitor.config.ts`,
the lockfiles and `.github/` are unchanged since build 35's `999cb59`.

**What 36 carries beyond 35** (`999cb59..ae737f7`):
- **#177:** a tape-index answer that misses its 1.2 s budget is raced against the live Archive lookup
  instead of dropped. This is in `AudioPlayerContext`, so the app gets it.
- **#179:** a setlist row reads "no tape" only when the Archive answered that the night has none.
- **`0ea3df9`:** Lovable's platform commit (`types.ts`, `previewAuthStorage.ts`). On hostname
  `localhost`, which `capacitor://localhost` also has, the storage falls through to plain
  `localStorage`. Seen in emulation only, not on a device.
- #180 is docs and TapeBench only.

**Which build to submit is open.** This repo cannot see whether 35 was submitted or is in review.
Look in App Store Connect first. If 35 is not in review, 36 is the better candidate: it is the code
the web is serving.

**The gate's notes, none of them from this delta:**
1. **Signed in at 320pt the header overflows.** 10px over; with the My Setlists pill 54px over, and the
   hamburger (x=330–374) is entirely off-screen. That hamburger is the route to Delete Account
   (5.1.1(v)). `SiteHeader.tsx` is unchanged since build 35, so 35 has it too. No overflow at 375 or
   390. It reaches 320pt screens only (first-generation SE, Display Zoom). **Fixed after build 36**, on
   branch `claude/epic-rubin-2o00rl`, not yet on `main`: below 375px the wordmark and the My Setlists
   pill give way and the pill's link moves into the menu. `scripts/qa/header-matrix.cjs` measured 42
   of 80 combinations below 375px overflowing before and 0 after, with 375px and up unchanged.
   **Builds 35 and 36 still have the defect**; it reaches the app only in a build made after the
   fix merges.
2. **A public setlist is titled "AI Set: Bertha > Tennessee Jed"** (`080d4ff7-619c-428d-8b1f-6be963d19fd8`,
   created 2026-03-19, 0 plays). Confirmed in production. Rename or unpublish it before review.
3. **Email confirmation:** the auth settings report `mailer_autoconfirm: false`, while this doc says
   confirmation is off. Check which is right before a reviewer signs up with email.
4. One playback tap of about 18 in the gate's browser run logged `play_failed` (second tap on Bird
   Song, no sound in 20 s; the third took 16.6 s). That path made no index or Archive API call, so
   #177 was not involved. Cause not captured.

**On a device, on build 36:** sign in with Google and with Apple, force-quit and reopen (the session
should survive); play the same song twice; share a `/versions/:slug` page. None of these can be seen
from a browser.

## 2026-12-20: build 35 uploaded. Builds 33 and 34 do not exist

| Build | Run | Dispatched (UTC) | Ref / sha | State |
|---|---|---|---|---|
| 33 | run 32 (`50612185461`) | 10:15:31 | `main` @ `999cb59` | `ARCHIVE SUCCEEDED`, then `403 FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED`. **Never uploaded** |
| 34 | run 33 (`50612791541`) | 10:21:39 | `main` @ `999cb59` | The same 403. The owner had accepted the agreement minutes before, and it was not in effect yet. **Never uploaded** |
| **35** | run 34 (`50613244546`) | 10:26:20 | `main` @ `999cb59`, **the same sha as the live web** (`web_releases`, 10:12:36) | `Upload succeeded` 10:29:32. The log shows `CURRENT_PROJECT_VERSION = 35` and `** EXPORT SUCCEEDED **`. Carries everything in the table below, plus #176 (Share on `/versions/:slug` works in the app) and the tap telemetry. **Confirm 35 in App Store Connect.** Not submitted. **Supersedes 32 for submission** |

An accepted agreement can take a few minutes to come into effect. A refused upload uses no number
in App Store Connect, so the gaps are harmless. `BUILD_NUMBER_OFFSET` stays at 1.

The record of the first refusal, as written at the time:

Dispatched on `main` @ `999cb59` (the stamp of `1088b2e`, PR #176), after the web was published
from the same commit (`web_releases`, 10:12:36 UTC). Gate: `/pre-release` on `7ff2bb0`, which has the same tree as the merge,
PASS WITH NOTES. Its iOS check found the App Review 1.2 / 5.1.1(v) surfaces byte-identical to build 32.

Run 32 (`50612185461`) archived cleanly (`** ARCHIVE SUCCEEDED **`, `CURRENT_PROJECT_VERSION = 33`).
**App Store Connect then refused the export:** `403 FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED`,
"A required agreement is missing or has expired" (`** EXPORT FAILED **`). Nothing was uploaded,
so build number 33 was never used in App Store Connect. The build number follows `run_number`, so
the next dispatch (run 33) uploads **build 34**. Leave `BUILD_NUMBER_OFFSET` alone: a skipped number
is harmless, and changing the offset is how the build-40 near-miss happened (CLAUDE.md).

**Before re-dispatching:** the Apple account holder accepts the pending agreement in App Store
Connect (Business / Agreements) or at developer.apple.com/account. Only the Account Holder role can.
A re-run from the same `main` needs no new gate while `main` has no new app code.

Why it matters: build 32 (`6d98516`) is what TestFlight users have. Share on every `/versions/:slug`
page fails there with "Couldn't open the share sheet" (fixed in #176), and build 32 sends no
tap telemetry. Everything in the table below is still waiting for this build.

## Build 35 (planned as 33): what it carries (playback sprint, 2026-11-07). Uploaded 2026-12-20

The playback sprint (`docs/playback-sprint/`) changed the shared player, which Capacitor bundles,
so this build carries it. The web release carrying it has been live since 2026-11-07, and `main` now
also carries #176. The first attempt is recorded above.

What reaches the app, and how:

| Change | In the app? | Why |
|---|---|---|
| Tape index (`tape_index`, `src/lib/tapeIndex.ts`): no Archive search at tap time | Yes | It lives in `AudioPlayerContext`, which `NativeEngine` sits behind |
| Streams from the item's own server (`streamUrl`) | Yes | `toEngineTrack` hands `NativeEngine` the same url; AVPlayer streams it |
| 4 s request budget, 8 s night ceiling, raced variants | Yes | `src/lib/archiveOrg.ts` is shared |
| 8 s silence ceiling and Plan B (`planB.ts`, `PlanBCard`) | Yes | Context-level; it is driven by the tap telemetry, which native progress also feeds |
| Louder digging card and tap mark | Yes | Root-mounted React |
| Tap telemetry (`play_requested` / `play_first_sound` / `play_failed`) | Yes | Native progress ticks call `tapFirstSound` through `subscribeProgress` |
| iOS gesture fix (blessed `<audio>` pool) | **No, by design** | The app plays through AVQueuePlayer, which has no web autoplay rule. The pool is created but never used there |
| Preload error not treated as the current track's (`errorTrackIndex`) | **No** | GaplessEngine only. `NativeEngine`'s error event does not name the item (see the failover note in `AudioPlayerContext`) |
| Mirror failover (PR #138) | **No** | Unchanged: still GaplessEngine-only for the same reason |

Before dispatching this build, check that the web release carrying these is live (`web_releases`
and the live bundle, read in Safari: the `/admin` badge inside the app reports the app's own build)
and that the gate's PASS names the same sha. The App Review surfaces (report, block, delete,
terms) are untouched by the sprint.

## Builds 30–32 — 2026-10-26: start here

**What this update could not see.** App Store Connect is not visible from a repo
session. So whether build 29 or 30 was submitted, is in review, or was approved
after 2026-10-03 is **not known here**. The resubmission row further down
("Recording on build 29 … resubmit: Not done") has not been re-checked. **Open
App Store Connect before submitting anything.** Everything in this section comes
from the GitHub Actions run history and the repo. Each build number is read out
of its own run's log, not derived from a story about it (see CLAUDE.md).

| Build | Run | Dispatched (UTC) | Ref / sha | Carries | State |
|---|---|---|---|---|---|
| 29 | run 28 (`37159763930`) | 2026-10-03 22:50:07 | branch `release/build-29` @ `c9bcdbf` | The 1.2 / 5.1.1(v) fixes; same code as the web publish of that night | `Upload succeeded` 22:53:27. Submission status since: not recorded |
| 30 | run 29 (`37717128769`) | 2026-10-08 02:17:19 | `main` @ `dffd778` | `46e85d3` (PR #96: report and block on community Songbook issues; fan notes go through the house-rules filter). That is the web release recorded at 02:16:38 the same night, on gate 7 PASS WITH NOTES (`76ace26`, code-identical). Plus a Lovable `types.ts` regeneration only (`c016dc6`, `dffd778`) | `Upload succeeded` 02:20:49; the log shows `CURRENT_PROJECT_VERSION = 30`. Missing from this doc until now. Submission status: not recorded |
| 31 | run 30 (`40267931973`) | 2026-10-26 04:13:17 | `main` @ `a0531d2` (PR #128 merged on top of the web release `30b5f3f`) | Everything after build 30: PRs #97–#128 (list below). In the native app the Build Notes credits are hidden (#128) | `Upload succeeded` 04:16:00. The log shows `CURRENT_PROJECT_VERSION = 31` and `** EXPORT SUCCEEDED **`; the run concluded success 04:16:08. **Gated:** `/pre-release` run 3 (on `30b5f3f`, iOS blocked for review on 1.2), then a scoped run 4 on `a0531d2`, PASS WITH NOTES as the App Review / external-TestFlight candidate. **Confirm 31 in App Store Connect.** Not submitted |
| 32 | run 31 (`40274784745`) | 2026-10-26 05:32:40 | `main` @ `6d98516`, **the same sha as the live web** (published 05:32 UTC, recorded in `web_releases`) | Build 31 plus PR #131: one report per dead track (the gapless engine fired onError twice), an honest "if one turns up" promise for nights that may have no tape, the oops card stays on its page, a dead last track in a queue gets the card, and the hero's fallback toast no longer covers the suggestion | `Upload succeeded` 05:35:40. The log shows `CURRENT_PROJECT_VERSION = 32` and `** EXPORT SUCCEEDED **`; the run concluded success 05:35:45. **Gated:** `/pre-release` run 5 on `6d98516`, PASS WITH NOTES for both the web publish and this build as the App Review / external-TestFlight candidate. Native credit hiding (#128) re-verified in iOS emulation. **Confirm 32 in App Store Connect.** Not submitted. **Supersedes 31 for submission** |

**Build 31 carries, beyond build 30** (and build 32 carries all of it, plus #131 as in the table):
- **#125–#127, the "oops, that one won't play" flow.** A tapped song that will
  not play gets an apology and a tape known to play. The problem is filed. A
  signed-in fan is emailed when it is fixed and verified. The database side
  (`20261025020000`, `20261026020000`) is applied in production, and
  `send-transactional-email` is deployed with the two new templates. Only
  `20261027000000` (the cap fix) waits on gate run 3.
- **#117, #120, #121:** the home Songbook card (weekly rotation, first/last-night
  stubs) and its fixes. The player bar's "Couldn't reach the Archive" message is
  now readable.
- **#122:** first-time visitors are no longer reloaded when the service worker
  installs (web behaviour; the reload guard sits in `index.html`).
- **#123:** analytics events carry `build_sha`.
- **#98, #100, #108, #109, #113, #115, #116:** admin and email-pipeline work
  (who may send which email, internal-send header, admin checks). Not
  fan-facing.
- **#124:** test-only.

**Check before submitting build 32** (the same items held for 31):
1. **App Review 1.2 and the new credits: handled in 31.** Build Notes lists fans
   who said yes to credit for a fix (`community_fixes()`). The names pass the
   language filter, but the list has no report, hide or withdraw control, and
   the gate blocked an iOS review build on it. **PR #128 is merged and in build
   31.** Inside the native app (`isNativeApp()`) it hides the credits, the
   credit opt-in, and the "your name's on Build Notes" line. The web keeps
   them. Gate run 4 confirmed it in a native-mode emulation
   (`Capacitor.getPlatform()` = "ios"). A reviewer sees no fan names on Build
   Notes. The web (`30b5f3f`) and build 31 (`a0531d2`) differ only by #128,
   which is inert on the web.
2. **Privacy.** A playback report records the song and night and, for a
   signed-in fan, their user ID. `PrivacyInfo.xcprivacy` already declares
   Product Interaction, Customer Support and User ID, so no manifest change
   looks needed. Confirm the App Store Connect privacy label says the same.
3. **On a device (TestFlight is the place)**, from gate run 4:
   - "A tape we know plays" is recorded from the engine's progress, and
     `NativeEngine` errors should reach the oops report. Neither path has been
     seen on a device.
   - With no player bar, the oops card ends 12px above the screen bottom and
     overlaps a 34px home-indicator inset by about 22px. This is the same
     pattern as CrateDigging, already in builds 29 and 30.
4. **App Store Connect:** confirm which state builds 29 and 30 are in before
   choosing what to submit. This repo cannot see it.

---

*Below: the state as of 2026-10-03.*

## Rejection 2 — 2026-09-30 (the context for builds 29–31)

Reviewed on an **iPad Air 11-inch (M3)**, which shows the iPhone layout in
compatibility mode. **Read
[`review-response-1.2-5.1.1v.md`](review-response-1.2-5.1.1v.md)**; it holds the
diagnosis, the change list, the release order and the recording shot list.

The short version: unlike the 2.1 round, these findings were real.

- **5.1.1(v):** deletion existed but was buried under "Danger Zone" at the foot
  of Profile, and the reviewer did not find it. Now: Menu → **Delete Account**.
- **1.2:** Apple's checklist has five parts and build 27 met about one and a
  half: there was no filter, no agreement before sign-in (only a passive line
  *below* the buttons), and no way to block a setlist's curator. Blocking hid
  nothing but comments, never notified us, and nothing could remove content or
  ban anyone. **The reviewer notes claimed all of it**, including "the flag on
  any setlist", which was a 10px text link under the comments.
- **The one report filed during the 2.1 recording (2026-09-24) was still
  `open` six days later.** Reports now email the admins the moment they land.

**Status of each step** (full order in the playbook):

| Step | State |
|---|---|
| Code: filter, Terms gate, flag/block on setlists and profiles, block-hides-content RLS, report alerts, remove/ban queue, Delete Account in menu | **Merged** in PR #79 (`93a894c`). Lovable then regenerated `types.ts` (`a1fe3d8`, `2628b84`); `main` at `2628b84` typechecks with 0 errors |
| Migration `20260930120000_ugc_safety_pass.sql` applied to production | **Done 2026-10-01**, via `query_database`. Verified: the term list equals the repo's, `is_objectionable` gives correct results, 7 triggers and 2 RESTRICTIVE policies exist, and a signed-in user with no blocks still sees all 240 public setlists and 37 comments. The regex was proven in Postgres with a read-only query before any trigger was created. Re-verified 2026-10-02 with the same results. A `policyname like 'Blocked%'` query returns **3** rows, not 2: the two new RESTRICTIVE ones plus "Blocked senders cannot message blockers" from `20260807053501` |
| Edge functions `admin-users`, `delete-account`, `send-transactional-email` deployed | **Done 2026-10-01** by the Lovable agent; no code edits. `send-transactional-email` is **verified live**: it now knows `moderation-report`, returning 400 "recipient required" where the old code returned 404 "not found". `admin-users` and `delete-account` are **deploy-confirmed only**. A probe of `admin-users` with the vault service key returns 401 before reaching any new code, because that key does not match the function's env key, and nothing still uses that path. Opening the Moderation Queue as admin proves `admin-users`. 2026-10-02: `send-transactional-email` also rendered and delivered two real `moderation-report` emails during the end-to-end check below. 2026-10-03: **`admin-users` verified live** on dead-set.org: the new queue rendered a report with its text and author (action=reports), and Dismiss settled it (action=moderate). `delete-account` is still deploy-confirmed only |
| Web end-to-end check (report → email → queue; block → feed; filter) | **Database half passed 2026-10-02**, run in SQL as the demo account `deadset_review` against `grateful_jaguaro` (Lovable preview sign-in fails, so the UI could not be driven). Filter: a profane comment was rejected `23514 objectionable_content` and a clean one accepted, both rolled back. Report: filed, emailed (`moderation-report` **sent** 23:00:05 UTC). Block: the demo account's view of the admin's setlists went 147 → 0 and comments 34 → 0, a signed-out visitor still saw 147, and the block filed a profile report that emailed (**sent** 23:00:30). Both emails confirmed arrived in the admin inbox. Cleaned up: block deleted, both test reports dismissed, demo account back to zero blocks. **UI half still open**: the flag/block controls, and the new queue rendering through `admin-users`. It needs the new frontend, so do it on dead-set.org right after the publish. **UI report path verified on dead-set.org 2026-10-03:** a setlist report was filed from the live site at 21:17:51 UTC and its email `sent` at 21:17:54. It showed in the new queue ("Reg with 🌹" by `grateful_jaguaro`, reason "Accuracy check") and was dismissed at 21:19:20. The setlist was kept. Still to observe in the UI: block on real data, and a filtered word rejected in a comment |
| Settle the 2026-09-24 open report | **Done** 2026-10-02 22:54 UTC: dismissed by `grateful_jaguaro` from the live `/admin` queue (a test report on the admin account's own setlist; the setlist was kept). Zero open reports after |
| `/pre-release` gate, web publish | Gate run 1 on `2628b84`: BLOCK (dialog contrast, fixed in PR #81). Gate run 2 on `adea0d0`: PASS WITH NOTES; web published 2026-10-03 ~21:09 UTC. Its top note was the signed-in phone header pushing the menu off-screen. **Gate run 3 on `c9bcdbf` (PR #82, Songbook into the phone menu): PASS WITH NOTES**, 6 pass / 0 block. A control on `adea0d0` reproduced the defect (114/99/59px over at 375/390/430); `c9bcdbf` had 0 overflow across 168 combinations. **Web published 2026-10-03 ~21:51 UTC at `c9bcdbf`**, verified by bundle content (`index-DwGMhkCg.js`: no phone Songbook pill, Delete Account present; the admin chunk carries the queue fix) and recorded in `web_releases` 21:51:51. Item 3 (a real Google/Apple sign-in on a phone) is still NEEDS-VERIFICATION |
| Build 29 (run 28 + offset 1) | **Uploaded 2026-10-03 22:53:27 UTC** by run 28 (run id 37159763930), dispatched 22:50:07 from **branch `release/build-29` at `c9bcdbf`**, not `main`. The log ends `Upload succeeded` / `** EXPORT SUCCEEDED **`. **Confirm 29 in App Store Connect.** `c9bcdbf` is the commit gate run 3 passed and the web serves, so web and iOS ship the same code. `main` moved on with PR #83 (listening-guide FTP/LTP) and PR #84; gate run 4 on `bda8201` BLOCKED on #83 (cream-on-cream milestone cards; guest sign-in dropping guide recordings), fixed in the PR after #84. `release/build-29` is a release ref and will not merge |
| Recording on build 29; Notes → [`reviewer-notes-v3.txt`](reviewer-notes-v3.txt) (3719 chars); reply → [`review-reply-2026-09-30.txt`](review-reply-2026-09-30.txt) (2999 chars); resubmit | Not done |

**Build 28 is superseded for submission.** It predates every fix above. Build
29 carries everything 28 does.

---

*Below: the state as of 2026-09-25, kept for the record.*

Build 27 was under review after a Guideline 2.1 rejection on 2026-09-22 and a
resubmission on 2026-09-24.

**Build 28** — uploaded 2026-09-25 by run 27 (run id 36076388482) from `main`
at `9542efd`, dispatched 00:11:33 UTC, `Upload succeeded` 00:14:18, read out of
the run's own log rather than assumed from the green tick. Build number derived
as always: run_number 27 + `BUILD_NUMBER_OFFSET` 1; App Store Connect is the
confirming authority.

**The hold is lifted.** Build 28 is the first build since 27, and the reason
nothing was cut for four days was an App Clip that does not exist — see below.
It carries three things build 27 does not:

| Change | Why it matters |
|---|---|
| Collaborator links are `https://dead-set.org/join/…` (PR #62) | In build 27 they are `capacitor://localhost/join/…`, which **opens nothing for whoever receives it**. Verified on `main` at `src/hooks/useSetlist.ts:311` before dispatching |
| Landing-footer "Updated N times this week" counts the last seven days and hides when empty (PR #64) | Build 27 still reports April's number |
| The admin sync badge asks GitHub the right way round (PR #74) | The badge could not see shipping drift at all — it printed a green "nothing that ships" over six changed source files |

**Build 28 is not submitted.** Build 27 is in review and must resolve first.
Submit 28 after 27 is approved, or swap it in if Apple comes back again.

The resubmission carried: the reply from
[`review-reply-2.1.txt`](review-reply-2.1.txt) (3988 chars), a 5-minute screen
recording shot on a physical iPhone covering all nine required beats, and the
Notes field replaced wholesale with
[`reviewer-notes-v2.txt`](reviewer-notes-v2.txt) (3952 chars). **No new build**
— 27 was never the problem.

**Read the rejection before reacting to it.** Apple's own first line is that the
app "has been submitted by a developer account that has a limited App Review
history" and they "need additional information to better understand the app".
No defect, no crash, no policy finding, and nothing cited against the binary.
The "Prevent Common Issues" list at the foot of the message is boilerplate
attached to every 2.1 — it is not a list of findings against this app, and
reading it as one will send someone rebuilding things that were never wrong.

**No new build was required.** Build 27 was unchanged and still the right
binary. [`review-response-2.1.md`](review-response-2.1.md) holds the full
playbook, including the recording shot list, for the next time this happens.

**Three things learned in the doing, all of them about character limits and
file formats rather than the app:**

- **The App Review reply field is capped at 4000 too**, not just Notes. The
  first draft ran 5548 and App Store Connect refused it at -1548 — at the
  moment of pasting, after the recording was already shot.
- That -1548 is a free measurement: 4000 + 1548 = 5548, exactly the local count
  with LF newlines. **App Store Connect counts a newline as one character** and
  does not inflate to CRLF, so a locally counted field can be trusted exactly.
- **iOS screen recordings are `.mov`, which Apple does not accept** as a review
  attachment (.mp4, .avi and .zip are on the list; .mov is not). Export or
  convert before uploading, or zip it.

Apple asked for six things: a screen recording from a physical device, purpose
and audience, setup and access, external services, regional differences, and
evidence of rights to protected third-party material.

**The trap in the recording, which is worth more than the rest of it:** Apple
requires account deletion to be demonstrated. Recording that on
`eljaguaro+appreview@gmail.com` destroys the credentials the reviewer needs and
earns a second 2.1, this time on "Accessing the app". Create a throwaway
account on camera, use it throughout, and delete that one.

Three things the earlier submission did **not** settle, unchanged by the
rejection:

1. ~~**EU DSA trader status is still undeclared.**~~ **Declared 2026-09-24.**
   The recommendation was **non-trader**: Dead Set is free with no ads, no IAP
   and no subscriptions, and the only donate link points at archive.org rather
   than the developer, which matches Apple's own "unlikely to be a trader"
   test. Declaring trader instead publishes an address, phone and email
   publicly on the EU product page.

   **Declaring is not the same as being verified.** Apple validates the email
   and phone by two-factor, and a trader declaration also needs documentation
   uploaded and reviewed. Until the status reaches verified, the EU removal
   rule still applies. Check it shows as verified rather than pending before
   treating this as closed.
2. **Whether the release is manual.** If "Automatically release this version"
   was left selected, approval ships the app at whatever hour Apple approves it,
   with no chance to line up the web publish or the dispatch.
3. ~~**The published web IS behind `main`.**~~ **Corrected 2026-09-25.** That
   reading came from the admin badge on 2026-09-22 and was already stale: the
   web was published twice on 2026-09-23, from `2a94e45` and then `f89a90b`,
   each gated PASS WITH NOTES. `75b58fa`, `c19a1e7` and `c98ab43` are all
   ancestors of `f89a90b`, so the signup fixes, the consent-alert name and the
   chip rename **are live**. The remaining gap is `f89a90b..c4d0c6f` — the
   player and icon work of 09-24/25 — which is routine rather than urgent.

Paths beginning `claude/` below are docs in the **Dead Set Claude project**, not
files in this repo — don't go looking for them on disk. Everything else is
repo-relative.
**Update this file whenever submission state changes.** A stale version of this
doc is worse than no doc, because it will be believed.

---

## Where things stand

| | |
|---|---|
| App Store Connect | Record exists — **Apple ID 6799269210**, "Dead Set: Wake Now Discover", iOS App 1.0 at *Prepare for Submission* |
| Builds | **26 uploaded.** Builds 1–19 are from 2026-08-07 to 2026-08-21; builds 21–27 on 2026-09-17 to 09-21. **Build 26 was uploaded 2026-09-21 by run 25, from `main` at `edb7d5c`,** and was the candidate until **build 27** (run 26, `main` at `0353397`), three hours later, **which is what was submitted, rejected under 2.1, and resubmitted unchanged**. Build 23's OAuth is broken |
| Build pipeline | Works, and it is CI. **Every build came from `ios-testflight.yml`** |
| CI workflow | `.github/workflows/ios-testflight.yml`, `workflow_dispatch`, **run 26 times, every run succeeded**, 2026-08-07 to 2026-09-21 |
| Code | PR #35's submission-blocking fixes are on `main`; build 22 adds 43 further commits |

**Builds 1–19 all predate the fixes — do not submit any of them.** Build 19 still
renders Steal Your Face in the header and still has the broken native auth
redirect. Submitting it would ship the IP exposure that PR #35 removed, and
screenshots taken from it would put a Grateful Dead Productions mark on the
store page.

**Build 27 was submitted — it is the build under review.** Recorded 2026-09-23
from Jay; the submission date and review status live in App Store Connect and
are not copied here. Any resubmission is a new build, not an edit to this one.

**There is no App Clip, none was submitted, and none is planned. The hold on
build 28 rested on a misreading and should be lifted.**

The phrase entered this doc as "Resubmission planned, with an App Clip". It
came from a collision between two meanings of the same words. Jay recorded the
screen recording Apple requested under guideline 2.1 as
`Dead_Set_Submission_App_Clip.mp4` — *a clip of the app* — and that is what was
submitted, correctly. Apple's **App Clip** is a separate installable mini-app
with its own Xcode target and bundle id. They are unrelated.

Checked 2026-09-25, and the answer is not close:

- `ios/App/App.xcodeproj/project.pbxproj` — zero App Clip references, and
  exactly one target, `App`
- no `*.entitlements` file anywhere under `ios/`
- `.github/workflows/ios-testflight.yml` — zero mentions of a clip
- App Store Connect shows build 27 as **HAS APP CLIP: NO**

An App Clip cannot be submitted without a target that builds one, so none was.
**Build 28 has been held since 2026-09-21 for an artifact that does not exist**,
and that hold is blocking the collaborator-link fix below from reaching any
build. Cut build 28 when convenient.

The standing recommendation against building one is unchanged: Capacitor cannot
produce an App Clip, so it would mean a second native implementation of the
highest-traffic surface, and the prerequisite `apple-app-site-association` file
does not exist either. Universal Links is the cheaper version of the same idea
and is the queued work.

**On `main` since build 27, not yet in any build** (as of `f89a90b`,
2026-09-23). Build 28 was deliberately held for the resubmission, so no run
has been dispatched since run 26. The resubmission build will carry:

- The builder's collaborator link is `https://dead-set.org/join/…` (PR #62).
  In build 27 it is `capacitor://localhost/join/…`, which opens nothing for
  whoever receives it — do not share collaborator links from build 27.
- The landing-footer "Updated N times this week" badge counts the last seven
  days and hides when empty (PR #64). Build 27 still says "Updated 2 times
  this week", from April's notes.
- `vite.config.ts` reads the build sha from `.git` when git is unavailable
  (PR #63) — build tooling, no user-visible change.

The web was published from `2a94e45` and then `f89a90b` on 2026-09-23, each
gated PASS WITH NOTES, so the web is ahead of build 27 by exactly these.

**Build 27** — uploaded 2026-09-21 by run 26 (run id 35573327254) from `main`
at `0353397` (PR #61), dispatched 07:30:59 UTC, finished 07:34:06. Build number
derived as always: run_number 26 + offset 1; App Store Connect confirms. It went
unrecorded here until 2026-09-23, and in that gap it was misnumbered "build 26"
in conversation — the run number, not the build number. Read the arithmetic,
not the run.

It is build 26 plus:

| Change | Why it matters for submission |
|---|---|
| `CFBundleName` is "Dead Set" (was `$(PRODUCT_NAME)` → "App") | The native sign-in consent alert read **"App" Wants to Use "…supabase.co" to Sign In**. Now it names the app. The supabase.co half needs a custom auth domain and is not fixed |
| Signup/sign-in errors mapped to plain guidance (`src/lib/authErrors.ts`) | Breached-password, already-registered and bad-credential failures no longer show a raw Supabase string |
| Auth funnel events POST with `keepalive` | `oauth_redirect_started` was dropped as the page navigated away |

**Gate:** `qa-release` ran against `0353397` on 2026-09-23 and returned **PASS
WITH NOTES** — the first verdict since build 22 that names the commit a build
was cut from. Its NEEDS-VERIFICATION items were live OAuth and a live share
render, which that sandbox could not reach; nothing blocked. The web was
published from the same commit the same day, so web and build 27 matched.

---

**Build 26** (superseded by 27, not submitted). Uploaded
2026-09-21 by run 25 (run id 35561559583) from `main` at `edb7d5c`, `Upload
succeeded` at 04:37:21 UTC. Build number derived as always: run_number 25 +
offset 1; App Store Connect is the confirming authority.

**It is the first build on which every submission claim is simultaneously
true**, which is why earlier builds should not be substituted for it:

| Claim | True since |
|---|---|
| Cosmic Charlie, no Steal Your Face | build 21 |
| Native deep link handles password reset | build 21 |
| Google and Apple sign-in in the app | build 24 |
| Share-poster caption clears AA contrast | build 25 |
| Privacy manifest declares Analytics on Email and Name | **build 26** |
| No phantom `PerformanceData` on the privacy label | **build 26** |
| No cannabis strain names in the vibe chips | build 26 |
| Sign-in consent alert names "Dead Set", not "App" | **build 27** |
| Signup failures get an actionable message | **build 27** |
| OAuth start event actually reaches `auth_events` | **build 27** |

Every row holds for build 27, the submitted build. Answer the age-rating and
App Privacy questionnaires against **build 26 or later**. Against build 25 the strain labels are still present and the
manifest still understates what PostHog receives.

The version-record fields — Age Ratings, Content Rights, App Review
Information, pricing, screenshots — attach to version 1.0, not to a build.
Swapping the selected build from 26 to 27 does not reset any of them.

---

**Build 25** (the previous candidate). Uploaded 2026-09-21 by run
24 (run id 35551481149) from **`main`** at `df1497e`, `Upload succeeded` at
01:40:53 UTC. The first build since 22 cut from `main` rather than a branch, so
"the newest build is `main`" is true again. It is build 24 plus the share-poster
caption contrast fix and the two admin-dashboard fixes (PRs #55 and #56).

**Google and Apple sign-in are both confirmed working on device.** Google on
build 24; **Apple confirmed separately on build 26, 2026-09-21 06:06 UTC** —
`auth.identities` shows the `apple` provider signing in at that moment, so
guideline 4.8 rests on a completed round trip rather than on a reading of the
code. The two had only ever been confirmed together before, which left open
the one thing no static check could close: whether the Apple provider was
actually enabled in Lovable Cloud. It is.

**Gate status, stated plainly:** `qa-release` last ran against `3bcde32`
(build 22), returning PASS WITH NOTES. Builds 23, 24 and 25 were dispatched on
Jay's direct instruction without re-running it. Every change since went through
a PR with CI green (typecheck, tests, build), so this is not an unreviewed
build — but `CLAUDE.md` calls that gate mandatory before an App Store build,
and **it should be run against whatever sha is actually submitted**, so the
verdict names the shipping commit.

**TestFlight distribution note:** `ITSAppUsesNonExemptEncryption` is `false` in
`Info.plist`, so no export-compliance question blocks a build from reaching
testers once it finishes processing. Internal testers need an App Store Connect
account (Users and Access) and get builds with no review; external testers need
**Beta App Review**, which requires the demo account in item 3 below — so that
item gates beta testing, not just submission.

---

**Build 24** (the previous candidate). Uploaded 2026-09-20 by run
23 (run id 35538389237) from `d9aa820`, `Upload succeeded` at 21:23:13 UTC. It
is build 23 plus the one line that makes the OAuth plugin exist at runtime.

**Build 23 is superseded and its OAuth is broken** — details below. Uploaded by
run 22 (run id 35537759220) from `b4cfc2f` on
`claude/ios-testflight-build-update-13rsaa` — **not from `main`**, so merge
that branch before anyone reasons about `main` as the shipping code. Log ends
`Upload succeeded` / `** EXPORT SUCCEEDED **` at 21:11:10 UTC. Build number
derived the same way as below: run_number 22 + offset 1.

**What build 23 adds over 22: Google and Apple sign-in work inside the iOS
app.** They were hidden on native because Google refuses OAuth in an embedded
web view; the app now runs the flow through `ASWebAuthenticationSession`
(`ios/App/App/WebAuthPlugin.swift` + `src/lib/oauthSignIn.ts`). **Guideline 4.8
now applies** — Google and Apple must both be offered, and both are.

**Build 23's OAuth does not work — do not test or submit it for that.** The
buttons render, and tapping one raises `"WebAuth" plugin is not implemented on
ios`. The Swift compiled fine and was in the target; it was never *registered*.
App-embedded Capacitor plugins are not auto-discovered — they must be added to
`bridge?.registerPluginInstance(...)` in
[`MainViewController.swift`](../../ios/App/App/MainViewController.swift), whose
own comment says so. `WebAuthPlugin` was missing from that list.

Nothing in CI can catch this, which is the point worth keeping: a plugin
missing from the registration list compiles, archives, uploads and installs,
and fails only when a finger touches the button. A plugin missing from
`project.pbxproj` fails the same way — an unreferenced source is skipped
silently. Both listings are now asserted by
[`nativePluginsRegistered.test.ts`](../../src/lib/__tests__/nativePluginsRegistered.test.ts),
which was confirmed to fail when the registration line is removed. **Any new
`*Plugin.swift` needs both listings, and that test is what remembers.**

---

**Build 22** (the previous candidate) remains valid. Uploaded 2026-09-20 by run 21
of the CI workflow (run id 35535662846), from `main` at `3bcde32` — the same sha
the QA gate graded. The run's own log ends `Upload succeeded.` / `Uploaded App` /
`** EXPORT SUCCEEDED **` at 20:31:14 UTC.

**The build number 22 is derived, not read off a log.** `run_number` was 21
(GitHub API) and `BUILD_NUMBER_OFFSET` is 1 in the workflow file at the sha that
was checked out, so the archive step computed 22. The step's log echo shows
`$(( 21 + ${BUILD_NUMBER_OFFSET} ))` unevaluated, so the literal string "22"
appears nowhere in the run log — **App Store Connect is the confirming
authority.** Check it there, and expect a creation time of roughly 20:31 UTC
(build creation lands one workflow-duration, 3 min here, after the run start).
While a build is Processing, ASC shows a placeholder tile instead of the app
icon; that is not a missing asset.

Build 21 (2026-09-17, from `23cc133`) remains valid and submittable — it is
simply older. Build 22 carries everything in it plus 43 commits.

**What build 22 adds over build 21:** PostHog instrumentation (genuinely
initialized now, with session replay, autocapture, heatmaps and surveys
explicitly disabled), guest-funnel events, the "Play the N sleepers" button fix,
a share-metric correction (CTA clicks no longer counted as shares), Songbook
Issue 002, era-aware liner notes, the `encodeArchiveNotes` dedupe, and a
typecheck/lockfile cleanup. **Nothing under `ios/` or `capacitor.config.ts`
changed**, so the native shell is byte-for-byte the build-21 configuration.

**Gate status:** `qa-release` returned **PASS WITH NOTES** on `3bcde32` — no
blocks, 8 items passed, 3 unobservable in a sandbox with no browser and no
egress (on-device email confirmation, `/setlist/:id` for a logged-out viewer,
live PostHog delivery). Those three are exactly what this TestFlight build
exists to let a real device settle.

The ASC timestamps also settle where the earlier builds came from. Each build's
creation time is one workflow-duration after its run started: run 18 (Aug 9
3:40 PM local) → build 18 at 3:43 PM, run 19 (Aug 21 2:49 AM) → build 19 at
2:53 AM, run 20 (Sep 17 4:52 PM) → build 21 at 4:55 PM. The icons agree too:
builds 13–17 carry the old mark, 18 onward the Cosmic Charlie icon that landed
Aug 9, the day build 18 was created.

## What PR #35 fixed

1. **Retired Steal Your Face.** The exact mark was rendered in 8 components via
   `StealYourFace.tsx`. Now `CharlieMark.tsx` renders Matt Leunig's Cosmic
   Charlie. Guideline 4.1(c); Rhino actively enforces this mark.
2. **Gapless player can fail visibly.** `GlobalAudioPlayer` routes to
   `GaplessPlayerBar` on iOS, so `AudioPlayer.tsx` never mounts and all its
   recovery code was dead. `transport` now carries `error`/`retry`, with
   resolution and stall watchdogs.
3. **Native auth completes.** Redirects were `window.location.origin` =
   `capacitor://localhost`. Now `authRedirectTo()` + the `org.deadset.app`
   scheme + `DeepLinkPlugin.swift`.
4. **Stream-only Archive items honored.** `archiveOrg.ts` now reads
   `access-restricted-item` / `stream_only` and never requests a restricted
   lossless original. 12s `AbortController` on every archive.org fetch.
5. **Telemetry.** Listen clock no longer freezes on tab hide; presence no longer
   ghosts. See `claude/deadset_play_telemetry_finding.md` (Claude project).
6. **Non-affiliation disclaimer** in footer, About, store description, reviewer
   notes. `ads.txt` deleted. Privacy manifest reconciled with the policy and the
   ASC questionnaire.
7. **Charlie at mark sizes.** The illustration is ~20% mandala border, which
   destroys him below 88px. `src/lib/charlieArt.ts` picks a face crop under that
   threshold.

## What is left, in dependency order

1. ~~**Run the CI workflow.**~~ **Done twice** — run 20 → build 21
   (2026-09-17), run 21 → build 22 (2026-09-20), both `Upload succeeded`.
   The offset fix **is now merged to `main`** (verified: `BUILD_NUMBER_OFFSET: 1`
   on `origin/main`), so this doc's former warning that it was stranded on
   `claude/wonderful-hawking-qav0uh` (PR #36) is obsolete — a dispatch from
   `main` is safe. The offset was briefly 20, on the mistaken belief that Xcode
   had uploaded builds 1–19 and this workflow had never run; that would have
   uploaded build 40. See `CLAUDE.md`.
2. **Screenshots** — iPhone **6.5"** only (1242x2688, 2688x1242, 1284x2778,
   2778x1284). ASC uses only the first three on the install sheet. Must come
   from build 21 or later so Cosmic Charlie appears, not Steal Your Face;
   prefer **build 24**, the newest. ~~One caveat if the share poster is among
   them: the version-note caption is under AA.~~ **Fixed** — the caption is
   `hsl(28 20% 39%)`, 4.59:1, and every hand-written text colour on the poster
   now clears AA against the paper it sits on.

   *Correction worth keeping:* this entry first recorded that caption as
   **4.18:1 on `#0a0a0a`**. Both halves were wrong. The text does not sit on
   the app's near-black page background — it sits inside `.jcard-paper`, the
   cream J-card, `hsl(42 40% 88%)`. Measured against the right background the
   real figure was **3.79:1**: a worse failure than the one reported, arrived
   at by taking a claim about the background on trust and only checking the
   colour. A contrast ratio is a property of a pair, and
   [`posterContrast.test.ts`](../../src/lib/__tests__/posterContrast.test.ts)
   now reads the background out of `index.css` rather than restating it.
3. ~~**Demo account**~~ **Done 2026-09-21.** `eljaguaro+appreview@gmail.com`
   exists, email provider, signs in, handle `deadset_review`. The password is
   NOT recorded in this repo — it goes straight into App Store Connect (item 7).
   Give the reviewer **email credentials** regardless of what else the sign-in
   screen offers: a reviewer cannot be asked to own a Google or Apple account.
   Missing credentials is a near-automatic 2.1 rejection.

   **Correction, because this doc had it wrong:** it said to "create AND
   confirm" the account, and called build 21 "the first build where native
   email confirmation works". **Email confirmation is switched off for this
   project.** The account was created and confirmed 27 milliseconds apart, and
   29 of 30 email signups since March were auto-confirmed the same way. There
   is no confirmation email and nothing to click.

   The code claim was not wrong, only irrelevant: `authRedirectTo()` +
   `DeepLinkPlugin.swift` do work, and **password reset still depends on
   them** — that is the flow to test on device if you want the deep link
   exercised, not signup. Worth knowing separately: with confirmations off,
   anyone can register with an address they do not own. That is a product
   choice, not a submission blocker.

   **Changed after build 22:** Google and Apple sign-in now work inside the
   iOS app, via `ASWebAuthenticationSession` (`ios/App/App/WebAuthPlugin.swift`
   + `src/lib/oauthSignIn.ts`). They were hidden before because Google refuses
   OAuth in an embedded web view and a WKWebView redirect cannot round-trip
   back. Two consequences for the submission:
   - **Guideline 4.8 now applies.** Offering Google means Sign in with Apple
     must be offered too — it is, on the same screen. Do not ship a build that
     offers one without the other.
   - **Supabase allow-list: already done, verified 2026-09-20.** Lovable →
     project → Cloud → Users → Auth settings → Redirect URLs holds BOTH
     `org.deadset.app://auth-callback` and `org.deadset.app://auth-callback**`
     (12 of 50 entries used; Site URL is `https://www.dead-set.org/`). The
     wildcard entry is what covers a callback carrying a query string, so the
     password-reset deep link (`?next=%2Freset-password`) is allow-listed too.
     OAuth still sends the bare callback — `signInWithProvider` passes no
     `next`, because `smartRedirect` already handles where to land — but that
     is now a simplicity choice, not a constraint the allow-list imposes.
     Nothing changes on the Google or Apple developer console side: those
     still redirect to Supabase's own `/auth/v1/callback`.
4. **Description** — paste from `metadata.md`; the field was still empty as of
   2026-09-17. Subtitle goes under **App Information**, not the version page.
5. **Age Rating** — under **App Information** (not "Ratings and Reviews", which
   is customer reviews). See the open decision below.
6. **App Privacy** — Privacy Policy URL lives here, not on the version page.
   Declare Product Interaction *linked*, Device ID *linked*, neither tracking.
   ~~**Needs a reconciliation pass before submission (new with build 22).**~~
   **Done 2026-09-21** — but **not yet in a build**: `PrivacyInfo.xcprivacy` is
   a bundled resource, so the corrected manifest reaches Apple only in a
   TestFlight build cut after this commit. Build 25 and earlier carry the old
   one. Cut a build before submitting, or the manifest Apple reads is the wrong
   one.

   What was wrong, kept for the record: a third-party analytics SDK genuinely
   ships inside the bundle — `posthog-js` is in `dist/` and `.init()`s inside
   the WKWebView, sending events straight to `VITE_PUBLIC_POSTHOG_HOST` rather
   than through Supabase. Three consequences, all now fixed:
   - `PrivacyInfo.xcprivacy`'s header comment still claims "No third-party
     analytics, attribution, or tracking SDKs are bundled" and "All backend
     calls hit our own backend" — both now false.
   - `identifyUser()` (`src/hooks/useAuth.ts`) sends **email address and display
     name** to PostHog, but those two `NSPrivacyCollectedDataType` entries list
     only AppFunctionality/Authentication purposes. The Analytics purpose is
     missing — an undercount, not just stale prose.
   - `NSPrivacyTracking=false` / empty `NSPrivacyTrackingDomains` still look
     defensible: this is first-party product analytics, not cross-app ad
     tracking under ATT, and replay/autocapture/heatmaps/surveys are explicitly
     off in `src/lib/posthog.ts`.
   Fixed: the manifest header no longer claims no third-party analytics is
   bundled, Email Address and Name carry the Analytics purpose, and
   `metadata.md`'s App Privacy section now names PostHog as a processor and
   says which fields reach it. A manifest that disagrees with the ASC
   questionnaire is a known rejection trigger, so **answer the questionnaire
   from `metadata.md`, not from memory**.
   (Correcting a stale claim in the other direction: the comment in
   `src/lib/posthog.ts` says the manifest "does not declare ProductInteraction".
   It does — linked, for AppFunctionality+Analytics.)
7. **App Review** — demo credentials + paste `reviewer-notes.md`.
8. **Pricing and Availability** → Free.

## Decisions taken

- **Steal Your Face → Cosmic Charlie** (Jay, 2026-09-17). The 60s spin was
  dropped: a rotating portrait reads as a bug where a rotating disc read as a
  record. Reversible.
- **Deep links use a hand-written Swift plugin, not `@capacitor/app`** — see
  `claude/deadset_native_deeplink_decision.md` (Claude project). Driven by the
  bun.lock
  constraint below, not by preference.
- **Lovable's security findings are triaged, not auto-fixed** — see
  `claude/deadset_security_findings_triage.md` (Claude project). Do **not** use
  "Try to fix all":
  the Critical's obvious fix breaks anonymous play telemetry.

## The published web is behind `main` — confirmed 2026-09-22

**Answered by the badge, not by inference.** `/admin` on a phone reports:

```
APP CODE IN SYNC            <- wrong, see below
THIS BUILD    5387c6c       built 1d ago
GITHUB MAIN   0353397       pushed 1d ago
main is 11 commits ahead - nothing that ships
```

The deployed build is **`5387c6c`**. `main` is `0353397`. Six of the eleven
intervening commits are source files — `src/lib/authFunnel.ts`,
`src/lib/authErrors.ts`, `src/pages/Auth.tsx`, `src/components/AuthModal.tsx`,
`src/components/CosmicCharlieDialog.tsx` and the two test files. So `75b58fa`
is **not** live, and neither is the strain-chip rename.

Two earlier attempts to establish this by inference — Lovable's
`latest_commit_sha` (which describes the project's code, not the deployment)
and the shape of `auth_events` rows — both pointed the right way and neither
could prove it. The badge answered it in one page load. That is now a banked
correction in `CLAUDE.md`.

**The badge was also lying, and had always been lying.** "nothing that ships"
over six changed source files was not bad luck: GitHub's compare `files` is the
diff from the merge base to HEAD, and the badge asked
`compare/main...{buildSha}`, which puts the build at HEAD. A build that is
behind is an ancestor of `main`, so the merge base IS the build and `files`
comes back empty — making `appFiles` empty and `docsOnly` structurally true for
every behind build that has ever existed. The one state the badge exists to
catch was the one state it could not see.

Fixed in `cfcf99e`: the call is now `compare/{buildSha}...{branch}`, with
status and counts inverted to stay build-relative, and `docsOnly` claimable
only when status is `behind` — for an ahead or diverged build an empty `files`
means "cannot see", not "nothing changed". The tests had passed throughout
because they used the old direction AND populated `files` on a behind response,
a shape the API cannot emit; every fixture is now real and the 2026-09-22 state
is a named regression test.

**So the badge fix is itself only on `main`.** Until the web is published, the
instrument stays blind. Publishing needs a current PASS from `qa-release`
(`/pre-release`), and that gate cannot pass from an environment without browser
reachability — the 2026-09-22 run returned BLOCK for exactly that reason, with
no code defects found: `npm ci` clean, `tsc` 0 errors on both projects, 181/188
tests passing (the 7 are `anonDraftRls.test.ts` needing Supabase egress).

If it is behind, publishing requires a current PASS from `qa-release` first
(`/pre-release`). That gate is not waivable for a "small" publish.


## Decisions still open (Jay)

- ~~**Age rating.**~~ **Decided 2026-09-21 (Jay): renamed, not accepted.** The
  three strain-named chips are now Late Night, Daytime Show and Day Into Night.
  The chip **ids** are unchanged (`indica`/`sativa`/`hybrid`)
  because they are persisted to `vibe_ids` and never rendered; renaming them
  would orphan existing rows for no user-visible gain.

  **Correction, 2026-09-21: the drug-reference answer is not "none".** This
  doc and the advice given from it both said to answer NONE once the chips
  were renamed. Grepping the copy afterwards found three first-party
  references that have nothing to do with the chips and still ship in build
  27: the hero line "found, inhaled, and passed on"
  (`src/components/landing/HeroSection.tsx:893`, also `public/podcast.html:169`),
  the era name "The Acid Years" (`src/components/ShowPlate.tsx:5`), and
  "Acid Tests" in the era blurb (`src/components/EraTooltip.tsx:13`). The
  honest answer to *Alcohol, Tobacco, or Drug Use or References* is
  **INFREQUENT**, which is expected to move the rating off 13+. The hero line
  is visible in the App Store screenshots, so the questionnaire and the
  submitted artwork have to agree. Not recommended: cutting the copy to win
  the lower band — the Acid Tests are a documented 1965–66 event series and
  the era name is accurate.

  Profanity NONE and Horror/Fear NONE both hold. The only profanity-adjacent
  hit anywhere is the song title "Hell in a Bucket" in `EraTooltip.tsx`.
- **Diagnostics declarations.** `PrivacyInfo.xcprivacy` declares CrashData and
  PerformanceData. **This changed with build 22:** PostHog's exception capture
  is deliberately left ON (`src/lib/posthog.ts` explains why — it reports errors,
  not behaviour), so CrashData is no longer a declaration for data never
  collected. PerformanceData still is. The open question narrows to whether to
  drop the PerformanceData entry.
- **`EraArt.tsx` motifs.** It draws hand-line `syf` and `bolt` shapes. Much
  weaker exposure than the exact logo, and `DESIGN.md` governs that system.
- **Counsel questions** — the "Dead Set" name (a 1981 GD album title), whether
  the band's revocable taping forbearance covers an app with accounts, and
  whether to approach Rhino at all.

## Not done, deliberately

- **Taper / source / lineage per recording.** Nothing in `src/` reads those
  fields. This is the strongest affirmative argument under guideline 5.2 and the
  thing Relisten does that Dead Set does not. Worth building; not a blocker.
- **Edge-function rate limiting.** Nine analytics tables accept anonymous
  INSERTs with no `WITH CHECK`, and the repo is public, so the schema is public.
  A data-integrity problem, not a disclosure one.

## Precedent worth keeping in the reviewer notes

Relisten (App Store ID 715886886, on the store since 2014), Live Music Archive,
and Attics all stream Grateful Dead from the LMA and name the band in their
listings. **None of them uses a Grateful Dead logo.** That was the distinction
that mattered, and it is why item 1 above was a blocker.
