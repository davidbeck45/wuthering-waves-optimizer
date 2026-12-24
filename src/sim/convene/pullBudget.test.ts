// Wuthering Tools+ — one sum of the pulls for the Pull advisor and the Ask assistant (pullBudget.ts).
import { describe, expect, it } from "vitest";
import type { AdviceTarget } from "./advisor";
import { pullBudget } from "./pullBudget";
import { emptyPullPlan } from "./pullPlan";

const at = (iso: string): number => Date.parse(iso);
const target = (kind: AdviceTarget["kind"], endMs: number): AdviceTarget => ({ id: `${kind}|${endMs}`, bannerId: "b", bannerLabel: "4.0 Phase I", bannerTitle: null, endMs, poolType: kind === "weapon" ? 2 : 1, kind, alwaysFeatured: kind === "weapon", item: { name: kind, key: null } });
const first = target("resonator", at("2027-01-14T03:59:00Z"));
const later = target("weapon", at("2027-02-04T03:59:00Z"));
const none = { toa: null, ww: null };
const now = at("2026-12-24T12:00:00Z");
const base = { have: 1600, plan: emptyPullPlan(), targets: [first, later], now, offsetHours: 0, seasons: none };

describe("the pulls by a day", () => {
  it("counts what is there and what comes in by the first banner's end; tides only for their own kind", () => {
    const b = pullBudget({ ...base, plan: { ...emptyPullPlan(), radiant: 5, forging: 2 } });
    expect(b.end.endMs).toBe(first.endMs);
    expect(b.astrite).toBe(1600 + b.income);
    expect(b.pulls).toBe(Math.floor(b.astrite / 160));
    expect(b.pullsFor(first)).toBe(b.pulls + 5);
    // the later banner is counted to the plan's day, not to its own
    expect(b.pullsFor(later)).toBe(b.pulls + 2);
  });

  it("a plan that runs longer counts an earlier banner to that banner's own end", () => {
    const short = pullBudget(base);
    const long = pullBudget({ ...base, plan: { ...emptyPullPlan(), by: "own:2027-02-03" } });
    expect(long.income).toBeGreaterThan(short.income);
    expect(long.pullsFor(first)).toBe(short.pulls);
    expect(long.pullsFor(later)).toBe(long.pulls);
  });
});
