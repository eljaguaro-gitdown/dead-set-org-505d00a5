import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export const useFavorites = () => {
  const { user } = useAuth();
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  /** Saved while the first read was still on its way, which would not list them. */
  const savedHere = useRef(new Set<string>());

  useEffect(() => {
    if (!user) {
      savedHere.current.clear();
      setFavoriteIds(new Set());
      return;
    }

    const fetchFavorites = async () => {
      setLoading(true);
      const { data } = await supabase
        .from("favorites")
        .select("setlist_id")
        .eq("user_id", user.id);

      if (data) {
        setFavoriteIds(new Set([...data.map((f) => f.setlist_id), ...savedHere.current]));
      }
      setLoading(false);
    };

    fetchFavorites();
  }, [user]);

  const toggleFavorite = useCallback(
    async (setlistId: string) => {
      if (!user) return false;

      const isFav = favoriteIds.has(setlistId);
      savedHere.current.delete(setlistId);

      // Optimistic update
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (isFav) next.delete(setlistId);
        else next.add(setlistId);
        return next;
      });

      if (isFav) {
        const { error } = await supabase
          .from("favorites")
          .delete()
          .eq("user_id", user.id)
          .eq("setlist_id", setlistId);

        if (error) {
          // Revert
          setFavoriteIds((prev) => new Set(prev).add(setlistId));
          return false;
        }
      } else {
        const { error } = await supabase
          .from("favorites")
          .insert({ user_id: user.id, setlist_id: setlistId });

        if (error) {
          // Revert
          setFavoriteIds((prev) => {
            const next = new Set(prev);
            next.delete(setlistId);
            return next;
          });
          return false;
        }
      }
      return true;
    },
    [user, favoriteIds]
  );

  /**
   * Save, never un-save. For finishing a save that was waiting on a sign-in:
   * the list of saves may not have loaded yet, so a toggle could not know
   * which way to go. Already saved counts as done.
   */
  const saveFavorite = useCallback(
    async (setlistId: string) => {
      if (!user) return false;
      const { error } = await supabase
        .from("favorites")
        .insert({ user_id: user.id, setlist_id: setlistId });
      if (error && error.code !== "23505") return false;
      savedHere.current.add(setlistId);
      setFavoriteIds((prev) => new Set(prev).add(setlistId));
      return true;
    },
    [user]
  );

  const isFavorite = useCallback(
    (setlistId: string) => favoriteIds.has(setlistId),
    [favoriteIds]
  );

  return { favoriteIds, isFavorite, toggleFavorite, saveFavorite, loading, isAuthenticated: !!user };
};
