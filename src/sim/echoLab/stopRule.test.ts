// Wuthering Tools+ Echo Lab — when to stop tuning (stopRule.ts), against the cheapest order there is: the same question
// worked backwards from +25, where at every fifth level the better of "one more line" and "feed it" is taken. That
// calculation is held to figures others published first, then the rule to it.
import { describe, expect, it } from "vitest";
import { FEED_TUNER_REFUND, TUNERS_PER_TUNE } from "../../echoes/levelingCost";
import { SUBSTAT_KEYS, type SubstatKey } from "../substats/substatWeights";
import { lineFactor, lineModel, type LineModel } from "./lineModel";
import { enumerateOutcomes, tierOdds, type NewLine } from "./rolls";
import { GO_ON_SHARE, costOfStopping, costToTheEnd, goOn, neededChance, newEcho, slotGoal, stateOf, winChance, type TuneGoal } from "./stopRule";

/** Tuners per better echo in the cheapest order of all. */
function cheapest(goal: TuneGoal): { tuners: number; echoes: number } {
  const refund = (lines: number): number => FEED_TUNER_REFUND * TUNERS_PER_TUNE * lines;
  let price = 1e4;
  for (let round = 0; round < 60; round++) {
    const seen = new Map<string, { win: number; cost: number }>();
    const walk = (tiers: number[], lines: number): { win: number; cost: number } => {
      if (lines === 5) return goal.wins(tiers) ? { win: 1, cost: 0 } : { win: 0, cost: -refund(5) };
      const key = `${lines}|${tiers.join("")}`;
      const known = seen.get(key);
      if (known) return known;
      const pool = 13 - lines;
      const deadLeft = goal.dead - (lines - tiers.filter(Boolean).length);
      const go = { win: 0, cost: TUNERS_PER_TUNE };
      const add = (w: number, next: { win: number; cost: number }): void => {
        go.win += w * next.win;
        go.cost += w * next.cost;
      };
      if (deadLeft > 0) add(deadLeft / pool, walk(tiers, lines + 1));
      goal.live.forEach((odds, i) => {
        if (!tiers[i]) odds.forEach((p, t) => add(p / pool, walk(tiers.map((x, j) => (j === i ? t + 1 : x)), lines + 1)));
      });
      const best = lines === 0 || price * go.win - go.cost > refund(lines) ? go : { win: 0, cost: -refund(lines) };
      seen.set(key, best);
      return best;
    };
    const run = walk(goal.live.map(() => 0), 0);
    const next = run.cost / run.win;
    if (Math.abs(next - price) < 1e-9 * next) return { tuners: next, echoes: 1 / run.win };
    price = next;
  }
  throw new Error("no price found");
}

/** a goal on which substats an echo has, whatever their values */
const wants = (live: number, wins: TuneGoal["wins"]): TuneGoal => ({ live: Array.from({ length: live }, () => [1]), dead: 13 - live, wins });
const count = (t: ArrayLike<number>, from: number, to = t.length): number => Array.from(t).slice(from, to).filter(Boolean).length;
const whilePossible = (p: number): boolean => p > 0;

describe("the calculation backwards from +25", () => {
  it("gives the wiki's Tuners for 1 to 5 wanted substats (Echo/Leveling, revision 93568)", () => {
    const wiki = [106, 235.5, 614.7, 2260.3, 14022];
    wiki.forEach((tuners, i) => {
      const n = i + 1;
      const got = cheapest(wants(n, (t) => count(t, 0) === n)).tuners;
      expect(Math.abs(got - tuners) / tuners, `${n} wanted`).toBeLessThan(0.001);
    });
  });

  it("gives a published example: both crit lines and one of two others, 388 / 461 / 571 Tuners", () => {
    const goal = wants(4, (t) => count(t, 0, 2) === 2 && count(t, 2) >= 1);
    expect(cheapest(goal).tuners).toBeCloseTo(388, 0);
    expect(costOfStopping(goal, whilePossible)!.tuners).toBeCloseTo(461, 0);
    expect(costToTheEnd(winChance(goal))!.tuners).toBeCloseTo(571, 0);
  });
});

