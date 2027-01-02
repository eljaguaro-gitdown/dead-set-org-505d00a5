import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Zap, Search, SortAsc, Play, Music, TrendingUp, Heart } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import PageLayout from "@/components/PageLayout";
import { EraMotif } from "@/components/EraArt";
import SiteHeader from "@/components/SiteHeader";
import DancingBearButton from "@/components/DancingBearButton";
import CharlieMark from "@/components/CharlieMark";
import EraTooltip from "@/components/EraTooltip";
import FavoriteButton from "@/components/FavoriteButton";
import PlaySetlistButton from "@/components/PlaySetlistButton";
import { useFavorites } from "@/hooks/useFavorites";
import { toast } from "sonner";
import { featuredForWeek } from "@/lib/featuredRotation";
import { fetchTopSaved, orderBySaves } from "@/lib/topSaved";
import type { Database } from "@/integrations/supabase/types";

type Setlist = Database["public"]["Tables"]["setlists"]["Row"];
type Era = Database["public"]["Tables"]["eras"]["Row"];

/**
 * How many setlists deep the rotation can see.
 *
 * The pool query asks for FOUR columns, not the full row, so this can be deep
 * without being expensive — the three winners are fetched in full afterwards.
 * The first version selected every column for 400 rows on every Browse load,
 * which both cost more than the old 3-row query and quietly capped the
 * rotation: a creator whose only named setlist fell outside the newest 400
 * would have become permanently invisible with no error and no log. At 16 new
 * setlists a week that was about nine weeks away.
 *
 * 1000, not more: PostgREST caps a response at the project's `max-rows`, which
 * this repo's own comment elsewhere calls 1000 by default. Asking for 2000
 * would silently return 1000 and reinstate the cap while looking fixed. At ~16
 * new public setlists a week this holds until roughly late 2027; past that the
 * query has to select distinct creators server-side (an RPC or a view) rather
 * than paging a window of setlists.
 */
const FEATURED_POOL = 1000;
/** Cards on the shelf. */
const FEATURED_SLOTS = 3;

/** The columns featuredForWeek actually reads. */
type SetlistRow = {
  id: string; creator_id: string; created_at: string; title: string; songCount: number | null;
};
/** The pool query's shape — `setlist_slots(count)` is a PostgREST aggregate. */
type PoolRow = {
  id: string; creator_id: string; created_at: string; title: string;
  setlist_slots?: { count: number }[] | null;
};

interface SetlistWithMeta extends Setlist {
  slot_count: number;
  creator_name: string;
  creator_avatar: string | null;
  era_name: string | null;
  preview_songs: string[];
}

const ERA_COLORS: Record<string, string> = {
  "Primal Dead": "var(--dead-red)",
  "'72 Europe": "var(--dead-blue)",
  "Wall of Sound": "var(--dead-orange)",
  "Terrapin Era": "var(--dead-gold)",
  "'80s Dead": "var(--dead-pink)",
  "Brent Era": "var(--dead-green)",
  "Vince Era": "var(--dead-purple)",
};

const getEraColor = (eraName: string | null) => {
  if (!eraName) return "var(--primary)";
  for (const [key, color] of Object.entries(ERA_COLORS)) {
    if (eraName.toLowerCase().includes(key.toLowerCase())) return color;
  }
  return "var(--primary)";
};

const PAGE_SIZE = 18;

const SETLIST_COLUMNS =
  "id, title, creator_id, description, era_id, is_public, is_collaborative, play_count, upvote_count, created_at, updated_at";

