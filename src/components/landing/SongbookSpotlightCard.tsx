import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import { findRecordingForDate, type ArchiveResult } from "@/lib/archiveOrg";
import { trackCtaClick } from "@/lib/trackCtaClick";
import { captureEvent } from "@/lib/posthog";
import { unlockAudioInGesture } from "@/lib/player/gestureUnlock";
import { findNight } from "@/lib/tapeIndex";
import { beginTap } from "@/lib/player/tapTelemetry";
import {
  preferredEnd,
  spotlightSlot,
  spotlightSlotId,
  type End,
  type SongbookSpotlight,
} from "@/lib/songbookSpotlight";

/**
 * This week's Songbook song: the first thing under the home page headline.
 *
 * One job, a tape playing in one tap. It names the song, the night and the
 * room, and the button is as wide as the card. The lifespan, the headline and
 * the sleeper count it used to carry live on the issue itself, one tap away on
 * the song's name (docs/releases/2027-01-02-play-first-home.md).
 *
 * Mount it with `key={spotlight.slug}`. The night it offers is chosen once per
 * song and may move to the other end after an Archive check (see below). A new
 * song is a new card.
 */

const NoteIcon = ({ playing }: { playing: boolean }) =>
  playing ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.14v13.72c0 .79.87 1.27 1.54.85l10.79-6.86a1 1 0 0 0 0-1.7L9.54 4.29A1 1 0 0 0 8 5.14z" />
    </svg>
  );

const CARD_STYLES = `
  .sb-spot {
    --sb-paper: #f4ecd6;
    --sb-ink: #2a2118;          /* 13.4:1 on paper */
    --sb-maroon: #4a0404;       /* 13.6:1 */

    position: relative;
    width: 100%;
    max-width: 440px;
    margin: 20px auto 0;
    padding: 18px;
    text-align: left;
    color: var(--sb-ink);
    border: 1px solid #d8c89e;
    border-radius: 8px;
    background: var(--sb-paper);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
  }
  @media (min-width: 640px) { .sb-spot { padding: 24px; margin-top: 28px; } }

  .sb-spot__eyebrow {
    font-family: 'Special Elite', 'Courier Prime', monospace;
    font-size: 13px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    margin: 0;
  }
  .sb-spot__title {
    font-family: 'Sancreek', 'Playfair Display', Georgia, serif;
    font-weight: 400;
    font-size: clamp(30px, 8.6vw, 40px);
    line-height: 1.1;
    color: var(--sb-maroon);
    margin: 4px 0 2px;
  }
  .sb-spot__title a {
    display: inline-flex; align-items: center;
    min-height: 44px;
    color: inherit;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-decoration-color: rgba(74, 4, 4, 0.35);
    text-underline-offset: 5px;
  }
  .sb-spot__title a:hover { text-decoration-color: currentColor; }
  .sb-spot__title a:focus-visible { outline: 2px solid var(--sb-maroon); outline-offset: 2px; }
  /* Two lines held from the start: the room can arrive late, with the tape. */
  .sb-spot__night {
    font-family: 'Special Elite', 'Courier Prime', monospace;
    font-size: 16px;
    line-height: 1.5;
    min-height: 3em;
    margin: 0;
  }
  .sb-spot__night span { display: block; }

  .sb-play {
    display: flex; align-items: center; justify-content: center; gap: 10px;
    width: 100%;
    min-height: 60px;
    margin-top: 14px;
    padding: 0 16px;
    border: 0;
    border-radius: 8px;
    background: linear-gradient(135deg, #d4af37, #f3e5ab 45%, #c99a26);
    color: #2a1a04;             /* 7:1 or better across the gradient */
    font-family: 'DM Sans', system-ui, sans-serif;
    font-size: 19px;
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
    transition: filter 0.15s ease, transform 0.05s ease;
  }
  .sb-play svg { width: 22px; height: 22px; flex-shrink: 0; }
  .sb-play:hover { filter: brightness(1.05); }
  .sb-play:active { transform: translateY(1px); }
  .sb-play:focus-visible { outline: 3px solid var(--sb-maroon); outline-offset: 2px; }

  .sb-spot__credit {
    font-family: 'DM Sans', system-ui, sans-serif;
    font-size: 13px;
    line-height: 1.45;
    margin: 12px 0 0;
  }

  .sb-spot__bar { border-radius: 4px; background: rgba(122, 95, 51, 0.16); }
`;

/** Holds the card's height while the shelf loads, so the page below does not jump. */
export const SongbookSpotlightSkeleton = () => (
  <>
    <style>{CARD_STYLES}</style>
    <div className="sb-spot" aria-busy="true" aria-label="Loading this week's song">
      <p className="sb-spot__eyebrow">This week in the Songbook</p>
      <div className="sb-spot__bar" style={{ width: "62%", height: 36, margin: "8px 0 6px" }} />
      <div className="sb-spot__night">
        <div className="sb-spot__bar" style={{ width: "48%", height: 14, marginTop: 6 }} />
      </div>
      <div className="sb-play sb-spot__bar" style={{ background: "rgba(122, 95, 51, 0.16)", cursor: "default" }} />
      <p className="sb-spot__credit">On tape, thanks to the tapers and the Internet Archive.</p>
    </div>
  </>
);

