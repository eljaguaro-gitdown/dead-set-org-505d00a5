import { useState, useRef, useEffect, useMemo } from "react";
import { Star, Wand2, Search, Disc3, Play, X } from "lucide-react";
import { useAudioPlayer, type PlayableSlot } from "@/contexts/AudioPlayerContext";
import { findNight } from "@/lib/tapeIndex";
import { beginTap } from "@/lib/player/tapTelemetry";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { motion, AnimatePresence } from "framer-motion";
import CosmicCharlieAvatar from "@/components/CosmicCharlieAvatar";
import type { Database } from "@/integrations/supabase/types";
import {
  getVisitorId,
  loadRecentSongs,
  appendRecentSongs,
} from "@/lib/cosmicCharlieHistory";
import { extractTasteMatches, type LengthHint } from "@/lib/charlie/tasteLexicon";
import { trackWizardEvent } from "@/lib/wizardEvents";
import { SYNTHETIC_VERSION_DEFAULTS } from "@/lib/syntheticVersion";
import { findRecordingForDate } from "@/lib/archiveOrg";
import { buildGuideSongs, reindexMilestones } from "@/lib/listeningGuide";
import { checkNights, droppedPicksMessage, splitByVerdict } from "@/lib/checkNights";
import { type NotesBy } from "@/lib/charlieCredit";
import {
  buildMilestones,
  milestonePlace,
  MILESTONE_LABEL,
  NO_TAPE_LINE,
  saysNoTape,
  type MilestoneEntry,
  type MilestoneTape,
} from "@/lib/firstLastPlayed";
import CharlieCredit from "@/components/CharlieCredit";

type Song = Database["public"]["Tables"]["songs"]["Row"];
type Era = Database["public"]["Tables"]["eras"]["Row"];

interface AISuggestionSet {
  setNumber: number;
  songs: {
    songId: string;
    title: string;
    matched: boolean;
    segueToNext: boolean;
    notes: string;
    /** Whose words `notes` is (src/lib/charlieCredit.ts). Absent means Charlie's. */
    notesBy?: NotesBy | null;
    position: number;
  }[];
}

interface ExploreVersion {
  songTitle: string;
  showDate: string;
  venue: string | null;
  city: string | null;
  description: string | null;
  archiveUrl: string | null;
  rating: number | null;
  eraName: string | null;
  whyThisVersion: string;
}

interface ExploreResult {
  songTitle: string;
  linerNotes: string;
  versions: ExploreVersion[];
}

interface AISuggestion {
  setlist_name?: string;
  explanation: string;
  sets: AISuggestionSet[];
}

interface CosmicCharlieDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eraId: string | null;
  currentSlots: { songTitle: string; setNumber: number; segue: boolean }[];
  onApplySuggestion: (suggestion: AISuggestion) => void;
  /**
   * `songbookSongId` is set only when the suggestion is a listening guide — a
   * shelf of nights for ONE song, out of the Version Explorer. Builder uses it
   * to file the Songbook entry, which it cannot infer: an ordinary Charlie
   * setlist is many different songs and must not claim a Songbook slot for any
   * of them.
   */
  onCreateNewSetlist: (
    suggestion: AISuggestion,
    customTitle?: string,
    songbookSongId?: string,
  ) => void;
}

const VIBES = [
  { id: "high-energy", emoji: "🔥", label: "High Energy" },
  { id: "spacey", emoji: "🌊", label: "Spacey & Psychedelic" },
  { id: "mellow", emoji: "🌅", label: "Mellow & Groovy" },
  { id: "dark", emoji: "🌑", label: "Dark & Heavy" },
  { id: "party", emoji: "🎉", label: "Party Night" },
  { id: "emotional", emoji: "💔", label: "Emotional & Raw" },
  { id: "country", emoji: "🤠", label: "Country & Folk Roots" },
  { id: "blues", emoji: "🎸", label: "Blues & Grit" },
  // These three were Indica / Sativa / Hybrid. Strain names read as drug
  // references to App Review and push the rating to 12+/17+ for three chips —
  // and they were the one place the vibe list reached for stoner shorthand
  // instead of describing a show. Day and night shows are a real distinction
  // to anyone who has stood in both, and an outdoor run that starts in
  // daylight and ends in the dark has an arc worth asking for by name.
  //
  // The ids stay as they are on purpose: they are persisted to vibe_ids and
  // never rendered, so renaming them would orphan existing rows to no
  // user-visible end.
  { id: "indica", emoji: "🌙", label: "Late Night" },
  { id: "sativa", emoji: "☀️", label: "Daytime Show" },
  { id: "hybrid", emoji: "🌗", label: "Day Into Night" },
];

const PRIORITIES = [
  { id: "deep-jams", emoji: "🎵", label: "Deep jams — let them stretch out" },
  { id: "tight", emoji: "⚡", label: "Tight & punchy — no noodling" },
  { id: "rare", emoji: "💎", label: "Surprise me with rare songs" },
  { id: "classics", emoji: "⭐", label: "Stick to the classics" },
  { id: "segues", emoji: "🔗", label: "Lots of segues — keep it flowing" },
  { id: "journey", emoji: "🎢", label: "Mix of everything — a real journey" },
  { id: "firsts-lasts", emoji: "🎇", label: "Firsts & Lasts — FTPs and LTPs" },
];

const slideVariants = {
  enter: (direction: number) => ({ x: direction > 0 ? 200 : -200, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction > 0 ? -200 : 200, opacity: 0 }),
};

