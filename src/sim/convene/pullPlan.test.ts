// Wuthering Tools+ — the pull plan's dates and what it keeps (batch 36, P1).
import { describe, expect, it } from "vitest";
import { wallClockMs } from "./banners";
import type { AdviceTarget } from "./advisor";
import { chosenEnd, decodePullPlan, emptyPullPlan, planEnds, unnamedTargets } from "./pullPlan";
import { decodeConvenePrefs } from "./prefs";

const target = (over: Partial<AdviceTarget>): AdviceTarget => ({ ...unnamedTargets(0)[0]!, bannerLabel: "4.0 Phase I", ...over });

describe("the days to save for", () => {
  for (const offset of [8, 1, -5]) {
    const now = wallClockMs("2026-12-24 12:00", offset);
    const phase = wallClockMs("2027-01-14 09:59", offset);
    const collab = wallClockMs("2027-02-01 11:59", offset);
    const ends = planEnds([target({ endMs: collab, poolType: 10 }), target({ endMs: phase }), target({ endMs: phase, poolType: 2 })], now, offset);

    it(`each banner's end once, on the server's day, then the version's (UTC offset ${offset})`, () => {
      expect(ends.map((e) => [e.value, e.what])).toEqual([
        ["2027-01-14", "4.0 Phase I"],
        ["2027-02-01", "the collab banners"],
        ["version", "version 4.0"],
      ]);
    });

    it(`the chosen one, the first by default, the player's own day to its last minute (UTC offset ${offset})`, () => {
      expect(chosenEnd("2027-02-01", ends, now, offset).endMs).toBe(collab);
      expect(chosenEnd(null, ends, now, offset).endMs).toBe(phase);
      expect(chosenEnd("2026-11-11", ends, now, offset).endMs).toBe(phase); // a banner that is gone
      expect(chosenEnd("own:2027-01-20", ends, now, offset).endMs).toBe(wallClockMs("2027-01-20 23:59", offset));
    });
  }

  it("the player's own day is over: the first banner's end again, not a day in the past", () => {
    const now = wallClockMs("2027-01-10 12:00", 8);
    const ends = planEnds([target({ endMs: wallClockMs("2027-01-14 09:59", 8) })], now, 8);
    expect(chosenEnd("own:2027-01-09", ends, now, 8).value).toBe("2027-01-14");
    expect(chosenEnd("own:2027-01-10", ends, now, 8).value).toBe("own:2027-01-10"); // today still counts
  });

  it("two banners that end on one day are one choice, to the later end", () => {
    const now = wallClockMs("2026-12-24 12:00", 8);
    const late = wallClockMs("2027-01-14 11:59", 8);
    const ends = planEnds([target({ endMs: late }), target({ endMs: wallClockMs("2027-01-14 09:59", 8) })], now, 8);
    expect(ends.map((e) => [e.value, e.endMs]).slice(0, -1)).toEqual([["2027-01-14", late]]);
  });

  it("past every date Kuro has given: four weeks", () => {
    const now = wallClockMs("2030-01-01 12:00", 8);
    expect(planEnds([], now, 8)).toEqual([]);
    expect(chosenEnd("version", [], now, 8).value).toBe("own:2030-01-29");
  });
});

describe("what is kept", () => {
  it("a plan comes back as it was, and older preferences have none", () => {
    const plan = { ...emptyPullPlan(), by: "own:2027-01-20", subscription: true, off: ["toa"], extra: 500, radiant: 3, targets: ["a|Anna"] };
    expect(decodeConvenePrefs(JSON.stringify({ v: 1, tab: "advisor", budgetAstrite: 4000, plan }))).toMatchObject({ budgetAstrite: 4000, plan });
    expect(decodeConvenePrefs(JSON.stringify({ v: 1, tab: "advisor", budgetAstrite: 4000 }))).not.toHaveProperty("plan");
  });

  it("a damaged one falls back field by field", () => {
    expect(decodePullPlan({ by: "own:soon", off: "x", extra: -5, radiant: "abc", forging: 1e9, targets: [1, "b|Weapon"] })).toEqual({ ...emptyPullPlan(), forging: 9999, targets: ["b|Weapon"] });
  });
});
