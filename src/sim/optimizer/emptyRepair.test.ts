// Wuthering Tools+: which minimum is out of reach, and what each offer leads to. "Loadouts" here are plain stat lists,
// so a test can check an offer by asking whether any loadout meets the rows it leaves.
import { describe, expect, it } from "vitest";
import { meetsMinStatThreshold } from "../../calculator/meetsMinStatThreshold";
import { applyOffer, asTyped, findUnreachable, floorText, floorsOf, type EmptyFinding, type SearchMost, type StatRow } from "./emptyRepair";

type Loadout = Record<string, number>;
const meets = (l: Loadout, rows: Array<{ stat: string; value: number }>): boolean => rows.every((r) => meetsMinStatThreshold(l[r.stat], r.value, r.stat));
const searches = (loadouts: Loadout[]): { most: SearchMost; count: () => number } => {
  let n = 0;
  return {
    count: () => n,
    most: async (stat, rows) => {
      n += 1;
      const left = loadouts.filter((l) => meets(l, rows)).map((l) => l[stat]!);
      return left.length ? Math.max(...left) : null;
    },
  };
};
const row = (stat: string | null, minValue: string | null, id = String(stat)): StatRow => ({ id, stat, minValue });
/** every offer gives at least one row, as the button promises */
const allLead = (loadouts: Loadout[], rows: StatRow[], finding: EmptyFinding | null): boolean =>
  !!finding?.offers.length && finding.offers.every((o) => loadouts.some((l) => meets(l, floorsOf(applyOffer(rows, o)))));

const POOL: Loadout[] = [
  { energyRegen: 1.31296, totalCritRate: 0.5, totalAtk: 2000.7, basicAttackDMGBonus: 10 },
  { energyRegen: 1.2, totalCritRate: 0.7, totalAtk: 2100.2, basicAttackDMGBonus: 10 },
  { energyRegen: 1, totalCritRate: 0.9, totalAtk: 1900, basicAttackDMGBonus: 30 },
];

describe("findUnreachable", () => {
  it("one minimum too high: what the echoes reach, rounded down, and both ways on", async () => {
    const rows = [row(null, null), row("energyRegen", "140")];
    const s = searches(POOL);
    const found = await findUnreachable(rows, s.most);
    expect(found).toEqual({
      asked: [{ stat: "energyRegen", value: 140 }],
      short: [{ stat: "energyRegen", value: 140, reach: 131.2 }],
      offers: [{ kind: "set", floor: { stat: "energyRegen", value: 131.2 } }, { kind: "drop", stats: ["energyRegen"] }],
    });
    expect(s.count()).toBe(1);
    expect(allLead(POOL, rows, found)).toBe(true);
  });

  it("one too high beside another: the offer holds with the other one kept", async () => {
    const rows = [row("energyRegen", "140"), row("totalCritRate", "65")];
    const found = await findUnreachable(rows, searches(POOL).most);
    expect(found!.short).toEqual([{ stat: "energyRegen", value: 140, reach: 131.2 }]);
    expect(found!.offers[0]).toEqual({ kind: "set", floor: { stat: "energyRegen", value: 120 } });
    expect(allLead(POOL, rows, found)).toBe(true);
  });

  it("two that clash: each can go, none is blamed", async () => {
    const rows = [row("energyRegen", "130"), row("totalCritRate", "80")];
    const found = await findUnreachable(rows, searches(POOL).most);
    expect(found!.short).toEqual([]);
    expect(found!.offers).toEqual([{ kind: "drop", stats: ["energyRegen"] }, { kind: "drop", stats: ["totalCritRate"] }]);
    expect(allLead(POOL, rows, found)).toBe(true);
  });

  it("three: only an offer that leads somewhere is made", async () => {
    const rows = [row("energyRegen", "130"), row("totalCritRate", "80"), row("totalAtk", "2000")];
    const found = await findUnreachable(rows, searches(POOL).most);
    // without ATK the other two still clash
    expect(found!.offers).toEqual([{ kind: "drop", stats: ["totalCritRate"] }]);
    expect(allLead(POOL, rows, found)).toBe(true);
    const deep = [...rows.slice(0, 2), row("totalAtk", "2100")];
    const none = await findUnreachable(deep, searches(POOL).most);
    expect(none!.offers).toEqual([{ kind: "drop", stats: ["energyRegen", "totalCritRate", "totalAtk"] }]);
  });

  it("two out of reach go together", async () => {
    const rows = [row("energyRegen", "140"), row("totalAtk", "3000"), row("totalCritRate", "80")];
    const found = await findUnreachable(rows, searches(POOL).most);
    expect(found!.short.map((f) => [f.stat, f.reach])).toEqual([["energyRegen", 131.2], ["totalAtk", 2100]]);
    expect(found!.offers).toEqual([{ kind: "drop", stats: ["energyRegen", "totalAtk"] }]);
    expect(allLead(POOL, rows, found)).toBe(true);
  });

  it("a minimum the optimizer has no target for is not named", async () => {
    const rows = [row("basicAttackDMGBonus", "50")];
    const s = searches(POOL);
    expect(await findUnreachable(rows, s.most)).toEqual({ asked: [{ stat: "basicAttackDMGBonus", value: 50 }], short: [], offers: [{ kind: "drop", stats: ["basicAttackDMGBonus"] }] });
    expect(s.count()).toBe(0);
    const beside = await findUnreachable([...rows, row("energyRegen", "110")], searches(POOL).most);
    expect(beside).toMatchObject({ short: [], offers: [{ kind: "drop", stats: ["basicAttackDMGBonus", "energyRegen"] }] });
  });

  it("says nothing without a minimum, for one that can be met, and when there are no loadouts at all", async () => {
    expect(await findUnreachable([row(null, null)], searches(POOL).most)).toBeNull();
    expect(await findUnreachable([row("energyRegen", "110")], searches(POOL).most)).toBeNull();
    expect(await findUnreachable([row("energyRegen", "110")], searches([]).most)).toBeNull();
  });
});

describe("the rows and figures", () => {
  it("two rows of one stat are one minimum, the higher; an offer changes both and leaves the blank row", () => {
    const rows = [row("energyRegen", "120", "a"), row(null, null, "b"), row("energyRegen", "140", "c")];
    expect(floorsOf(rows)).toEqual([{ stat: "energyRegen", value: 140 }]);
    expect(applyOffer(rows, { kind: "set", floor: { stat: "energyRegen", value: 118.4 } })).toEqual([row("energyRegen", "118.4", "a"), row(null, null, "b"), row("energyRegen", "118.4", "c")]);
    expect(applyOffer(rows, { kind: "drop", stats: ["energyRegen"] })).toEqual([row(null, null, "b")]);
  });
  it("is typed the way the player types it, and met by what it was read from", () => {
    for (const most of [1.31296, 1.1, 1.1099999999, 0.999]) expect(meetsMinStatThreshold(most, asTyped("energyRegen", most), "energyRegen")).toBe(true);
    expect(asTyped("totalAtk", 2100.9)).toBe(2100);
    expect([floorText({ stat: "energyRegen", value: 131.2 }), floorText({ stat: "totalAtk", value: 2100 })]).toEqual(["131.2%", "2,100"]);
  });
});