const SongbookSpotlightCard = ({ spotlight: s }: { spotlight: SongbookSpotlight }) => {
  const { playSingle, playingSlot, stopPlayback, transport } = useAudioPlayer();
  const [cue, setCue] = useState<End | null>(() => preferredEnd(s));
  /** A lookup already made for the cued night: url AND track, so the tap needs no network. */
  const [found, setFound] = useState<ArchiveResult | null>(null);
  const tried = useRef(new Set<End>());

  /**
   * Ask the Archive about the cued night before anyone taps, when it has no
   * tape on file.
   *
   * Two reasons. A front-page button that answers "No tape of this one
   * circulates yet" is the worst first tap the site has. Checking first lets
   * the card offer the other end of the song's life instead, or no night at
   * all. And a night already looked up starts with nothing between the tap and
   * the sound.
   *
   * findRecordingForDate THROWS when the Archive cannot be asked, and caches
   * neither answer. A throw is not "no tape". The offer stays up, and the tap
   * asks again and says which failure it was.
   */
  useEffect(() => {
    setFound(null);
    if (!cue) return;
    const end = s[cue];
    if (!end.date || end.archiveUrl) return;
    tried.current.add(cue);
    let cancelled = false;
    findNight(s.title, end.date, s.songId).then(
      (hit) => {
        if (cancelled) return;
        if (hit?.directTrackUrl) {
          setFound(hit);
          return;
        }
        // The Archive answered: no readable tape of that night carries the song.
        const other: End = cue === "first" ? "last" : "first";
        setCue(s[other].date && !tried.current.has(other) ? other : null);
      },
      () => {
        /* could not ask: leave the offer as it is */
      },
    );
    return () => {
      cancelled = true;
    };
  }, [cue, s]);

  const end = cue ? s[cue] : null;
  const slotId = cue ? spotlightSlotId(s, cue) : null;
  /**
   * Ours, and not failed. When the Archive cannot be reached, playSingle sets
   * the error and leaves `playingSlot` in place, so on the slot id alone the
   * stub read "Now spinning" with a pause icon under a player bar saying
   * "Couldn't reach the Archive", and its next tap stopped instead of retrying.
   * `transport.error` is scoped to the current slot, so while it is set this
   * night is not playing, and a tap asks again (playSingle clears the error).
   */
  const isPlaying = !!slotId && playingSlot?.id === slotId && !transport.error;
  const issueHref = `/songbook/${s.slug}`;
  const readLabel = s.kind === "issue" ? `Read Vol. ${s.issueNumber ?? 1}` : "Read the guide";

  const handleCue = () => {
    if (!end) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }
    unlockAudioInGesture();
    beginTap("songbook_spotlight", { control: "home_card", songId: s.songId ?? null, title: s.title, showDate: end.date, hasPrecomputed: !!found?.directTrackUrl });
    trackCtaClick("hero_songbook_play", "audio");
    captureEvent("songbook_spotlight_played", {
      slug: s.slug,
      kind: s.kind,
      night: end.which,
      show_date: end.date,
      prewarmed: !!found,
    });
    // Typed void on the context, async underneath. Wrapped so a rejection is
    // logged here rather than surfacing as an unhandled one.
    void Promise.resolve(playSingle(spotlightSlot(s, end, found))).catch((e) =>
      console.error("[songbook spotlight] play failed", e),
    );
  };

  // A community entry knows a venue only when its guide includes that night.
  // The tape found for the night knows its own, and once it is found that is
  // a fact about this recording, not a guess.
  const venue = end?.venue ?? found?.venue ?? null;
  const nightLine = [end?.label, venue].filter(Boolean).join(" · ");

  return (
    <>
      <style>{CARD_STYLES}</style>
      <article className="sb-spot" aria-labelledby="sb-spot-title">
        <p className="sb-spot__eyebrow">This week in the Songbook</p>
        <h2 id="sb-spot-title" className="sb-spot__title">
          <Link to={issueHref} onClick={() => trackCtaClick("hero_songbook_read", issueHref)}>{s.title}</Link>
        </h2>

        {end ? (
          <>
            <p className="sb-spot__night">
              {end.label && <span>{end.label}</span>}
              {venue && <span>{venue}</span>}
            </p>
            <button
              type="button"
              onClick={handleCue}
              className="sb-play"
              aria-label={
                isPlaying
                  ? `Stop ${s.title}`
                  : `Play the ${end.which} one: ${s.title}${nightLine ? `, ${nightLine}` : ""}`
              }
            >
              <NoteIcon playing={isPlaying} />
              {isPlaying ? "Now spinning" : `Play the ${end.which} one`}
            </button>
            <p className="sb-spot__credit">On tape, thanks to the tapers and the Internet Archive.</p>
          </>
        ) : (
          // Neither end could be offered: no date, or the Archive said neither
          // night is on tape. The issue is the way in.
          <Link to={issueHref} className="sb-play" onClick={() => trackCtaClick("hero_songbook_read", issueHref)}>
            {readLabel}
          </Link>
        )}
      </article>
    </>
  );
};

export default SongbookSpotlightCard;
