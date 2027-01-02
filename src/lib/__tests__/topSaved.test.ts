import { describe, it, expect, vi, beforeEach } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

import { fetchTopSaved, orderBySaves } from "@/lib/topSaved";

beforeEach(() => { rpc.mockReset(); });

describe("fetchTopSaved", () => {
  it("asks for the totals and reads the count as a number", async () => {
    rpc.mockResolvedValue({ data: [{ setlist_id: "a", save_count: "3" }], error: null });
    expect(await fetchTopSaved(8)).toEqual([{ setlist_id: "a", save_count: 3 }]);
    expect(rpc).toHaveBeenCalledWith("top_saved_setlists", { p_limit: 8 });
  });

  it("tells nothing saved apart from could not ask", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await fetchTopSaved(8)).toEqual([]);
    // Before the migration is applied the function does not exist.
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    expect(await fetchTopSaved(8)).toBeNull();
    rpc.mockRejectedValue(new Error("offline"));
    expect(await fetchTopSaved(8)).toBeNull();
  });
});

describe("orderBySaves", () => {
  it("puts ranked rows first in rank order and leaves the rest as they came", () => {
    const rows = ["new", "b", "older", "a"].map((id) => ({ id }));
    const ranking = [{ setlist_id: "a", save_count: 3 }, { setlist_id: "b", save_count: 1 }, { setlist_id: "gone", save_count: 1 }];
    expect(orderBySaves(rows, ranking).map((r) => r.id)).toEqual(["a", "b", "new", "older"]);
  });
});
