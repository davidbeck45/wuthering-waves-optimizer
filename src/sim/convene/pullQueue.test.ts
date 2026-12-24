// Wuthering Tools+ — several targets out of the same pulls: the chances worked out apart from the app's code (batch 36,
// research verdict P1), Ryan's own Monte Carlo, and the rules of a pool's pity.
import { describe, expect, it } from "vitest";
import { chanceWithin, featuredCost } from "./advisor";
import { queueChances, type QueueTarget } from "./pullQueue";

const resonator = (astritePulls: number, poolType = 1): QueueTarget => ({ kind: "resonator", poolType, alwaysFeatured: false, astritePulls });
const weapon = (astritePulls: number, poolType = 2): QueueTarget => ({ kind: "weapon", poolType, alwaysFeatured: true, astritePulls });
const pct = (chances: number[]): number[] => chances.map((c) => Number((c * 100).toFixed(2)));

describe("targets in order", () => {
  it.each([
    [60, 23.3, 4.8, 0.39],
    [80, 60.71, 12.26, 0.99],
    [100, 70.16, 24.33, 2.74],
    [120, 77.66, 35.73, 5.72],
    [160, 100, 73.35, 18.58],
    [200, 100, 88.01, 38.49],
  ])("%i pulls: a resonator, their weapon, another resonator", (pulls, ...expected) => {
    expect(pct(queueChances([resonator(pulls), weapon(pulls), resonator(pulls)], { pity: {} }))).toEqual(expected);
  });

  it("pity 40 with the guarantee, then the weapon from 0", () => {
    expect(pct(queueChances([resonator(80), weapon(80)], { pity: { 1: { pity: 40, guaranteed: true } } }))).toEqual([100, 38.39]);
  });

  it("one target is the advisor's own figure", () => {
    const pity = { 1: { pity: 33, guaranteed: false } };
    const cost = featuredCost({ alwaysFeatured: false, pity: 33, guaranteed: false, copies: 1 });
    expect(queueChances([resonator(70)], { pity })[0]).toBeCloseTo(chanceWithin(cost, 70), 12);
  });

  it("two targets of one pool use its pity once, two pools each their own", () => {
    const pity = { 1: { pity: 60, guaranteed: true }, 10: { pity: 60, guaranteed: true } };
    const two = featuredCost({ alwaysFeatured: false, pity: 60, guaranteed: true, copies: 2 });
    expect(queueChances([resonator(90), resonator(90)], { pity })[1]).toBeCloseTo(chanceWithin(two, 90), 10);
    expect(queueChances([resonator(90), resonator(90, 10)], { pity })[1]).toBeCloseTo(1, 10);
  });

  it("a Radiant Tide does not buy a weapon", () => {
    expect(queueChances([weapon(0)], { pity: {}, radiant: 80 })).toEqual([0]);
    expect(queueChances([weapon(0)], { pity: {}, forging: 80 })[0]).toBeCloseTo(1, 12);
    // tides for the resonator free the Astrite for the weapon
    expect(queueChances([resonator(80), weapon(80)], { pity: {}, radiant: 160 })[1]).toBeCloseTo(1, 10);
  });

  it("a target whose banner ends first has only the pulls of its own end, and holds back the ones after it", () => {
    const [first, both] = queueChances([resonator(20), weapon(200)], { pity: {} });
    expect(first).toBeCloseTo(chanceWithin(featuredCost({ alwaysFeatured: false, pity: 0, guaranteed: false, copies: 1 }), 20), 12);
    expect(both!).toBeLessThanOrEqual(first!);
    expect(both!).toBeCloseTo(first!, 10);
  });

  it("three wishes out of both tides and two dates: the simulated answer", () => {
    // 300,000 players drawn one pull at a time by a script of its own (not this code): 87.8 %, 78.6 %, 26.2 %
    const opts = { pity: { 1: { pity: 30, guaranteed: false }, 2: { pity: 12, guaranteed: false } }, radiant: 10, forging: 5 };
    const [a, b, c] = queueChances([resonator(100), weapon(140), resonator(140)], opts);
    expect(a!).toBeCloseTo(0.878, 2);
    expect(b!).toBeCloseTo(0.786, 2);
    expect(c!).toBeCloseTo(0.262, 2);
  });

  it("eight wishes are one short walk: a resonator's and a weapon's Astrite are one sum", () => {
    const mixed = [resonator(300), weapon(300), resonator(300), weapon(300), resonator(300), weapon(300), resonator(300), weapon(300)];
    const swapped = [...mixed].reverse();
    expect(queueChances(mixed, { pity: {} })[7]).toBeCloseTo(queueChances(swapped, { pity: {} })[7]!, 10);
    expect(queueChances(mixed, { pity: {}, radiant: 30, forging: 20 })[7]!).toBeGreaterThan(queueChances(mixed, { pity: {} })[7]!);
  });
});