const Browse = () => {
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite, isAuthenticated } = useFavorites();
  const [setlists, setSetlists] = useState<SetlistWithMeta[]>([]);
  const [trending, setTrending] = useState<SetlistWithMeta[]>([]);
  const [featured, setFeatured] = useState<SetlistWithMeta[]>([]);
  const [eras, setEras] = useState<Era[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [eraFilter, setEraFilter] = useState<string>("all");
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "most_saved" | "most_played">(
    () => (new URLSearchParams(window.location.search).get("sort") === "saved" ? "most_saved" : "newest"),
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [totalCount, setTotalCount] = useState(0);

  const handleToggleFavorite = useCallback(async (setlistId: string) => {
    if (!isAuthenticated) {
      toast("Sign in to save favorites", { description: "Create an account to bookmark setlists" });
      return;
    }
    const wasFav = isFavorite(setlistId);
    await toggleFavorite(setlistId);
    toast(wasFav ? "Removed from favorites" : "Added to favorites ❤️", { duration: 1500 });
  }, [isAuthenticated, isFavorite, toggleFavorite]);

  useEffect(() => {
    supabase.from("eras").select("*").order("year_start").then(({ data }) => {
      if (data) setEras(data);
    });
  }, []);

  // Featured rotates weekly across the community; trending is most-played in
  // the last 7 days.
  useEffect(() => {
    const fetchFeatured = async () => {
      // Newest-first and deep enough to hold one setlist from every creator.
      // The old query asked for the top 3 by upvote_count, which is an
      // all-time leaderboard: 200 of 255 public setlists have no upvotes at
      // all, so it could only ever show the same three, and 44 of 47 creators
      // could never appear. See featuredRotation for the whole argument.
      // Two steps on purpose. The pool is only what the rotation READS —
      // `setlist_slots(count)` is an aggregate, so the song count arrives
      // without fetching a single slot row, and an empty setlist cannot reach
      // the shelf as a "0 songs" card the way the main grid already prevents.
      const { data: pool } = await supabase
        .from("setlists")
        .select("id, creator_id, created_at, title, setlist_slots(count)")
        .eq("is_public", true)
        .order("created_at", { ascending: false })
        .limit(FEATURED_POOL);
      if (!pool || pool.length === 0) return;
      const candidates: SetlistRow[] = (pool as unknown as PoolRow[]).map((r) => ({
        id: r.id,
        creator_id: r.creator_id,
        created_at: r.created_at,
        title: r.title,
        songCount: r.setlist_slots?.[0]?.count ?? null,
      }));
      const picks = featuredForWeek(candidates, FEATURED_SLOTS);
      if (picks.length === 0) return;

      // Now fetch the full rows for the three winners only.
      const { data } = await supabase
        .from("setlists")
        .select(SETLIST_COLUMNS)
        .in("id", picks.map((p) => p.id));
      if (!data || data.length === 0) return;
      const enriched = await enrichSetlists(data as unknown as Setlist[]);
      // enrichSetlists does not promise to preserve order, and the rotation IS
      // the order — slot 1 is this week's new work.
      const byId = new Map(enriched.map((e) => [e.id, e]));
      setFeatured(picks.map((p) => byId.get(p.id)).filter(Boolean) as SetlistWithMeta[]);
    };

    const fetchTrending = async () => {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { data } = await supabase
        .from("setlists")
        .select(SETLIST_COLUMNS)
        .eq("is_public", true)
        .gt("play_count", 0)
        .gte("updated_at", sevenDaysAgo)
        .order("play_count", { ascending: false })
        .limit(6);
      if (!data || data.length === 0) return;
      const enriched = await enrichSetlists(data as unknown as Setlist[]);
      setTrending(enriched);
    };

    fetchFeatured();
    fetchTrending();
  }, []);

  // Main fetch
  useEffect(() => {
    let stale = false;
    const fetchSetlists = async () => {
      setLoading(true);
      setVisibleCount(PAGE_SIZE);

      let query = supabase.from("setlists").select(SETLIST_COLUMNS, { count: "exact" }).eq("is_public", true);
      if (eraFilter !== "all") query = query.eq("era_id", eraFilter);

      let orderCol = "created_at";
      let asc = false;
      if (sortBy === "oldest") { orderCol = "created_at"; asc = true; }
      else if (sortBy === "most_played") { orderCol = "play_count"; }

      const listing = query.order(orderCol, { ascending: asc }).limit(200);
      const ranking = sortBy === "most_saved" ? await fetchTopSaved(100) : null;
      const { data: listed, count } = await listing;
      if (stale) return;
      if (!listed) { setLoading(false); return; }
      setTotalCount(count || listed.length);

      let data = listed;
      if (ranking && ranking.length > 0) {
        // A well-saved setlist older than the newest 200 is not in the listing,
        // so those are asked for by name. Everything unsaved follows, newest first.
        const have = new Set(listed.map((s) => s.id));
        const missing = ranking.map((r) => r.setlist_id).filter((id) => !have.has(id));
        if (missing.length > 0) {
          let rest = supabase.from("setlists").select(SETLIST_COLUMNS).eq("is_public", true).in("id", missing);
          if (eraFilter !== "all") rest = rest.eq("era_id", eraFilter);
          const { data: older } = await rest;
          if (stale) return;
          data = [...listed, ...(older ?? [])];
        }
        data = orderBySaves(data, ranking);
      } else if (sortBy === "most_saved" && !ranking) {
        // Couldn't ask. An empty ranking is an answer, and newest first is right for it.
        toast.error("Couldn't sort by saves just now, so here's the newest.");
      }

      const enriched = await enrichSetlists(data as unknown as Setlist[]);
      if (stale) return;
      setSetlists(enriched);
      setLoading(false);
    };
    fetchSetlists();
    return () => { stale = true; };
  }, [eraFilter, sortBy]);

  const enrichSetlists = async (data: Setlist[]): Promise<SetlistWithMeta[]> => {
    if (data.length === 0) return [];

    const ids = data.map((s) => s.id);
    const creatorIds = [...new Set(data.map((s) => s.creator_id))];
    const eraIds = [...new Set(data.map((s) => s.era_id).filter(Boolean))] as string[];

    // Parallel fetches — raise slot limit well above PostgREST default (1000)
    // to avoid truncating slots across many setlists, which would zero out
    // slot_count and hide setlists from the grid.
    const [slotsRes, profilesRes, erasRes] = await Promise.all([
      supabase
        .from("setlist_slots")
        .select("setlist_id, song_id, set_number, position")
        .in("setlist_id", ids)
        .order("set_number")
        .order("position")
        .limit(20000),
      supabase.from("profiles").select("user_id, display_name, avatar_url").in("user_id", creatorIds),
      eraIds.length > 0 ? supabase.from("eras").select("id, name").in("id", eraIds) : Promise.resolve({ data: [] as any[] }),
    ]);

    const profileMap = new Map((profilesRes.data || []).map((p) => [p.user_id, p]));
    const eraMap = new Map((erasRes.data || []).map((e) => [e.id, e.name]));

    // Get song titles for preview
    const allSongIds = [...new Set((slotsRes.data || []).map((s) => s.song_id))];
    const { data: songsData } = allSongIds.length > 0
      ? await supabase.from("songs").select("id, title").in("id", allSongIds).limit(20000)
      : { data: [] as any[] };
    const songMap = new Map((songsData || []).map((s) => [s.id, s.title]));

    // Group slots by setlist
    const slotsBySetlist = new Map<string, typeof slotsRes.data>();
    for (const slot of slotsRes.data || []) {
      if (!slotsBySetlist.has(slot.setlist_id)) slotsBySetlist.set(slot.setlist_id, []);
      slotsBySetlist.get(slot.setlist_id)!.push(slot);
    }

    return data.map((s) => {
      const profile = profileMap.get(s.creator_id);
      const sSlots = slotsBySetlist.get(s.id) || [];
      const previewSongs = sSlots
        .filter((sl) => sl.set_number === 1)
        .slice(0, 4)
        .map((sl) => songMap.get(sl.song_id) || "Unknown");

      return {
        ...s,
        slot_count: sSlots.length,
        creator_name: profile?.display_name || "Unknown Head",
        creator_avatar: profile?.avatar_url || null,
        era_name: s.era_id ? eraMap.get(s.era_id) || null : null,
        preview_songs: previewSongs,
      };
    });
  };

  const filtered = useMemo(() => {
    let result = setlists
      // Hide empty/untitled setlists from public browse
      .filter((s) => s.slot_count > 0 && s.title !== "Untitled Setlist");
    if (showFavoritesOnly) {
      result = result.filter((s) => isFavorite(s.id));
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (s) => s.title.toLowerCase().includes(q) || s.creator_name.toLowerCase().includes(q)
      );
    }
    return result;
  }, [setlists, search, showFavoritesOnly, isFavorite]);

  const visible = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  return (
    <PageLayout>
      <SiteHeader large>
        <DancingBearButton />
      </SiteHeader>

      {/* Featured Section */}
      {featured.length > 0 && (
        <section className="border-b border-border/30 py-6 sm:py-8">
          <div className="px-4 sm:px-6 max-w-6xl mx-auto">
            <div className="flex items-center gap-3 mb-4">
              <Zap className="w-4 h-4 text-primary" />
              <h2 className="font-display text-sm tracking-[0.2em] text-foreground/75 uppercase">Featured Setlists</h2>
            </div>
            <div className="overflow-x-auto scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0">
              <div className="flex gap-4 min-w-max sm:min-w-0 sm:grid sm:grid-cols-3">
                {featured.map((s) => (
                  <FeaturedCard key={s.id} setlist={s} onClick={() => navigate(`/setlist/${s.id}`)} />
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Trending Section */}
      {trending.length > 0 && (
        <section className="border-b border-border/30 py-6 sm:py-8">
          <div className="px-4 sm:px-6 max-w-6xl mx-auto">
            <div className="flex items-center gap-3 mb-4">
              <TrendingUp className="w-4 h-4 text-accent" />
              <h2 className="font-display text-sm tracking-[0.2em] text-foreground/75 uppercase">Trending This Week</h2>
            </div>
            <div className="overflow-x-auto scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0">
              <div className="flex gap-3 min-w-max sm:min-w-0 sm:grid sm:grid-cols-3 lg:grid-cols-6">
                {trending.map((s) => (
                  <TrendingCard key={s.id} setlist={s} onClick={() => navigate(`/setlist/${s.id}`)} />
                ))}
              </div>
            </div>
          </div>
        </section>
      )}


      <div className="border-b border-border/30 px-4 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {isAuthenticated && (
              <button
                onClick={() => setShowFavoritesOnly((p) => !p)}
                className={`h-9 px-3 rounded-md border transition-colors flex items-center gap-1.5 shrink-0 ${
                  showFavoritesOnly
                    ? "bg-primary/15 border-primary/40 text-primary"
                    : "bg-card/60 border-border text-muted-foreground hover:text-foreground hover:border-foreground/20"
                }`}
                title="Show favorites only"
              >
                <Heart className={`w-3.5 h-3.5 ${showFavoritesOnly ? "fill-primary" : ""}`} />
                <span className="font-body text-xs hidden sm:inline">Favorites</span>
              </button>
            )}
            <div className="relative flex-1 basis-full sm:basis-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search setlists or creators..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 bg-card/60 border-border text-card-foreground font-body text-sm h-9"
              />
            </div>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
              <SelectTrigger className="flex-1 sm:flex-none sm:w-[160px] bg-card/60 border-border text-card-foreground font-body text-xs h-9">
                <SortAsc className="w-3 h-3 mr-1 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-card border-border">
                <SelectItem value="newest" className="font-body text-xs">Newest</SelectItem>
                <SelectItem value="most_saved" className="font-body text-xs">Most Saved</SelectItem>
                <SelectItem value="most_played" className="font-body text-xs">Most Played</SelectItem>
                <SelectItem value="oldest" className="font-body text-xs">Oldest</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {/* Era chips */}
          <div className="overflow-x-auto scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0">
            <div className="flex gap-2 min-w-max">
              <button
                onClick={() => setEraFilter("all")}
                className={`px-3 py-1 text-xs font-body rounded-full border transition-colors whitespace-nowrap ${
                  eraFilter === "all"
                    ? "bg-primary/15 text-dead-gold border-primary/40"
                    : "border-border text-foreground/75 hover:text-foreground hover:border-foreground/20"
                }`}
              >
                All Eras
              </button>
              {eras.map((era) => {
                const color = getEraColor(era.name);
                const isActive = eraFilter === era.id;
                return (
                  <button
                    key={era.id}
                    onClick={() => setEraFilter(isActive ? "all" : era.id)}
                    className="px-3 py-1 text-xs font-body rounded-full border transition-colors whitespace-nowrap"
                    style={
                      isActive
                        ? { backgroundColor: `hsl(${color} / 0.15)`, color: `hsl(${color})`, borderColor: `hsl(${color} / 0.4)` }
                        : { borderColor: "hsl(var(--border))", color: "hsl(var(--foreground) / 0.75)" }
                    }
                  >
                    {era.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 px-4 sm:px-6 py-6">
        <div className="max-w-6xl mx-auto">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-52 bg-muted rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <CharlieMark size={60} />
              <p className="font-display text-xl text-foreground/75 mt-4">No setlists found</p>
              <p className="font-body text-sm text-foreground/75 mt-2">
                Be the first to create and share one!
              </p>
              <button
                onClick={() => navigate("/builder")}
                className="mt-6 px-6 py-2.5 bg-primary text-primary-foreground font-body text-sm rounded-lg hover:bg-primary/90 transition-colors"
              >
                Build a Setlist
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visible.map((setlist, i) => (
                  <SetlistCard
                    key={setlist.id}
                    setlist={setlist}
                    index={i}
                    onClick={() => navigate(`/setlist/${setlist.id}`)}
                    isFav={isFavorite(setlist.id)}
                    onToggleFav={handleToggleFavorite}
                  />
                ))}
              </div>
              {hasMore && (
                <div className="flex justify-center mt-8">
                  <button
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    className="px-8 py-2.5 rounded-full border border-border text-foreground/75 hover:text-foreground hover:border-foreground/30 font-body text-sm transition-colors"
                  >
                    Load More
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </PageLayout>
  );
};

/** Featured card — larger, more visual */
const FeaturedCard = ({ setlist, onClick }: { setlist: SetlistWithMeta; onClick: () => void }) => {
  const eraColor = getEraColor(setlist.era_name);
  return (
    <motion.div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      className="w-[280px] sm:w-auto shrink-0 text-left rounded-sm border border-border bg-card paper-grain overflow-hidden group hover:border-primary/60 transition-all duration-200 cursor-pointer"
      whileHover={{ y: -4 }}
    >
      <div className="h-1.5" style={{ background: `hsl(${eraColor})` }} />
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-3">
          {setlist.creator_avatar ? (
            <img src={setlist.creator_avatar} alt="" className="w-5 h-5 rounded-full object-cover" />
          ) : (
            <div className="w-5 h-5 rounded-full bg-muted" />
          )}
          <Link to={`/user/${setlist.creator_id}`} onClick={(e) => e.stopPropagation()} className="text-[11px] font-mono text-muted-foreground hover:text-primary transition-colors">{setlist.creator_name}</Link>
          <PlaySetlistButton setlistId={setlist.id} size="md" className="ml-auto" />
        </div>
        <h3 className="font-display text-lg text-card-foreground group-hover:text-primary transition-colors leading-tight line-clamp-2">
          {setlist.title}
        </h3>
        <div className="flex items-center gap-2 mt-3 flex-wrap">
          {setlist.era_name && (
            <EraTooltip eraName={setlist.era_name}>
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wide rounded-sm border cursor-help"
                style={{ borderColor: `hsl(${eraColor})`, color: `hsl(${eraColor})` }}
              >
                <EraMotif era={setlist.era_name} size={13} />
                {setlist.era_name}
              </span>
            </EraTooltip>
          )}
          <span className="text-[11px] font-mono text-muted-foreground">{setlist.slot_count} songs</span>
          {setlist.play_count > 0 && (
            <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-0.5">
              <Play className="w-2.5 h-2.5" /> {setlist.play_count} plays
            </span>
          )}
        </div>
        {setlist.preview_songs.length > 0 && (
          <div className="mt-3 pt-3 perforated">
            {setlist.preview_songs.map((name, i) => (
              <p key={i} className="text-xs font-mono text-muted-foreground leading-relaxed truncate">
                {name}
              </p>
            ))}
            {setlist.slot_count > 4 && (
              <p className="text-xs font-mono text-muted-foreground mt-0.5">
                + {setlist.slot_count - 4} more
              </p>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};

/** Standard setlist card */
const SetlistCard = ({ setlist, index, onClick, isFav, onToggleFav }: { setlist: SetlistWithMeta; index: number; onClick: () => void; isFav: boolean; onToggleFav: (id: string) => void }) => {
  const eraColor = getEraColor(setlist.era_name);
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.3) }}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      className="text-left rounded-sm border border-border bg-card paper-grain overflow-hidden group hover:border-primary/60 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
    >
      <div className="h-1" style={{ background: `hsl(${eraColor})` }} />
      <div className="p-4">
        {/* Creator row */}
        <div className="flex items-center gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {setlist.creator_avatar ? (
              <img src={setlist.creator_avatar} alt="" className="w-4 h-4 rounded-full object-cover" />
            ) : (
              <div className="w-4 h-4 rounded-full bg-muted" />
            )}
            <Link to={`/user/${setlist.creator_id}`} onClick={(e) => e.stopPropagation()} className="text-[11px] font-mono text-muted-foreground truncate hover:text-primary transition-colors py-1 -my-1 inline-block">{setlist.creator_name}</Link>
          </div>
          <PlaySetlistButton setlistId={setlist.id} size="sm" />
          <FavoriteButton isFavorite={isFav} onToggle={() => onToggleFav(setlist.id)} />
        </div>

        {/* Title */}
        <h3 className="font-display text-base text-card-foreground group-hover:text-primary transition-colors leading-tight line-clamp-2">
          {setlist.title}
        </h3>

        {/* Meta row */}
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          {setlist.era_name && (
            <EraTooltip eraName={setlist.era_name}>
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wide rounded-sm border cursor-help"
                style={{ borderColor: `hsl(${eraColor} / 0.35)`, color: `hsl(${eraColor})` }}
              >
                <EraMotif era={setlist.era_name} size={13} />
                {setlist.era_name}
              </span>
            </EraTooltip>
          )}
          <span className="text-[11px] font-mono text-muted-foreground">{setlist.slot_count} songs</span>
          {setlist.play_count > 0 && (
            <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-0.5">
              <Play className="w-2.5 h-2.5" /> {setlist.play_count} plays
            </span>
          )}
        </div>

        {/* Song preview */}
        {setlist.preview_songs.length > 0 && (
          <div className="mt-3 pt-2 perforated space-y-0.5">
            {setlist.preview_songs.map((name, i) => (
              <p key={i} className="text-xs font-mono text-muted-foreground truncate leading-relaxed">
                {name}
              </p>
            ))}
            {setlist.slot_count > setlist.preview_songs.length && (
              <p className="text-[10px] font-mono text-muted-foreground">
                ...and {setlist.slot_count - setlist.preview_songs.length} more
              </p>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};

/** Trending card — compact, play-count focused */
const TrendingCard = ({ setlist, onClick }: { setlist: SetlistWithMeta; onClick: () => void }) => {
  const eraColor = getEraColor(setlist.era_name);
  return (
    <motion.div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      className="w-[160px] sm:w-auto shrink-0 text-left rounded-lg border border-border bg-card/60 overflow-hidden group hover:border-accent/30 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer"
      whileHover={{ scale: 1.02 }}
    >
      <div className="h-0.5" style={{ background: `hsl(${eraColor} / 0.5)` }} />
      <div className="p-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-xs text-card-foreground group-hover:text-primary transition-colors leading-tight line-clamp-2">
              {setlist.title}
            </h3>
            <Link to={`/user/${setlist.creator_id}`} onClick={(e) => e.stopPropagation()} className="text-[9px] font-body text-muted-foreground mt-1 truncate block hover:text-primary transition-colors">{setlist.creator_name}</Link>
          </div>
          <PlaySetlistButton setlistId={setlist.id} size="sm" />
        </div>
        <div className="flex items-center gap-2 mt-2">
          <span className="text-[10px] font-body text-accent-foreground flex items-center gap-0.5">
            <Play className="w-2.5 h-2.5 fill-accent" /> {setlist.play_count} plays
          </span>
          <span className="text-[9px] font-body text-muted-foreground">{setlist.slot_count} songs</span>
        </div>
      </div>
    </motion.div>
  );
};

export default Browse;