const CosmicCharlieDialog = ({
  open,
  onOpenChange,
  eraId,
  currentSlots,
  onApplySuggestion,
  onCreateNewSetlist,
}: CosmicCharlieDialogProps) => {
  const { playSingle, unlockAudio } = useAudioPlayer();
  const [mode, setMode] = useState<"build" | "improve" | "explore" | null>(null);
  const [preferences, setPreferences] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<AISuggestion | null>(null);
  const [namingNew, setNamingNew] = useState(false);
  const [newSetlistName, setNewSetlistName] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);
  const recentSongsRef = useRef<string[]>(loadRecentSongs());

  // Guided build flow state
  const [buildStep, setBuildStep] = useState(0);
  const [buildDirection, setBuildDirection] = useState(1);
  const [selectedVibes, setSelectedVibes] = useState<typeof VIBES>([]);
  const [selectedPriorities, setSelectedPriorities] = useState<typeof PRIORITIES>([]);
  const [moodText, setMoodText] = useState("");
  const [mustInclude, setMustInclude] = useState("");
  const [pleaseAvoid, setPleaseAvoid] = useState("");
  const [itsFor, setItsFor] = useState("");

  // Version Explorer state
  const [exploreStep, setExploreStep] = useState(0);
  const [songSearch, setSongSearch] = useState("");
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [allEras, setAllEras] = useState<Era[]>([]);
  const [selectedEraIds, setSelectedEraIds] = useState<string[]>([]);
  const [surpriseMe, setSurpriseMe] = useState(false);
  const [exploreResult, setExploreResult] = useState<ExploreResult | null>(null);
  // First/last time played, resolved from the catalog once the versions land.
  const [milestones, setMilestones] = useState<MilestoneEntry[]>([]);
  const [milestonesLoading, setMilestonesLoading] = useState(false);
  const [checkingNights, setCheckingNights] = useState(false);

  // Fire wizard_opened once per dialog opening.
  useEffect(() => {
    if (open) void trackWizardEvent("wizard_opened");
  }, [open]);

  // Load songs & eras when explore mode is entered
  useEffect(() => {
    if (mode !== "explore") return;
    const load = async () => {
      const [songsRes, erasRes] = await Promise.all([
        supabase.from("songs").select("*").order("title"),
        supabase.from("eras").select("*").order("year_start"),
      ]);
      if (songsRes.data) setAllSongs(songsRes.data);
      if (erasRes.data) setAllEras(erasRes.data);
    };
    load();
  }, [mode]);

  const filteredSongs = useMemo(() => {
    if (!songSearch.trim()) return [];
    const q = songSearch.toLowerCase();
    return allSongs.filter((s) => s.title.toLowerCase().includes(q)).slice(0, 8);
  }, [songSearch, allSongs]);

  const toggleEra = (eraId: string) => {
    setSelectedEraIds((prev) =>
      prev.includes(eraId) ? prev.filter((id) => id !== eraId) : [...prev, eraId]
    );
    setSurpriseMe(false);
  };

  useEffect(() => {
    if (namingNew) nameInputRef.current?.focus();
  }, [namingNew]);

  const toggleVibe = (vibe: (typeof VIBES)[number]) => {
    setSelectedVibes((prev) => {
      const exists = prev.find((v) => v.id === vibe.id);
      if (exists) return prev.filter((v) => v.id !== vibe.id);
      if (prev.length >= 4) return prev;
      return [...prev, vibe];
    });
  };

  const togglePriority = (priority: (typeof PRIORITIES)[number]) => {
    const alreadySelected = selectedPriorities.some((p) => p.id === priority.id);
    const atCap = selectedPriorities.length >= 2;
    if (!alreadySelected && !atCap) {
      void trackWizardEvent("priority_selected", {
        mode: "build",
        priorityId: priority.id,
      });
    }
    setSelectedPriorities((prev) => {
      const exists = prev.find((p) => p.id === priority.id);
      if (exists) return prev.filter((p) => p.id !== priority.id);
      if (prev.length >= 2) return prev;
      return [...prev, priority];
    });
  };

  const moodMatches = useMemo(
    () => extractTasteMatches(moodText),
    [moodText]
  );

  const composePreferences = (): string | undefined => {
    const parts: string[] = [];
    if (selectedVibes.length > 0) {
      parts.push(`User wants a ${selectedVibes.map((v) => v.label).join(" and ")} vibe.`);
    }
    if (selectedPriorities.length > 0) {
      parts.push(`${selectedPriorities.map((p) => p.label).join(". ")}.`);
    }
    if (mustInclude.trim()) parts.push(`Must include: ${mustInclude.trim()}.`);
    if (pleaseAvoid.trim()) parts.push(`Please avoid: ${pleaseAvoid.trim()}.`);
    if (itsFor.trim()) parts.push(`This setlist is for: ${itsFor.trim()}.`);
    if (moodText.trim()) {
      parts.push(`Mood: ${moodText.trim()}.`);
    }
    if (moodMatches.length) {
      const lengthCopy: Record<LengthHint, string> = {
        tight: "Keep songs tight — minimize extended jams.",
        stretched: "Let the jam vehicles stretch out.",
        marathon: "At least one Set II song should be a true marathon (30+ minutes if the era supports it).",
      };
      parts.push(lengthCopy[moodMatches.length]);
    }
    return parts.length > 0 ? parts.join(" ") : undefined;
  };

  const goNextBuild = () => {
    setBuildDirection(1);
    setBuildStep((s) => s + 1);
  };

  const goBackBuild = () => {
    setBuildDirection(-1);
    setBuildStep((s) => s - 1);
  };

  const handleGenerate = async (overridePrefs?: string) => {
    setLoading(true);
    setSuggestion(null);

    void trackWizardEvent("generate_clicked", {
      mode: mode ?? undefined,
      vibeIds: selectedVibes.map((v) => v.id),
      metadata: {
        priorityIds: selectedPriorities.map((p) => p.id),
        hasMoodText: !!moodText.trim(),
        hasMustInclude: !!mustInclude.trim(),
        hasPleaseAvoid: !!pleaseAvoid.trim(),
        hasItsFor: !!itsFor.trim(),
        surpriseMe: mode === "build" && overridePrefs === undefined && selectedVibes.length === 0,
      },
    });

    const finalPrefs = mode === "build"
      ? (overridePrefs !== undefined ? overridePrefs : composePreferences())
      : (preferences.trim() || undefined);

    try {
      const { data, error } = await supabase.functions.invoke("ai-deadhead", {
        body: {
          mode,
          eraId,
          currentSlots: mode === "improve" ? currentSlots : undefined,
          preferences: finalPrefs,
          recentSongs: recentSongsRef.current.length > 0 ? recentSongsRef.current : undefined,
          visitorId: getVisitorId(),
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const generatedSongs = (data.sets || []).flatMap((s: any) => s.songs.map((song: any) => song.title));
      recentSongsRef.current = appendRecentSongs(generatedSongs);

      setSuggestion(data);
    } catch (e: any) {
      console.error("AI error:", e);
      toast.error(e.message || "Cosmic Charlie hit a wrong note. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleExplore = async () => {
    if (!selectedSong) return;
    setLoading(true);
    setExploreResult(null);

    void trackWizardEvent("generate_clicked", {
      mode: "explore",
      metadata: {
        songTitle: selectedSong.title,
        surpriseMe,
        eraCount: selectedEraIds.length,
      },
    });

    try {
      const { data, error } = await supabase.functions.invoke("ai-deadhead", {
        body: {
          mode: "explore",
          songTitle: selectedSong.title,
          songId: selectedSong.id,
          eraIds: surpriseMe ? null : selectedEraIds.length > 0 ? selectedEraIds : null,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setExploreResult(data);
    } catch (e: any) {
      console.error("AI error:", e);
      toast.error(e.message || "Cosmic Charlie hit a wrong note. Try again.");
    } finally {
      setLoading(false);
    }
  };

  /**
   * Resolve the song's first and last time played once Charlie's picks are in.
   * The dates come from the catalog, not the prose; the tape is looked up per
   * date. Runs after the result renders so the list is never held up by two
   * Archive round-trips, and a miss is shown rather than hidden.
   */
  useEffect(() => {
    if (!exploreResult || !selectedSong) {
      setMilestones([]);
      return;
    }
    const dates = [selectedSong.first_played, selectedSong.last_played].filter(
      (d): d is string => !!d,
    );
    if (dates.length === 0) {
      setMilestones([]);
      return;
    }

    let cancelled = false;
    setMilestonesLoading(true);
    (async () => {
      const needed = dates.filter(
        (d) => !exploreResult.versions.some((v) => v.showDate?.slice(0, 10) === d.slice(0, 10)),
      );
      // A lookup that failed is not a night without a tape: keep its date,
      // claim nothing about it.
      const unchecked = new Set<string>();
      const found = await Promise.all(
        Array.from(new Set(needed)).map(async (d) => {
          try {
            const tape = await findNight(exploreResult.songTitle, d, selectedSong?.id);
            return [d, tape as MilestoneTape | null] as const;
          } catch {
            unchecked.add(d);
            return [d, null] as const;
          }
        }),
      );
      if (cancelled) return;
      setMilestones(
        buildMilestones(selectedSong, exploreResult.versions, new Map(found), unchecked),
      );
      setMilestonesLoading(false);
    })();

    return () => {
      cancelled = true;
      setMilestonesLoading(false);
    };
  }, [exploreResult, selectedSong]);

  /** The milestone labelling a given card in Charlie's list, if any. */
  const milestoneForIndex = (i: number) => milestones.find((m) => m.listIndex === i) || null;
  /** Milestones that are nights of their own, not already in the list. */
  const standaloneMilestones = milestones.filter((m) => m.listIndex === null);

  const handleApply = () => {
    if (!suggestion) return;
    onApplySuggestion(suggestion);
    handleReset();
    toast.success("Charlie's setlist is locked in! 🎶");
  };

  const handleCreateNew = () => {
    if (!suggestion) return;
    // The new setlist starts playing once it lands — open the audio pipeline
    // now, while this tap still counts as a user gesture.
    unlockAudio();
    const title = newSetlistName.trim() || suggestion.setlist_name?.trim() || undefined;
    onCreateNewSetlist(suggestion, title);
    handleReset();
    toast.success("Charlie's cooking up a new setlist...");
  };

  const resetExploreState = () => {
    setExploreStep(0);
    setSongSearch("");
    setSelectedSong(null);
    setSelectedEraIds([]);
    setSurpriseMe(false);
    setExploreResult(null);
  };

  const handleReset = () => {
    onOpenChange(false);
    setMode(null);
    setSuggestion(null);
    setPreferences("");
    setNamingNew(false);
    setNewSetlistName("");
    setBuildStep(0);
    setSelectedVibes([]);
    setSelectedPriorities([]);
    setMustInclude("");
    setPleaseAvoid("");
    setItsFor("");
    setMoodText("");
    resetExploreState();
  };

  const handleClose = (open: boolean) => {
    if (!open) {
      setMode(null);
      setSuggestion(null);
      setPreferences("");
      setLoading(false);
      setNamingNew(false);
      setNewSetlistName("");
      setBuildStep(0);
      setSelectedVibes([]);
      setSelectedPriorities([]);
      setMustInclude("");
      setPleaseAvoid("");
      setItsFor("");
      setMoodText("");
      resetExploreState();
    }
    onOpenChange(open);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="bg-card text-card-foreground border-border max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <CosmicCharlieAvatar size={48} animate />
            <div>
              <DialogTitle className="font-display text-2xl text-primary">
                Cosmic Charlie
              </DialogTitle>
              <p className="text-xs text-muted-foreground font-body">Your Deadhead Guide</p>
            </div>
          </div>
        </DialogHeader>

        <AnimatePresence mode="wait">
          {/* Mode selection */}
          {!mode && !suggestion && !loading && (
            <motion.div
              key="mode-select"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-3"
            >
              <p className="text-sm text-muted-foreground font-body">
                Charlie's been to every show and remembers every setlist. What do you need?
              </p>
              <button
                onClick={() => setMode("build")}
                className="w-full p-4 rounded-lg border border-border bg-background hover:border-primary/50 hover:bg-primary/5 transition-all text-left group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-md bg-primary/10 text-primary group-hover:bg-primary/20 transition-colors">
                    <Star className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm text-foreground">Need a Miracle?</h3>
                    <p className="text-xs text-foreground/75 font-body mt-0.5">
                      Let Charlie build you a full dream setlist from scratch
                    </p>
                  </div>
                </div>
              </button>
              <button
                onClick={() => setMode("improve")}
                disabled={currentSlots.length === 0}
                className="w-full p-4 rounded-lg border border-border bg-background hover:border-primary/50 hover:bg-primary/5 transition-all text-left group disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-md bg-primary/10 text-primary group-hover:bg-primary/20 transition-colors">
                    <Wand2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm text-foreground">Ask Charlie to Improve This</h3>
                    <p className="text-xs text-foreground/75 font-body mt-0.5">
                      Charlie'll optimize flow, suggest swaps &amp; find segue opportunities
                    </p>
                  </div>
                </div>
              </button>
              <button
                onClick={() => setMode("explore")}
                className="w-full p-4 rounded-lg border border-border bg-background hover:border-primary/50 hover:bg-primary/5 transition-all text-left group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-md bg-primary/10 text-primary group-hover:bg-primary/20 transition-colors">
                    <Disc3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm text-foreground">Version Explorer</h3>
                    <p className="text-xs text-foreground/75 font-body mt-0.5">
                      Discover the best versions of your favorite song across eras
                    </p>
                  </div>
                </div>
              </button>
            </motion.div>
          )}

          {/* BUILD MODE: Guided 3-step flow */}
          {mode === "build" && !suggestion && !loading && (
            <motion.div
              key="build-guided"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-4"
            >
              {/* Step indicator */}
              <div className="flex items-center justify-center gap-2">
                {[0, 1, 2, 3].map((s) => (
                  <div
                    key={s}
                    className={`w-2 h-2 rounded-full transition-all duration-300 ${
                      s === buildStep ? "bg-primary scale-125" : s < buildStep ? "bg-primary/50" : "bg-muted"
                    }`}
                  />
                ))}
              </div>

              <AnimatePresence mode="wait" custom={buildDirection}>
                {buildStep === 0 && (
                  <motion.div
                    key="mood"
                    custom={buildDirection}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div className="text-center space-y-1">
                      <h3 className="font-display text-lg text-accent-foreground">What kind of night?</h3>
                      <p className="font-body text-xs text-muted-foreground">
                        Tell Charlie in your own words — a long fiery Dark Star, a silky smooth Eyes, a brain-melt Set II. Or skip it.
                      </p>
                    </div>
                    <div className="relative">
                      <textarea
                        value={moodText}
                        onChange={(e) => setMoodText(e.target.value)}
                        placeholder='e.g. "a long stretched-out exploratory ’77 night with a sick segue"'
                        className="w-full min-h-[88px] p-3 pr-9 rounded-md border border-border bg-background text-sm font-body focus:border-primary focus:ring-1 focus:ring-primary/40 outline-none resize-none"
                        maxLength={500}
                      />
                      {moodText.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMoodText("")}
                          aria-label="Clear description"
                          className="absolute top-2 right-2 h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {moodMatches.matchedPhrases.length > 0 && (
                      <div className="space-y-2 text-xs font-body text-muted-foreground">
                        <div>
                          Charlie heard:{" "}
                          {moodMatches.matchedPhrases.slice(0, 6).map((p, i) => (
                            <span key={p} className="inline-block">
                              <span className="text-accent-foreground">{p}</span>
                              {i < Math.min(moodMatches.matchedPhrases.length, 6) - 1 ? ", " : ""}
                            </span>
                          ))}
                          {moodMatches.matchedPhrases.length > 6 && "..."}
                        </div>
                        <div className="text-muted-foreground">
                          He'll bias toward{" "}
                          {moodMatches.vibes.length > 0 && (
                            <>{moodMatches.vibes.length} vibe{moodMatches.vibes.length > 1 ? "s" : ""}</>
                          )}
                          {moodMatches.vibes.length > 0 && moodMatches.priorities.length > 0 && " · "}
                          {moodMatches.priorities.length > 0 && (
                            <>{moodMatches.priorities.length} priorit{moodMatches.priorities.length > 1 ? "ies" : "y"}</>
                          )}
                          {moodMatches.length && ` · ${moodMatches.length} pacing`}
                          . You'll see the chips light up on the next screens.
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setMode(null)}
                        className="font-body text-xs text-muted-foreground hover:text-card-foreground transition-colors"
                      >
                        ← Back
                      </button>
                      <Button
                        size="sm"
                        onClick={goNextBuild}
                        className="flex-1 bg-primary text-primary-foreground font-body"
                      >
                        {moodText.trim() ? "Continue" : "Skip"} →
                      </Button>
                    </div>
                  </motion.div>
                )}

                {buildStep === 1 && (
                  <motion.div
                    key="vibe"
                    custom={buildDirection}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div className="text-center space-y-1">
                      <h3 className="font-display text-lg text-accent-foreground">What's the vibe tonight?</h3>
                      <p className="font-body text-xs text-muted-foreground">Pick up to four</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {VIBES.map((vibe) => {
                        const selected = selectedVibes.some((v) => v.id === vibe.id);
                        const suggested = !selected && (moodMatches.vibes as string[]).includes(vibe.id);
                        return (
                          <motion.button
                            key={vibe.id}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => toggleVibe(vibe)}
                            className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-left transition-all duration-200 text-sm ${
                              selected
                                ? "border-primary bg-primary/20 ring-1 ring-primary/40"
                                : suggested
                                ? "border-primary/60 bg-primary/5 ring-1 ring-primary/30"
                                : "border-border bg-background hover:border-primary/40"
                            }`}
                          >
                            <span className="text-base">{vibe.emoji}</span>
                            <span className={`font-body text-xs ${selected ? "text-accent-foreground" : "text-foreground"}`}>
                              {vibe.label}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={goBackBuild}
                        className="font-body text-xs text-muted-foreground hover:text-card-foreground transition-colors"
                      >
                        ← Back
                      </button>
                      <Button
                        size="sm"
                        onClick={goNextBuild}
                        disabled={selectedVibes.length === 0}
                        className="flex-1 bg-primary text-primary-foreground font-body"
                      >
                        Next
                      </Button>
                    </div>
                    <button
                      onClick={() => handleGenerate(undefined)}
                      className="w-full font-body text-xs text-muted-foreground hover:text-card-foreground transition-colors text-center"
                    >
                      🎲 Surprise me — skip all this
                    </button>
                  </motion.div>
                )}

                {buildStep === 2 && (
                  <motion.div
                    key="priorities"
                    custom={buildDirection}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div className="text-center space-y-1">
                      <h3 className="font-display text-lg text-accent-foreground">What matters most?</h3>
                      <p className="font-body text-xs text-muted-foreground">Pick one or two</p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {PRIORITIES.map((priority) => {
                        const selected = selectedPriorities.some((p) => p.id === priority.id);
                        const suggested = !selected && (moodMatches.priorities as string[]).includes(priority.id);
                        return (
                          <motion.button
                            key={priority.id}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => togglePriority(priority)}
                            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-all duration-200 ${
                              selected
                                ? "border-primary bg-primary/20 ring-1 ring-primary/40"
                                : suggested
                                ? "border-primary/60 bg-primary/5 ring-1 ring-primary/30"
                                : "border-border bg-background hover:border-primary/40"
                            }`}
                          >
                            <span className="text-base">{priority.emoji}</span>
                            <span className={`font-body text-xs ${selected ? "text-accent-foreground" : "text-foreground"}`}>
                              {priority.label}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={goBackBuild}
                        className="font-body text-xs text-muted-foreground hover:text-card-foreground transition-colors"
                      >
                        ← Back
                      </button>
                      <Button
                        size="sm"
                        onClick={goNextBuild}
                        disabled={selectedPriorities.length === 0}
                        className="flex-1 bg-primary text-primary-foreground font-body"
                      >
                        Next
                      </Button>
                    </div>
                  </motion.div>
                )}

                {buildStep === 3 && (
                  <motion.div
                    key="specifics"
                    custom={buildDirection}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div className="text-center space-y-1">
                      <h3 className="font-display text-lg text-accent-foreground">Anything specific?</h3>
                      <p className="font-body text-xs text-muted-foreground">Totally optional — skip if you want</p>
                    </div>
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label className="font-body text-[10px] text-muted-foreground uppercase tracking-wider">Must include</label>
                        <Input
                          value={mustInclude}
                          onChange={(e) => setMustInclude(e.target.value)}
                          placeholder="e.g. Scarlet > Fire, Dark Star"
                          className="bg-background border-border text-foreground font-body text-xs h-8"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-body text-[10px] text-muted-foreground uppercase tracking-wider">Please avoid</label>
                        <Input
                          value={pleaseAvoid}
                          onChange={(e) => setPleaseAvoid(e.target.value)}
                          placeholder="e.g. Touch of Grey, Drums/Space"
                          className="bg-background border-border text-foreground font-body text-xs h-8"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-body text-[10px] text-muted-foreground uppercase tracking-wider">It's for…</label>
                        <Input
                          value={itsFor}
                          onChange={(e) => setItsFor(e.target.value)}
                          placeholder="e.g. a road trip, converting a friend"
                          className="bg-background border-border text-foreground font-body text-xs h-8"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={goBackBuild}
                        className="font-body text-xs text-muted-foreground hover:text-card-foreground transition-colors"
                      >
                        ← Back
                      </button>
                      <Button
                        size="sm"
                        onClick={() => handleGenerate()}
                        className="flex-1 bg-primary text-primary-foreground font-body gap-1.5"
                      >
                        <Star className="w-3.5 h-3.5" />
                        ✨ Let Charlie Cook
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* IMPROVE MODE: Keep the free-text textarea */}
          {mode === "improve" && !suggestion && !loading && (
            <motion.div
              key="preferences"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-4"
            >
              <div>
                <label className="text-xs text-muted-foreground font-body block mb-1.5">
                  What should Charlie fix?
                </label>
                <Textarea
                  value={preferences}
                  onChange={(e) => setPreferences(e.target.value)}
                  placeholder="e.g. Set 2 needs more energy, add a space segment before drums..."
                  className="bg-background border-border text-foreground font-body text-sm resize-none h-20"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setMode(null)}
                  className="border-border text-muted-foreground font-body"
                >
                  Back
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleGenerate()}
                  className="foil font-body gap-1.5 flex-1"
                >
                  <Star className="w-3.5 h-3.5" />
                  Charlie, Fix This
                </Button>
              </div>
            </motion.div>
          )}

          {/* EXPLORE MODE: Version Explorer wizard */}
          {mode === "explore" && !exploreResult && !loading && (
            <motion.div key="explore-wizard" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-4">
              <div className="flex items-center justify-center gap-2">
                {[0, 1].map((s) => (
                  <div key={s} className={`w-2 h-2 rounded-full transition-all duration-300 ${s === exploreStep ? "bg-primary scale-125" : s < exploreStep ? "bg-primary/50" : "bg-muted"}`} />
                ))}
              </div>
              <AnimatePresence mode="wait" custom={1}>
                {exploreStep === 0 && (
                  <motion.div key="explore-song" custom={1} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }} className="space-y-4">
                    <div className="text-center space-y-1">
                      <h3 className="font-display text-lg text-accent-foreground">Which song?</h3>
                      <p className="font-body text-xs text-muted-foreground">Pick the song you want to explore</p>
                    </div>
                    {selectedSong ? (
                      <div className="flex items-center gap-2 p-3 rounded-lg border border-primary bg-primary/10">
                        <Disc3 className="w-4 h-4 text-primary" />
                        <span className="font-body text-sm text-card-foreground flex-1">{selectedSong.title}</span>
                        <button onClick={() => { setSelectedSong(null); setSongSearch(""); }} className="text-xs text-muted-foreground hover:text-card-foreground">Change</button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="relative">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                          <Input value={songSearch} onChange={(e) => setSongSearch(e.target.value)} placeholder="Search for a song..." className="bg-background border-border text-foreground font-body text-xs h-8 pl-8" autoFocus />
                        </div>
                        {filteredSongs.length > 0 && (
                          <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-background">
                            {filteredSongs.map((song) => (
                              <button key={song.id} onClick={() => { setSelectedSong(song); setSongSearch(""); }} className="w-full text-left px-3 py-2 hover:bg-primary/5 transition-colors border-b border-border last:border-b-0">
                                <span className="font-body text-xs text-foreground">{song.title}</span>
                                {song.times_played != null && <span className="text-[10px] text-muted-foreground ml-2">{song.times_played}x played</span>}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <button onClick={() => setMode(null)} className="font-body text-xs text-muted-foreground hover:text-card-foreground transition-colors">← Back</button>
                      <Button size="sm" onClick={() => setExploreStep(1)} disabled={!selectedSong} className="flex-1 bg-primary text-primary-foreground font-body">Next</Button>
                    </div>
                  </motion.div>
                )}
                {exploreStep === 1 && (
                  <motion.div key="explore-eras" custom={1} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }} className="space-y-4">
                    <div className="text-center space-y-1">
                      <h3 className="font-display text-lg text-accent-foreground">Which eras?</h3>
                      <p className="font-body text-xs text-muted-foreground">Pick one or more, or let Charlie surprise you</p>
                    </div>
                    <motion.button whileTap={{ scale: 0.97 }} onClick={() => { setSurpriseMe(true); setSelectedEraIds([]); }} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-all duration-200 ${surpriseMe ? "border-primary bg-primary/20 ring-1 ring-primary/40" : "border-border bg-background hover:border-primary/40"}`}>
                      <span className="text-base">🎲</span>
                      <span className={`font-body text-xs ${surpriseMe ? "text-accent-foreground" : "text-foreground"}`}>Surprise me — all eras</span>
                    </motion.button>
                    <div className="grid grid-cols-2 gap-2">
                      {allEras.map((era) => {
                        const selected = selectedEraIds.includes(era.id);
                        return (
                          <motion.button key={era.id} whileTap={{ scale: 0.95 }} onClick={() => toggleEra(era.id)} className={`flex flex-col px-3 py-2 rounded-lg border text-left transition-all duration-200 text-xs ${selected ? "border-primary bg-primary/20 ring-1 ring-primary/40" : "border-border bg-background hover:border-primary/40"}`}>
                            <span className={`font-body ${selected ? "text-accent-foreground" : "text-foreground"}`}>{era.name}</span>
                            <span className="text-[10px] text-muted-foreground">{era.year_start}–{era.year_end}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={() => setExploreStep(0)} className="font-body text-xs text-muted-foreground hover:text-card-foreground transition-colors">← Back</button>
                      <Button size="sm" onClick={handleExplore} disabled={!surpriseMe && selectedEraIds.length === 0} className="flex-1 bg-primary text-primary-foreground font-body gap-1.5">
                        <Disc3 className="w-3.5 h-3.5" /> 🔍 Explore Versions
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* EXPLORE RESULTS */}
          {exploreResult && (
            <motion.div key="explore-result" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-4">
              <div className="text-center">
                <h3 className="font-display text-lg text-accent-foreground">"{exploreResult.songTitle}"</h3>
                <p className="text-xs text-muted-foreground font-body mt-1">Version Explorer</p>
              </div>
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/20">
                <p className="text-xs text-accent-foreground font-body mb-1">Charlie's Liner Notes:</p>
                <p className="text-sm text-card-foreground font-body leading-relaxed whitespace-pre-line">{exploreResult.linerNotes}<CharlieCredit /></p>
              </div>
              <div className="space-y-3">
                {milestonesLoading && (
                  <p className="font-body text-[11px] text-muted-foreground text-center py-1">
                    Checking the crates for the first and last times it was played…
                  </p>
                )}

                {standaloneMilestones
                  .filter((m) => m.kind === "ftp")
                  .map((m) => (
                    <MilestoneCard key={m.kind} milestone={m} songTitle={exploreResult.songTitle} songId={selectedSong?.id || ""} onPlay={playSingle} />
                  ))}

                {exploreResult.versions.map((v, i) => (
                  <div key={i} className="p-3 rounded-lg border border-border bg-background space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-sm text-foreground">{v.showDate}</p>
                        <p className="text-xs text-foreground/75 font-body">{[v.venue, v.city].filter(Boolean).join(", ")}</p>
                      </div>
                      {v.rating && (
                        <div className="flex items-center gap-0.5">
                          {Array.from({ length: v.rating }).map((_, j) => (
                            <Star key={j} className="w-3 h-3 text-primary fill-primary" />
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {v.eraName && <span className="inline-block text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-dead-gold font-body">{v.eraName}</span>}
                      {milestoneForIndex(i) && <MilestoneChip kind={milestoneForIndex(i)!.kind} />}
                    </div>
                    <p className="text-xs text-foreground/80 font-body leading-relaxed">{v.whyThisVersion}<CharlieCredit /></p>
                    {/*
                      Play follows the NIGHT, not a stored url. ai-deadhead no
                      longer takes Charlie's own archiveUrl — it was a free-text
                      string the model filled in, and it pointed at recordings
                      nobody had opened — so for any song with no catalog rows
                      (232 of 234) this is null. Gating Play on it would have
                      taken the button off almost every card the moment that
                      function deployed. resolveSlot resolves a named night by
                      date and only answers with a recording it has read and
                      found the song inside, so a date is all Play needs.

                      The Archive link still needs a real url, so it keeps its
                      own guard below.
                    */}
                    {(v.archiveUrl || v.showDate) && (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs font-body gap-1 border-primary/30 text-dead-gold hover:bg-primary/10"
                          onClick={() => {
                            const slot: PlayableSlot = {
                              id: `explore-${i}-${v.showDate}`,
                              song: { id: "", title: exploreResult.songTitle },
                              version: {
                                ...SYNTHETIC_VERSION_DEFAULTS,
                                id: "", song_id: "", show_date: v.showDate,
                                archive_org_url: v.archiveUrl ?? null, venue: v.venue,
                                city: v.city, era_id: null, rating: v.rating, description: v.description,
                              },
                              setNumber: 1,
                              position: i,
                              segueToNext: false,
                              // Charlie's picks name a night, never a track.
                              directTrackUrl: null,
                            };
                            beginTap("charlie", { control: "version_row", songId: selectedSong?.id ?? null, title: exploreResult?.songTitle ?? null, showDate: v.showDate ?? null, hasPrecomputed: false });
                            playSingle(slot);
                          }}
                        >
                          <Play className="w-3 h-3 fill-current" /> Play this version
                        </Button>
                        {v.archiveUrl && (
                          <a href={v.archiveUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] text-foreground/75 hover:text-dead-gold hover:underline font-body">Archive.org ↗</a>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {standaloneMilestones
                  .filter((m) => m.kind === "ltp")
                  .map((m) => (
                    <MilestoneCard key={m.kind} milestone={m} songTitle={exploreResult.songTitle} songId={selectedSong?.id || ""} onPlay={playSingle} />
                  ))}
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <Button
                  size="sm"
                  onClick={async () => {
                    if (!exploreResult || !selectedSong || checkingNights) return;
                    unlockAudio();
                    // Charlie's picks are checked against the setlist records
                    // before the guide is saved (src/lib/checkNights.ts). A
                    // night both records rule out stays off the guide, and off
                    // the Songbook shelf the guide may become.
                    setCheckingNights(true);
                    const verdicts = await checkNights(
                      exploreResult.songTitle,
                      exploreResult.versions.map((v) => v.showDate),
                    );
                    setCheckingNights(false);
                    const { kept, dropped } = splitByVerdict(exploreResult.versions, verdicts);
                    if (dropped.length > 0) {
                      toast.info(droppedPicksMessage(exploreResult.songTitle, dropped));
                    }
                    if (kept.length === 0 && milestones.length === 0) {
                      toast.error("None of these nights hold up. Ask Charlie to dig again.");
                      return;
                    }
                    const guideSongs = buildGuideSongs(
                      selectedSong.id,
                      exploreResult.songTitle,
                      kept.map((v) => ({
                        showDate: v.showDate,
                        venue: v.venue,
                        archiveUrl: v.archiveUrl,
                        rating: v.rating,
                        whyThisVersion: v.whyThisVersion,
                      })),
                      // A first/last-played night the records rule out goes too.
                      reindexMilestones(
                        milestones.filter((m) => verdicts.get(m.date.slice(0, 10)) !== "not_played"),
                        kept,
                      ),
                    );

                    const fakeSuggestion: AISuggestion = {
                      setlist_name: `${exploreResult.songTitle} — Listening Guide`,
                      explanation: exploreResult.linerNotes,
                      sets: [{ setNumber: 1, songs: guideSongs }],
                    };
                    // The third argument is what files this in the Songbook.
                    // Without it the guide saved fine and the shelf never heard
                    // about it — which is exactly what happened to the Eyes of
                    // the World guide on 2026-10-05.
                    onCreateNewSetlist(
                      fakeSuggestion,
                      fakeSuggestion.setlist_name,
                      selectedSong.id,
                    );
                    handleReset();
                    toast.success("Listening guide saved as a new setlist! 🎧");
                  }}
                  // Until the first/last-played lookups land, `milestones` is
                  // empty, and a save would file the guide without either
                  // bookend the cards above are about to show.
                  disabled={milestonesLoading || checkingNights}
                  className="bg-primary text-primary-foreground font-body gap-1.5 w-full"
                >
                  <Star className="w-3.5 h-3.5" /> {checkingNights ? "Checking the setlists…" : "Save as Listening Guide"}
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => { setExploreResult(null); setExploreStep(1); }} className="border-border text-muted-foreground font-body gap-1.5">
                    <Disc3 className="w-3.5 h-3.5" /> Try Again
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => { setExploreResult(null); resetExploreState(); setMode(null); }} className="border-border text-muted-foreground font-body flex-1">Done</Button>
                </div>
              </div>
            </motion.div>
          )}

          {loading && (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center py-8 gap-3"
            >
              <motion.div
                animate={{ scale: [1, 1.06, 1] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              >
                <CosmicCharlieAvatar size={48} animate={false} glow={true} />
              </motion.div>
              <p className="text-sm text-muted-foreground font-body">
                Cosmic Charlie is digging through the tapes...
              </p>
            </motion.div>
          )}

          {suggestion && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-4"
            >
              {suggestion.setlist_name && (
                <p className="font-display text-sm text-accent-foreground text-center">"{suggestion.setlist_name}"</p>
              )}
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/20">
                <p className="text-xs text-accent-foreground font-body mb-1">Charlie says:</p>
                <p className="text-sm text-card-foreground font-body leading-relaxed">
                  {suggestion.explanation}
                  <CharlieCredit />
                </p>
              </div>

              {suggestion.sets.map((set) => (
                <div key={set.setNumber}>
                  <h4 className="font-display text-xs text-muted-foreground uppercase tracking-wider mb-2">
                    {set.setNumber === 3 ? "Encore" : `Set ${set.setNumber}`}
                  </h4>
                  <div className="space-y-1">
                    {set.songs.map((song, i) => (
                      <div
                        key={`${song.songId}-${i}`}
                        className="flex items-center gap-2 text-sm font-body"
                      >
                        <span className="text-muted-foreground w-5 text-right text-xs">{i + 1}.</span>
                        <span className="text-card-foreground">{song.title}</span>
                        {song.segueToNext && (
                          <span className="text-accent-foreground font-bold text-xs">&gt;</span>
                        )}
                        {song.notes && (
                          <span className="text-muted-foreground text-xs italic ml-auto truncate max-w-[140px]">
                            {song.notes}
                          </span>
                        )}
                        {song.notes && (
                          <span className="text-muted-foreground text-xs -ml-1.5" aria-hidden="true">*</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {suggestion.sets.some((set) => set.songs.some((song) => song.notes)) && (
                <p className="text-[10px] text-muted-foreground text-right -mt-2">
                  <CharlieCredit />
                </p>
              )}

              <div className="flex flex-col gap-2 pt-2">
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleGenerate()}
                    className="border-border text-muted-foreground font-body gap-1.5"
                  >
                    <Star className="w-3.5 h-3.5" /> Ask Again
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleApply}
                    className="foil font-body gap-1.5 flex-1"
                  >
                    Charlie's got it — Apply
                  </Button>
                </div>
                {!namingNew ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setNewSetlistName(suggestion?.setlist_name?.trim() || "Cosmic Charlie's Pick");
                      setNamingNew(true);
                    }}
                    className="border-primary/30 text-accent-foreground font-body gap-1.5 w-full hover:bg-primary/10"
                  >
                    <Wand2 className="w-3.5 h-3.5" /> Create as New Setlist
                  </Button>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="space-y-2"
                  >
                    <label className="text-xs text-muted-foreground font-body block">
                      Name your setlist
                    </label>
                    <Input
                      ref={nameInputRef}
                      value={newSetlistName}
                      onChange={(e) => setNewSetlistName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleCreateNew()}
                      placeholder="e.g. Cornell '77 Dream Set"
                      className="bg-background border-border text-foreground font-body text-sm h-8"
                    />
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setNamingNew(false)}
                        className="text-muted-foreground font-body"
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={handleCreateNew}
                        className="foil font-body gap-1.5 flex-1"
                      >
                        <Wand2 className="w-3.5 h-3.5" /> Create Setlist
                      </Button>
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
};

/**
 * A first/last-played night that Charlie did not already pick. Dashed border
 * because it is a bookend rather than one of his picks — and it is rendered
 * whether or not a tape turned up: the date is the point, the tape is a bonus.
 */
const MilestoneCard = ({
  milestone: m,
  songTitle,
  songId,
  onPlay,
}: {
  milestone: MilestoneEntry;
  songTitle: string;
  songId: string;
  onPlay: (slot: PlayableSlot) => void;
}) => (
  // bg-background, like Charlie's cards: the dialog itself is the cream card,
  // and this card's text is the cream --foreground (1.1:1 on cream).
  <div className="p-3 rounded-lg border border-dashed border-primary/50 bg-background space-y-2">
    <div className="flex items-start justify-between gap-2">
      <div>
        <p className="font-display text-sm text-foreground">{m.date}</p>
        {milestonePlace(m) && (
          <p className="text-xs text-foreground/75 font-body">{milestonePlace(m)}</p>
        )}
      </div>
      <MilestoneChip kind={m.kind} />
    </div>

    {m.tapeFound ? (
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs font-body gap-1 border-primary/30 text-dead-gold hover:bg-primary/10"
          onClick={() =>
            onPlay({
              id: `explore-${m.kind}-${m.date}`,
              song: { id: songId, title: songTitle },
              version: {
                ...SYNTHETIC_VERSION_DEFAULTS,
                id: `archive-${m.kind}-${m.date}`,
                song_id: songId,
                show_date: m.date,
                archive_org_url: m.archiveUrl,
                venue: m.venue,
                city: m.city,
                description: MILESTONE_LABEL[m.kind],
              },
              setNumber: 1,
              position: 0,
              segueToNext: false,
              // The milestone already resolved this track; passing it spares
              // the player a second fetch of metadata we have already read.
              directTrackUrl: m.directTrackUrl ?? null,
            })
          }
        >
          <Play className="w-3 h-3 fill-current" /> Play this version
        </Button>
        <a
          href={m.archiveUrl!}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] text-foreground/75 hover:text-dead-gold hover:underline font-body"
        >
          Archive.org ↗
        </a>
      </div>
    ) : saysNoTape(m) ? (
      <p className="text-xs text-foreground/80 font-body leading-relaxed italic">{NO_TAPE_LINE}</p>
    ) : null}
  </div>
);

/**
 * The callout. FTP/LTP is what a taper writes on the J-card; the long form is
 * there for anyone who hasn't met the shorthand yet.
 */
const MilestoneChip = ({ kind }: { kind: MilestoneEntry["kind"] }) => (
  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-primary/50 bg-primary/15 text-dead-gold font-body whitespace-nowrap">
    <span className="font-medium">{MILESTONE_LABEL[kind]}</span>
  </span>
);

export default CosmicCharlieDialog;
