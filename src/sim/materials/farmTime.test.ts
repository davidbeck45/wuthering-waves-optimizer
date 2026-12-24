// "How long": the three sums worked by hand on 2026-12-24 (research/VERDICTS-farm.md, F1), then the edges.
import { describe, expect, it } from "vitest";
import table from "./data/materials.json";
import { costToMax, savedProgressOf, type CostToMax, type MaterialsData } from "./costToMax";
import { daysText, farmTime, needsOf, notCountedText, waveplatesText, weeklyText, type Activity, type FarmTime } from "./farmTime";

const data = table as unknown as MaterialsData;
const cost = (key: string, weapon: string | null, record?: Record<string, unknown>): CostToMax => costToMax(data, key, savedProgressOf({ weapon, ...record }), { from: record ? "saved" : "scratch" })!;
const time = (...args: Parameters<typeof cost>): FarmTime => farmTime(needsOf(cost(...args)))!;
const byActivity = (t: FarmTime): Partial<Record<Activity, number>> => Object.fromEntries(t.rows.map((r) => [r.activity, Math.round(r.waveplates)]));
const near = (t: FarmTime, want: Partial<Record<Activity, number>>, total: number, days: number): void => {
  const got = byActivity(t);
  expect(Object.keys(got)).toEqual(Object.keys(want));
  for (const [a, w] of Object.entries(want)) expect(Math.abs(got[a as Activity]! - w!), `${a}: ${got[a as Activity]} against ${w}`).toBeLessThanOrEqual(1);
  expect(Math.abs(t.waveplates - total)).toBeLessThanOrEqual(30);
  expect(Math.round(t.days)).toBe(days);
};

describe("farmTime, from level 1 to the top", () => {
  it("Anna with Nightmare's Desire: about 7,170 Waveplates, 30 days", () => {
    near(time("Anna", "NightmaresDesire"), { forgery: 2378, boss: 613, weekly: 520, resonatorExp: 1093, weaponExp: 929, credits: 1638 }, 7170, 30);
  });
  it("Lily with Cadenza, a 4-star weapon: about 6,800, 28 days", () => {
    near(time("Lily", "Cadenza"), { forgery: 2304, boss: 613, weekly: 520, resonatorExp: 1093, weaponExp: 725, credits: 1544 }, 6800, 28);
  });
  it("Mortefi without a weapon: about 5,150, 21 days", () => {
    near(time("Mortefi", null), { forgery: 1889, boss: 613, weekly: 520, resonatorExp: 1093, credits: 1038 }, 5150, 21);
  });
  it("26 weekly materials are 9 claims and 3 weekly resets", () => {
    const t = time("Anna", "NightmaresDesire");
    expect([t.weeklyClaims, t.resets]).toEqual([9, 3]);
    expect(weeklyText(t)).toBe("9 Weekly Challenge claims, 3 weekly resets");
  });
});

describe("farmTime, the edges", () => {
  it("names what it has no yield for (Rover's Mysterious Code), and counts every other resonator whole", () => {
    expect(time("RoverHavocFemale", null).uncounted).toEqual(["Mysterious Code"]);
    const missed = Object.keys(data.characters).filter((k) => !/^Rover/i.test(k) && time(k, null).uncounted.length);
    expect(missed).toEqual([]);
  });

  it("nothing left to pay takes no time", () => {
    const top = { characterLevel: "90", talents: { basic: 10, skill: 10, forte: 10, liberation: 10, intro: 10 }, weapons: { NightmaresDesire: { weaponLevel: "90" } } };
    expect(farmTime(needsOf(cost("Anna", "NightmaresDesire", top)))).toBeNull();
  });

  it("what the material claims bring along never pushes a Simulation run below nothing", () => {
    const talents = { basic: 6, skill: 6, forte: 6, liberation: 6, intro: 6 };
    const t = time("Anna", null, { characterLevel: "80", talents });
    expect(t.rows.every((r) => r.claims > 0)).toBe(true);
    const few = farmTime({ credits: 1000, resonatorExp: 10, weaponExp: 10, materials: [{ id: 41400364, name: "Boss", count: 16 }], weekly: new Set() })!;
    expect(few.rows.map((r) => r.activity)).toEqual(["boss"]);
    expect(few.waveplates).toBeCloseTo((16 / 4.504) * 60, 6);
  });

  it("from saved levels it counts what the total counts: the inherent skills and stat bonuses stay out", () => {
    const talents = { basic: 10, skill: 10, forte: 10, liberation: 10, intro: 9 };
    const saved = cost("Anna", null, { characterLevel: "90", talents });
    const t = farmTime(needsOf(saved))!;
    expect(notCountedText(saved, t)).toBe("the inherent skills and stat bonuses (the calculator does not save them)");
    expect(notCountedText(cost("Anna", null), time("Anna", null))).toBe("");
    expect([t.weeklyClaims, t.resets]).toEqual([1, 1]);
    expect(weeklyText(t)).toBe("1 Weekly Challenge claim, 1 weekly reset");
  });

  it("the words", () => {
    expect([0.4, 1.2, 29.9].map(daysText)).toEqual(["Under a day", "About 1 day", "About 30 days"]);
    expect([0.3, 47.4, 7171.2].map(waveplatesText)).toEqual(["1", "47", "7,170"]);
    expect(weeklyText({ weeklyClaims: 0, resets: 0 })).toBe("");
  });
});
