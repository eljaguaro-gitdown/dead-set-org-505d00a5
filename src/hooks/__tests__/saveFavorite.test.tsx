import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

const db = vi.hoisted(() => ({
  insert: vi.fn(async (_row: unknown): Promise<{ error: null | { code: string } }> => ({ error: null })),
  /** Answers the first read of the fan's saves when the test says so. */
  answer: (_rows: { setlist_id: string }[]) => {},
}));
vi.mock("@/hooks/useAuth", () => {
  const user = { id: "u" };
  return { useAuth: () => ({ user }) };
});
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      insert: db.insert,
      select: () => ({
        eq: () => new Promise((res) => { db.answer = (data) => res({ data, error: null }); }),
      }),
    }),
  },
}));

import { useFavorites } from "@/hooks/useFavorites";

beforeEach(() => { db.insert.mockReset().mockResolvedValue({ error: null }); });

describe("saveFavorite, for a save that waited on a sign-in", () => {
  it("is still saved when a read that started before it answers after it", async () => {
    const { result } = renderHook(() => useFavorites());
    await act(async () => { expect(await result.current.saveFavorite("s1")).toBe(true); });
    await act(async () => db.answer([{ setlist_id: "older" }]));
    await waitFor(() => expect(result.current.isFavorite("older")).toBe(true));
    expect(result.current.isFavorite("s1")).toBe(true);
  });

  it("counts one they had already saved as saved, and a real failure as not", async () => {
    const { result } = renderHook(() => useFavorites());
    db.insert.mockResolvedValueOnce({ error: { code: "23505" } });
    await act(async () => { expect(await result.current.saveFavorite("s1")).toBe(true); });
    expect(result.current.isFavorite("s1")).toBe(true);
    db.insert.mockResolvedValueOnce({ error: { code: "42501" } });
    await act(async () => { expect(await result.current.saveFavorite("s2")).toBe(false); });
    expect(result.current.isFavorite("s2")).toBe(false);
  });
});
