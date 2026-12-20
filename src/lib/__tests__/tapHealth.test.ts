import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { buildTapHealthSql, toTapHealth, FIELD_MIN_TAPS, FIELD_WINDOW_DAYS } from "../../../supabase/functions/admin-users/taps.ts";
import AdminTapHealth, { readTapHealth } from "@/components/AdminTapHealth";

describe("field tap health", () => {
  it("queries the three tap events, a rolling 30 days, through the shared traffic filter", () => {
    const sql = buildTapHealthSql("FILTER_HERE");
    expect(sql).toContain("'play_requested', 'play_first_sound', 'play_failed'");
    // Owner decision 2026-12-20: 30 days, not 7 (about 100 taps a month).
    expect(FIELD_WINDOW_DAYS).toBe(30);
    expect(sql).toContain("timestamp >= now() - INTERVAL 30 DAY");
    expect(sql).not.toMatch(/INTERVAL 7 DAY/);
    expect(sql).toContain("FILTER_HERE");
    // Plan B's own taps are not fans' taps; their sound still serves the fan.
    expect(sql).toMatch(/event = 'play_requested' AND properties\.surface != 'plan_b'\) AS taps/);
    expect(sql).toMatch(/event = 'play_first_sound' AND toFloat\(properties\.ms\) <= 15000\) AS sounded/);
  });

  it("success is sounded over answered — abandoned taps are not failures", () => {
    const h = toTapHealth([{ taps: 120, abandoned: 20, sounded: 98, blocked: 1, planB: 3, p50: 900, p90: 2600 }]);
    expect(h).toMatchObject({ answered: 100, success: 0.98, p50Ms: 900, p90Ms: 2600, enoughToJudge: true });
  });

  it("is not judged under the field minimum", () => {
    expect(toTapHealth([{ taps: FIELD_MIN_TAPS, abandoned: 0, sounded: 99 }])?.enoughToJudge).toBe(false);
  });

  it("an unanswered query is null ('—'), never zeros; a quantile over nothing is no data, not 0 ms", () => {
    expect(toTapHealth(null)).toBeNull();
    expect(toTapHealth([{ taps: "x", abandoned: 0, sounded: 0 }])).toBeNull();
    expect(toTapHealth([{ taps: 0, abandoned: 0, sounded: 0, p50: NaN, p90: "nan" }])).toMatchObject({ success: null, p50Ms: null, p90Ms: null });
  });

  it("the card names the window the query uses, under the minimum and past it", () => {
    const under = { taps: 40, answered: 40, sounded: 39, blocked: 0, planB: 0, success: 0.975, p50Ms: 900, p90Ms: 2000, enoughToJudge: false };
    const { rerender } = render(createElement(AdminTapHealth, { taps: under, loading: false }));
    expect(screen.getByRole("heading").textContent).toBe(`Tap to sound (${FIELD_WINDOW_DAYS}d)`);
    expect(screen.getByText(new RegExp(`^Under 100 taps in ${FIELD_WINDOW_DAYS} days:`))).toBeTruthy();
    rerender(createElement(AdminTapHealth, { taps: { ...under, taps: 120, answered: 120, sounded: 118, enoughToJudge: true }, loading: false }));
    expect(screen.getByRole("heading").textContent).toBe(`Tap to sound (${FIELD_WINDOW_DAYS}d)`);
  });

  it("the page reads only a well-formed payload", () => {
    expect(readTapHealth({ taps: 5, answered: 5, sounded: 5, success: 1, enoughToJudge: false })).toMatchObject({ taps: 5, success: 1 });
    expect(readTapHealth({ taps: -1, answered: 5, sounded: 5 })).toBeNull();
    expect(readTapHealth(null)).toBeNull();
  });
});