describe("the rule", () => {
  const goals: Array<[string, TuneGoal]> = [
    ["both crit lines", wants(2, (t) => count(t, 0) === 2)],
    ["both crit lines and one of three", wants(5, (t) => count(t, 0, 2) === 2 && count(t, 2) >= 1)],
    ["both crit lines and two of three", wants(5, (t) => count(t, 0, 2) === 2 && count(t, 2) >= 2)],
    ["one crit line and two of three", wants(5, (t) => count(t, 0, 2) >= 1 && count(t, 2) >= 2)],
    [
      "high values: a crit score of 30",
      { live: [tierOdds("CritRate").probs, tierOdds("CritDMG").probs], dead: 11, wins: (t) => (t[0] ? 2 * tierOdds("CritRate").values[t[0] - 1] : 0) + (t[1] ? tierOdds("CritDMG").values[t[1] - 1] : 0) >= 30 },
    ],
  ];
  it.each(goals)("costs within 1 %% of the cheapest order: %s", (_name, goal) => {
    const rule = costOfStopping(goal)!;
    const best = cheapest(goal);
    expect(rule.tuners).toBeGreaterThanOrEqual(best.tuners - 1e-6);
    expect(rule.tuners / best.tuners).toBeLessThan(1.01);
    // and it is worth having: fewer Tuners than tuning every echo to the end, for more echoes started
    expect(rule.tuners).toBeLessThan(costToTheEnd(winChance(goal))!.tuners);
    expect(rule.echoes).toBeGreaterThan(1 / winChance(goal));
  });

  it("compares with a new echo's chance, and asks less of an echo the further it is", () => {
    expect(GO_ON_SHARE).toEqual([0.8, 0.8, 0.55, 0.4, 0.3]);
    expect(goOn(0.021, 0.012, 1)).toBe(true);
    expect(goOn(0.009, 0.012, 1)).toBe(false);
    expect(goOn(0.0066, 0.012, 2)).toBe(true);
    expect(neededChance(0.012, 4)).toBeCloseTo(0.0036, 12);
    expect(goOn(0, 0, 3), "nothing can win").toBe(false);
  });

  it("says so when nothing can win", () => {
    const never = wants(3, () => false);
    expect(winChance(never)).toBe(0);
    expect(costToTheEnd(0)).toBeNull();
    expect(costOfStopping(never)).toBeNull();
  });
});

/** a build's damage from its lines, simple enough to know the truth */
const CTX = 1000;
const damage = (lines: ReadonlyArray<{ key: string; value: number }>): number => {
  const v = (key: SubstatKey): number => lines.find((l) => l.key === key)?.value ?? 0;
  return CTX * (1 + v("ATK") / 100 + v("ATK_FLAT") / 1000) * (1 + (v("CritRate") / 100) * (1 + v("CritDMG") / 100) + v("CritDMG") / 200);
};
const model = async (): Promise<LineModel> => {
  const table = new Map(SUBSTAT_KEYS.map((key) => [key, tierOdds(key).values.map((value) => damage([{ key, value }]))] as const));
  return lineModel(CTX, table, async (lines) => damage(lines));
};

describe("a slot's goal, off the line model", () => {
  const worn = [
    { key: "CritRate", value: 8.1 },
    { key: "CritDMG", value: 16.2 },
    { key: "ATK", value: 7.9 },
  ];

  it("counts the chance as every outcome one by one does", async () => {
    const m = await model();
    const base = damage(worn);
    const goal = slotGoal(m, base);
    expect(goal.keys).toHaveLength(4);
    expect(goal.dead).toBe(9);
    // three lines open, two to come: small enough to count by hand
    const lines: NewLine[] = [{ key: "CritRate", value: 9.3 }, { key: "HP", value: 8.6 }, { key: "ATK_FLAT", value: 40 }];
    let truth = 0;
    for (const o of enumerateOutcomes(SUBSTAT_KEYS.filter((k) => !lines.some((l) => l.key === k)), 2)) if (CTX * lineFactor(m, [...lines, ...o.lines]) > base * (1 + 1e-6)) truth += o.p;
    expect(truth).toBeGreaterThan(0);
    expect(winChance(goal, stateOf(goal, lines))).toBeCloseTo(truth, 12);
  });

  it("is the average over the next line, from a new echo to the last one", async () => {
    const goal = slotGoal(await model(), damage(worn));
    let sum = 0;
    for (const key of SUBSTAT_KEYS) tierOdds(key).values.forEach((value, t) => (sum += (tierOdds(key).probs[t] / 13) * winChance(goal, stateOf(goal, [{ key, value }]))));
    expect(winChance(goal, newEcho(goal))).toBeCloseTo(sum, 12);
  });

  it("the very lines worn do not beat themselves", async () => {
    const goal = slotGoal(await model(), damage(worn));
    expect(goal.wins(stateOf(goal, worn).tiers)).toBe(false);
  });
});
