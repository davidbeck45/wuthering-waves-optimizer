// Wuthering Tools+ — the pull plan's income, against sums worked by hand (batch 36, research verdict P1): start on
// 2026-12-24 at 12:00 server time with that day and week done.
import { describe, expect, it } from "vitest";
import { wallClockMs } from "./banners";
import { incomeTotal, incomeUntil, type IncomeQuery } from "./income";
import { RULES } from "../today/rules";
import { matrixOpensMs } from "../today/durations";
import { resolveCycle } from "../today/cycleFeed";
import { pullsForAstrite } from "./advisor";

const at = (text: string, offsetHours: number): number => wallClockMs(text, offsetHours);

function query(until: string, offsetHours: number, over: Partial<IncomeQuery> = {}): IncomeQuery {
  const now = over.now ?? at("2026-12-24 12:00", offsetHours);
  return {
    now,
    end: at(until, offsetHours),
    offsetHours,
    subscription: false,
    cycles: RULES.cycles.map((rule) => ({ id: rule.id as "toa" | "ww", nextMs: resolveCycle(rule, null, now, offsetHours)!.nextMs, periodDays: rule.periodDays })),
    matrixOpens: [matrixOpensMs("4.0", offsetHours)!],
    ...over,
  };
}
const counts = (q: IncomeQuery): Record<string, number> => Object.fromEntries(incomeUntil(q).map((l) => [l.id, l.count]));

describe("steady income until a date", () => {
  // the server's own wall clock decides, so every region gives the same sum
  for (const offset of [8, 1, -5]) {
    it(`until Jan 14, 09:59 (UTC${offset >= 0 ? "+" : ""}${offset})`, () => {
      expect(counts(query("2027-01-14 09:59", offset))).toEqual({ daily: 21, weekly: 3, toa: 1, matrix: 1 });
      expect(incomeTotal(incomeUntil(query("2027-01-14 09:59", offset)))).toBe(2940);
      expect(incomeTotal(incomeUntil(query("2027-01-14 09:59", offset, { subscription: true })))).toBe(4830);
    });
    it(`until Feb 1, 11:59 (UTC${offset >= 0 ? "+" : ""}${offset}): the resets of that morning count, on lines of their own`, () => {
      const q = query("2027-02-01 11:59", offset);
      expect(counts(q)).toEqual({ daily: 39, weekly: 5, "weekly-late": 1, toa: 1, "toa-late": 1, ww: 1, matrix: 1 });
      expect(incomeUntil(q).find((l) => l.id === "toa-late")!.lateMs).toBe(at("2027-02-01 04:00", offset));
      expect(incomeTotal(incomeUntil(q))).toBe(6100);
      expect(incomeTotal(incomeUntil({ ...q, subscription: true }))).toBe(9610);
      expect(incomeTotal(incomeUntil(q), ["toa-late"])).toBe(5300);
    });
  }

  it("in pulls: 18 and 30 by Jan 14, 38 and 60 by Feb 1", () => {
    expect([2940, 4830, 6100, 9610].map(pullsForAstrite)).toEqual([18, 30, 38, 60]);
  });

  it("a reset at the very start or the very end does not count", () => {
    const reset = at("2027-01-04 04:00", 8);
    expect(counts(query("2027-01-04 04:00", 8, { now: at("2027-01-03 04:00", 8) }))).toEqual({});
    expect(counts(query("2027-01-04 04:01", 8, { now: reset - 60_000 }))).toEqual({ daily: 1, "weekly-late": 1, "toa-late": 1 });
    expect(counts(query("2027-01-05 03:00", 8, { now: reset }))).toEqual({});
  });

  it("an end that has passed gives nothing", () => {
    expect(incomeUntil(query("2026-12-20 04:00", 8))).toEqual([]);
  });
});
