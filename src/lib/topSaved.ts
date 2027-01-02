import { supabase } from "@/integrations/supabase/client";

/**
 * Community setlists ranked by saves.
 *
 * `favorites` is private to each fan, so the ranking comes from a database
 * function that returns totals and nothing else
 * (supabase/migrations/20270102120000_top_saved_setlists.sql). A maker's save
 * of their own setlist does not count.
 *
 * Returns null when the ranking could not be read: no connection, or the
 * migration has not been applied yet. That is different from an empty list,
 * and a caller must not print "nobody saved anything" for it.
 */
export interface SavedRank {
  setlist_id: string;
  save_count: number;
}

// The generated types learn this function when they are next regenerated.
type LooseRpc = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: SavedRank[] | null; error: unknown }>;
};

export const fetchTopSaved = async (limit: number): Promise<SavedRank[] | null> => {
  try {
    const { data, error } = await (supabase as unknown as LooseRpc).rpc("top_saved_setlists", { p_limit: limit });
    if (error || !data) return null;
    return data.map((r) => ({ setlist_id: r.setlist_id, save_count: Number(r.save_count) }));
  } catch {
    return null;
  }
};

/** Ranked rows first, in rank order; everything else keeps the order it came in. */
export const orderBySaves = <T extends { id: string }>(rows: T[], ranking: SavedRank[]): T[] => {
  const place = new Map(ranking.map((r, i) => [r.setlist_id, i]));
  return rows
    .map((row, i) => ({ row, i, rank: place.get(row.id) ?? Infinity }))
    .sort((a, b) => (a.rank === b.rank ? a.i - b.i : a.rank - b.rank))
    .map(({ row }) => row);
};
