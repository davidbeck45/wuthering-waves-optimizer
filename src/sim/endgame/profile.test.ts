// @vitest-environment node
// The fork's enemy profile (vendor/wuwa_calc/src/shared/profile.ts) on the real engine, and the ToA floors run
// through the seam's worker protocol — on the synthetic account of engine/__fixtures__/syntheticAccount.ts.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { SYNTHETIC_ACCOUNT, SYNTHETIC_TEAM } from "../engine/__fixtures__/syntheticAccount";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { createRileyClient, type WorkerLike } from "../engine/rileyClient";
import { rileyHeadless, type HeadlessRiley } from "../engine/rileyNode";
import { fightCurve, type RileyEngine, type RileyPick, type RunError } from "../engine/rileyRun";
import { createRileyHandler } from "../engine/rileyWorker";
import { ELEMENTS, floorCurves, hasGear, resTable, touchesCrit, withFloorProfile, type Element, type FloorProfileSpec } from "./effects";
import { damageAt } from "./killTime";
import { chanceBy, killOdds } from "../critLuck/killOdds";
import { loadSeason, toaIndex } from "./toaData";
import { runToaCheck, seasonProfiles } from "./toaRun";

/* eslint-disable @typescript-eslint/no-explicit-any */
const LOAD = 60_000;

/** Totals the engine WITHOUT the profile hooks gave these picks on the synthetic account: the fork's bd1874c (Riley's
 *  c37c7f4 and the four `mine` / "My build" patches, not the profile one) from a pristine `git archive`, and Riley's own
 *  c37c7f4 for the two teams without a "My build" pick — all three to the cent. The profile must leave them untouched.
 *  (On 211d7d0 / the fork's 5227416 they were 91,720.01, 68,546.11 and 80,638.77; on c37c7f4 / the fork's 1451031
 *  81,608.68, 65,029.04 and 71,362.84; on the fork's 2df5c5c / 7636f6c = his 4745416 + the patches 81,874.48, 66,814.72 and
 *  79,720.13; on the fork's 641cbb7 = his f63d70a + the patches 81,773.3, 63,466.77 and 79,633.7, over a 2 minute fight.
 *  These are the fork's 5ba30cd = his 87afee7 + the patches, read off the engine itself: a fight of 4 rotations now, so
 *  DPS is the 4 rotations' damage over their own 105.75 / 100.52 / 103.02 s, with no cut tail; the Shorekeeper · Lynae
 *  · Iuno rotations are unchanged to the point, the other two moved by his retimed kits (Jinhsi, Suisui).)
 *  A team is found by its members (`keyOf`): his keys are positions in his list and move with his commits (t404 and
 *  t157 of his 7bcbb24 are t425 and t140 of his 211d7d0). A main-stat build is found by its name (`picksOf`): on his
 *  2aeccb8 (the fork's fd153a4) all three totals are still these to the cent, but Lynae's index 11 named
 *  "43311 CR ER ER atk atk" (an ER 3-cost build his 20c7af0 appends) where it named "43311 CD Spectro Spectro atk atk". */
const PINNED: Array<{ names: string[]; picks: PinnedPick[]; total: number; sectionTotals: number[] }> = [
  {
    names: ["Shorekeeper", "Lynae", "Iuno"],
    picks: [
      { weapon: 1, echo: 0, mainstat: "43311 HP ER ER hp hp", sequence: 2, refine: 4, matrix: false, highSubs: false, mySubs: false },
      { weapon: 0, echo: 1, mainstat: "43311 CD Spectro Spectro atk atk", sequence: 0, refine: 0, matrix: false, highSubs: false, mySubs: false },
      { weapon: 0, echo: 0, mainstat: "43311 CD Aero Aero atk atk", sequence: 0, refine: 0, matrix: false, highSubs: false, mySubs: true },
    ],
    total: 86309.39,
    sectionTotals: [2005458, 2373920, 2373920, 2373920],
  },
  {
    // Suoming's Electro team
    names: ["Shorekeeper", "Jinhsi", "Suoming"],
    picks: [
      { weapon: 1, echo: 2, mainstat: "43311 HP ER ER hp hp", sequence: 2, refine: 4, matrix: false, highSubs: false, mySubs: false },
      { weapon: 0, echo: 0, mainstat: "43311 CD Spectro Spectro atk atk", sequence: 0, refine: 0, matrix: false, highSubs: false, mySubs: false },
      { weapon: 0, echo: 0, mainstat: "43311 CD ATK Electro atk atk", sequence: 0, refine: 0, matrix: false, highSubs: false, mySubs: false },
    ],
    total: 63838.88,
    sectionTotals: [1556051, 1582397, 1708612, 1569811],
  },
  {
    // Xuanling's Havoc team
    names: ["Suisui", "Mortefi", "Xuanling"],
    picks: [
      { weapon: 0, echo: 0, mainstat: "43311 HP ER ER hp hp", sequence: 0, refine: 0, matrix: false, highSubs: false, mySubs: false },
      { weapon: 0, echo: 0, mainstat: "43311 CR Fusion Fusion atk atk", sequence: 6, refine: 0, matrix: false, highSubs: false, mySubs: false },
      { weapon: 0, echo: 0, mainstat: "43311 CD Havoc Havoc atk atk", sequence: 0, refine: 0, matrix: false, highSubs: false, mySubs: false },
    ],
    total: 79496.99,
    sectionTotals: [1965512, 2061276, 2076689, 2086038],
  },
];

/** A pick whose main stats are named, not indexed: his kit edits move a loadout's list (his 2aeccb8 took ER out of
 *  Lynae's and 26 more, his 20c7af0 appends the ER 3-costs last), and an index then names another build. */
type PinnedPick = Omit<RileyPick, "mainstat"> & { mainstat: string };

let h: HeadlessRiley;
let E: RileyEngine;
/** his key of PINNED[i], found by its three members in the order he lists them */
const keyOf = (i: number): string => {
  const names = PINNED[i]!.names.join("+");
  const key = h.teams.find((t) => t.members.map((m) => m.name).join("+") === names)?.key;
  if (!key) throw new Error(`wuwa_calc ${E.commit} has no team ${names}`);
  return key;
};
/** The app lists every kit of Riley's since Ryan's 3.8 (#685), so nothing is blocked on its own: the release guard is
 *  tested with one that holds a kit of his back, as the app's own list held Lily back until then. */
const HELD_BACK = "Lily";
const holdBack = (keys: string[]): string[] => [...new Set(keys.filter((k) => k === HELD_BACK))];
/** PINNED[i]'s picks on this engine: each named main-stat build at its index on the member's loadout today. */
const picksOf = (i: number): RileyPick[] => {
  const members = (E.model.TEAMS as Record<string, any[]>)[keyOf(i)]!;
  return PINNED[i]!.picks.map((p, j) => {
    const k = members[j]!.loadout.mainstats.findIndex((b: any) => b.name === p.mainstat);
    if (k < 0) throw new Error(`wuwa_calc ${E.commit}: ${members[j]!.name} has no main-stat build ${p.mainstat}`);
    return { ...p, mainstat: k };
  });
};
const at = (res: Partial<Record<Element, number>> = {}, level = 100, effects: FloorProfileSpec["effects"] = []): FloorProfileSpec => ({
  level,
  res: Object.fromEntries(ELEMENTS.map((el) => [el, res[el] ?? 20])) as Record<Element, number>,
  effects,
});
const run = (i: number, spec: FloorProfileSpec | null) =>
  withFloorProfile(E, spec, () => fightCurve(E, keyOf(i), picksOf(i), { account: SYNTHETIC_ACCOUNT, blocked: h.blocked }));

beforeAll(async () => {
  h = await rileyHeadless(SYNTHETIC_ACCOUNT);
  E = h.engine;
}, LOAD);

describe("the fork's enemy profile", () => {
  it("is a no-op unset: the three pinned teams total exactly what the unpatched engine gave", () => {
    expect(E.commit).toBe(WUWA_CALC_COMMIT);
    for (let i = 0; i < PINNED.length; i++) {
      const c = run(i, null);
      expect(c.total, keyOf(i)).toBe(PINNED[i]!.total);
      expect(c.sectionTotals, keyOf(i)).toEqual(PINNED[i]!.sectionTotals);
    }
  });

  it("set to the engine's own enemy (level 100, 20 % everywhere, no gear) changes nothing either", () => {
    for (let i = 0; i < PINNED.length; i++) expect(run(i, at()).total).toBe(PINNED[i]!.total);
  });

  it("puts the engine's own enemy back after every run — a traced run still matches the Wave 0 fixture byte for byte", () => {
    run(0, at({ Electro: 0 }, 90, [{ kind: "ramp", label: "ramp", start: 60, first: 5, step: 5, every: 5, cap: 60 }]));
    const fixture = readFileSync(new URL("../engine/__fixtures__/runLite.json", import.meta.url), "utf8");
    const best = h.bestFor(SYNTHETIC_TEAM)!;
    expect(JSON.stringify(h.tracedRun(best.teamKey, best.best!.picks))).toBe(JSON.stringify(JSON.parse(fixture)));
    expect(run(0, null).total).toBe(PINNED[0]!.total);
  });

  it("lowers Electro RES for an Electro team, not for a Havoc one", () => {
    const electro = run(1, at({ Electro: 10 }));
    const havoc = run(2, at({ Electro: 10 }));
    expect(electro.total).toBeGreaterThan(PINNED[1]!.total * 1.03);
    expect(havoc.total).toBe(PINNED[2]!.total);
  });

  it("fights a level-90 enemy for more damage than a level-100 one (less DEF)", () => {
    const l90 = run(0, at({}, 90));
    expect(l90.total).toBeGreaterThan(PINNED[0]!.total);
    expect(l90.total / PINNED[0]!.total).toBeLessThan(1.05);
  });

  it("plays a DMG-taken ramp on the fight clock: nothing before 60 s, more in every later loop", () => {
    const c = run(0, at({}, 100, [{ kind: "ramp", label: "ramp", start: 60, first: 5, step: 5, every: 5, cap: 60 }]));
    expect(c.sectionTotals[0]).toBe(PINNED[0]!.sectionTotals[0]);
    expect(c.sectionTotals[2]!).toBeGreaterThan(PINNED[0]!.sectionTotals[2]!);
    expect(c.sectionTotals[3]! / PINNED[0]!.sectionTotals[3]!).toBeGreaterThan(c.sectionTotals[2]! / PINNED[0]!.sectionTotals[2]!);
  });

  it("grants a team buff on every Intro", () => {
    const c = run(0, at({}, 100, [{ kind: "buff", label: "intro", on: "intro", stats: [{ stat: "totalDmg", value: 15 }], seconds: 20, target: "team" }]));
    expect(c.total).toBeGreaterThan(PINNED[0]!.total * 1.05);
  });

  it("plays Season 42's effects: every modelled row builds its Gear on the real engine and only ever adds damage", async () => {
    const season = await loadSeason(toaIndex.seasons.find((s) => s.season === 42)!);
    const floors = season.towers.flatMap((t) => t.floors);
    // one floor per effect set: the Resonant Tower, Hazard 1–2, Hazard 3–4, the Echoing Tower
    for (const id of ["resonant-4", "hazard-1", "hazard-3", "echoing-4"]) {
      const f = floors.find((x) => x.id === id)!;
      const effects = f.effects.flatMap((e) => e.model);
      const geared = effects.filter(hasGear);
      // the floor's RES changes on the engine's own 20 % enemy, at the floor's level: with and without the floor's Gear
      const bare = at(resTable({}, effects, 20), f.level);
      for (let i = 0; i < PINNED.length; i++) {
        const without = run(i, bare).total;
        const withGear = run(i, { ...bare, effects: geared }).total;
        if (!geared.length) expect(withGear, `${id} ${keyOf(i)}`).toBe(without);
        else expect(withGear, `${id} ${keyOf(i)}`).toBeGreaterThan(without);
      }
    }
    expect(floors.find((x) => x.id === "echoing-4")!.effects.flatMap((e) => e.model).filter(hasGear)).toEqual([]);
    // the two always-on lines, played from the team's first Intro Skill on (approximations): each adds on its own
    const row = (id: string, label: string) => floors.find((x) => x.id === id)!.effects.flatMap((e) => e.model).filter((m) => m.label === label);
    const critDmg = row("hazard-1", "Crit DMG +25%");
    const echoSkill = row("hazard-3", "+50% Echo Skill DMG");
    expect([critDmg.length, echoSkill.length]).toEqual([1, 1]);
    expect(touchesCrit(at({}, 100, critDmg))).toBe(true);
    for (let i = 0; i < PINNED.length; i++) {
      expect(run(i, at({}, 100, critDmg)).total, `Crit DMG ${keyOf(i)}`).toBeGreaterThan(PINNED[i]!.total * 1.02);
      expect(run(i, at({}, 100, echoSkill)).total, `Echo Skill ${keyOf(i)}`).toBeGreaterThanOrEqual(PINNED[i]!.total);
    }
    expect(PINNED.some((_, i) => run(i, at({}, 100, echoSkill)).total > PINNED[i]!.total)).toBe(true);
  }, LOAD);

  it("plays Season 43's effects: every modelled row builds its Gear on the real engine, the batch-24 words each doing what the game's line says", async () => {
    const season = await loadSeason(toaIndex.seasons.find((s) => s.season === 43)!);
    const floors = season.towers.flatMap((t) => t.floors);
    const rowsOf = (id: string) => floors.find((x) => x.id === id)!.effects.flatMap((e) => e.model);
    // one floor per effect set: the Resonant Tower, Hazard 1–2, Hazard 3–4, the Echoing Tower
    for (const id of ["resonant-4", "hazard-1", "hazard-3", "echoing-4"]) {
      const f = floors.find((x) => x.id === id)!;
      const geared = rowsOf(id).filter(hasGear);
      const bare = at(resTable({}, rowsOf(id), 20), f.level);
      for (let i = 0; i < PINNED.length; i++) {
        const without = run(i, bare).total;
        const withGear = run(i, { ...bare, effects: geared }).total;
        if (!geared.length) expect(withGear, `${id} ${keyOf(i)}`).toBe(without);
        else expect(withGear, `${id} ${keyOf(i)}`).toBeGreaterThan(without);
      }
    }
    expect(rowsOf("resonant-4").filter(hasGear)).toEqual([]);
    const row = (id: string, label: string) => {
      const found = rowsOf(id).filter((m) => m.label === label);
      expect(found, label).toHaveLength(1);
      return found;
    };
    const ratio = (i: number, effects: FloorProfileSpec["effects"]): number => run(i, at({}, 100, effects)).total / PINNED[i]!.total;
    const LYNAE = 0;
    const JINHSI = 1;
    const XUANLING = 2;

    // "Enemies take 20% more total DMG": every direct hit, a fifth more (a Negative Status tick does not read it)
    const taken = row("hazard-3", "Enemies take 20% more DMG");
    expect(ratio(LYNAE, taken)).toBeCloseTo(1.2, 4);
    expect(ratio(JINHSI, taken)).toBeCloseTo(1.2, 4);
    expect(ratio(XUANLING, taken)).toBeGreaterThan(1.19);
    expect(ratio(XUANLING, taken)).toBeLessThan(1.2);

    // "100% more total Tune Rupture DMG": only the team that ruptures (Lynae's) gains
    const rupture = row("hazard-3", "Tune Rupture DMG +100%");
    expect(ratio(LYNAE, rupture)).toBeGreaterThan(1.02);
    expect(run(JINHSI, at({}, 100, rupture)).total).toBe(PINNED[JINHSI]!.total);
    expect(run(XUANLING, at({}, 100, rupture)).total).toBe(PINNED[XUANLING]!.total);

    // "After a Resonator inflicts Havoc Bane, they deal 45% more total DMG for 30s": only Xuanling's Havoc team inflicts it
    const bane = row("hazard-3", "+45% DMG on inflicting Havoc Bane (30 s)");
    expect(ratio(XUANLING, bane)).toBeGreaterThan(1.25);
    expect(ratio(XUANLING, bane)).toBeLessThan(1.45);
    expect(run(LYNAE, at({}, 100, bane)).total).toBe(PINNED[LYNAE]!.total);
    expect(run(JINHSI, at({}, 100, bane)).total).toBe(PINNED[JINHSI]!.total);

    // "Casting Resonance Skill grants 30% Resonance Liberation DMG Bonus for 5s": never a loss, a real gain where a
    // Liberation follows a Resonance Skill closely
    const liberation = row("echoing-4", "Resonance Skill: Liberation DMG +30% (5 s)");
    for (let i = 0; i < PINNED.length; i++) expect(ratio(i, liberation), keyOf(i)).toBeGreaterThanOrEqual(1);
    expect(ratio(LYNAE, liberation)).toBeGreaterThan(1.03);

    // "All-Attribute RES +15%, removed when the enemies are affected by Negative Statuses": the table is raised to 35%
    // (65 / 80 of the damage into 20%); a team that inflicts no Negative Status fights that throughout, and the team
    // that does ignores the 15% from its first one on, which puts it back within a point of the unraised fight
    const wall = row("hazard-3", "Enemy RES +15% (every attribute)");
    const ends = row("hazard-3", "…gone once a Negative Status lands");
    const raised = at(resTable({}, wall, 20));
    expect(ELEMENTS.map((el) => raised.res[el])).toEqual([35, 35, 35, 35, 35, 35, 35]);
    for (const i of [LYNAE, JINHSI]) {
      expect(run(i, raised).total / PINNED[i]!.total, keyOf(i)).toBeCloseTo(0.8125, 3);
      expect(run(i, { ...raised, effects: ends }).total, keyOf(i)).toBe(run(i, raised).total);
    }
    expect(run(XUANLING, raised).total / PINNED[XUANLING]!.total).toBeLessThan(0.85);
    const back = run(XUANLING, { ...raised, effects: ends }).total / PINNED[XUANLING]!.total;
    expect(back).toBeGreaterThan(0.99);
    expect(back).toBeLessThanOrEqual(1);
    // the RES ignore reaches Crit nowhere: such a profile borrows the plain run's crits
    expect(touchesCrit({ ...raised, effects: ends })).toBe(false);
  }, LOAD);
});

describe("each hit's crit on a floor (the clear odds)", () => {
  const opts = () => ({ account: SYNTHETIC_ACCOUNT, blocked: h.blocked });
  const curve = (i: number, spec: FloorProfileSpec | null, spread: Parameters<typeof fightCurve>[4]) =>
    withFloorProfile(E, spec, () => fightCurve(E, keyOf(i), picksOf(i), opts(), spread));
  const critDmgBuff: FloorProfileSpec["effects"] = [{ kind: "buff", label: "crit", on: "intro", stats: [{ stat: "critDmg", value: 36 }], seconds: 20, target: "team" }];

  it("a traced curve is the untraced one plus every hit's crit, its damage summing to the curve", () => {
    for (let i = 0; i < PINNED.length; i++) {
      const plain = run(i, null);
      const traced = curve(i, null, "trace");
      expect(traced.points).toEqual(plain.points);
      const hits = traced.critHits!;
      expect(hits.length).toBeGreaterThan(100);
      expect(hits.reduce((s, x) => s + x[2], 0)).toBe(plain.points[plain.points.length - 1]![1]);
      for (const [, , avg, cr, cd] of hits) {
        expect(avg).toBeGreaterThan(0);
        expect(cr).toBeGreaterThanOrEqual(0);
        expect(cd).toBeGreaterThanOrEqual(100);
      }
    }
  }, 60_000);

  it("borrowed crits equal a profile's own wherever the floor leaves crit alone (RES, level, DMG Bonus, ATK)", () => {
    // (a DMG-taken ramp is borrowed too, but not compared here: a split press's hit log reads the ramp at another frame
    // than the hit itself, so a ramped trace's own crit figures are the blurred ones — the Shorekeeper team had 6 such hits of 600 on his 7bcbb24)
    const leaves: FloorProfileSpec[] = [
      at({ Electro: 0, Havoc: 50 }, 90),
      at({}, 100, [{ kind: "dmgBonus", label: "b", value: 30 }]),
      at({}, 100, [{ kind: "buff", label: "atk", on: "intro", stats: [{ stat: "atk", value: 20 }, { stat: "totalDmg", value: 10 }], seconds: 15, target: "team" }]),
    ];
    for (let i = 0; i < PINNED.length; i++) {
      const ref = curve(i, null, "trace");
      for (const spec of leaves) {
        expect(touchesCrit(spec)).toBe(false);
        const own = curve(i, spec, "trace");
        const borrowed = curve(i, spec, ref);
        expect(borrowed.points).toEqual(own.points);
        expect(borrowed.critHits!.map((x) => x.slice(0, 3))).toEqual(own.critHits!.map((x) => x.slice(0, 3)));
        // the same crit, to the floors' blur on a split press's logged figures (a few hundredths of a point)
        borrowed.critHits!.forEach((x, k) => {
          expect(Math.abs(x[3] - own.critHits![k]![3])).toBeLessThan(0.2);
          expect(Math.abs(x[4] - own.critHits![k]![4])).toBeLessThan(0.5);
        });
      }
    }
  }, 60_000);

  it("a floor buff on Crit DMG changes the crits, so such a profile is traced on its own", () => {
    const spec = at({}, 100, critDmgBuff);
    expect(touchesCrit(spec)).toBe(true);
    const ref = curve(0, null, "trace");
    const own = curve(0, spec, "trace");
    const sum = (c: typeof own) => c.critHits!.reduce((s, x) => s + x[4], 0);
    expect(sum(own)).toBeGreaterThan(sum(ref));
    // floorCurves traces it and borrows for the rest: the same as tracing each
    const specs = [at({ Electro: 10 }, 90), spec, at({}, 100, [{ kind: "dmgBonus", label: "b", value: 30 }])];
    const batch = floorCurves(E, keyOf(0), picksOf(0), specs, opts(), true);
    const traced = specs.map((sp) => curve(0, sp, "trace"));
    expect(batch[0]).toEqual(traced[0]);
    expect(batch[1]).toEqual(traced[1]);
    expect(batch[2]!.points).toEqual(traced[2]!.points);
    expect(batch[2]!.critHits).toEqual(curve(0, specs[2]!, batch[0]!).critHits);
  }, 60_000);

  it("odds on the real engine agree with a seeded Monte Carlo of the same hits", () => {
    // the fixture team's spread is a few big hits (Lynae at 87 % Crit Rate: most runs crit them), so a floor whose HP the
    // average deals by t is down by t in well over half the runs — the bell curve alone would say ~60 %
    const c = curve(0, null, "trace");
    for (const t of [20, 30, 60]) {
      const hp = damageAt(c, t);
      const odds = killOdds([{ hp, curve: c }])!;
      expect(odds.method).toBe("mixture");
      const mc = killOdds([{ hp, curve: c }], undefined, { method: "monteCarlo", samples: 4000, seed: 2 })!;
      for (const x of [t - 1, t, t + 1]) expect(Math.abs(chanceBy(mc, x)! - chanceBy(odds, x)!), `${t} s, read at ${x} s`).toBeLessThan(0.04);
    }
  }, 60_000);
});

describe("the floors through the worker protocol", () => {
  function inProcessWorker(engine: RileyEngine): WorkerLike {
    const w: WorkerLike = {
      onmessage: null,
      onerror: null,
      postMessage(message) {
        handle(structuredClone(message));
      },
      terminate() {},
    };
    const handle = createRileyHandler(engine, (msg) => setTimeout(() => w.onmessage?.({ data: structuredClone(msg) }), 0));
    return w;
  }

  it("answers `curves` per profile, memoised, and refuses a team with a member the app hasn't released", async () => {
    const client = createRileyClient({ createWorker: () => inProcessWorker(E), notInApp: holdBack });
    const specs = [null, at({ Electro: 10 })];
    const [plain, low] = await client.curves(keyOf(1), picksOf(1), specs, { account: SYNTHETIC_ACCOUNT });
    expect(plain!.total).toBe(PINNED[1]!.total);
    expect(low!.total).toBeGreaterThan(plain!.total);
    // the curve runs to the fight's end, the team DPS over it: since Riley's 87afee7 that is loop 3's handoff, where
    // the 4 rotations end (100.52 s for this team), and the curve's damage is theirs to the point (from his c37c7f4
    // to his f63d70a it ran to a 2-minute end, past the finished rotations, into one the cut stopped)
    const last = plain!.points[plain!.points.length - 1]!;
    expect(plain!.seconds).toBe(100.5167);
    expect(plain!.seconds).toBeCloseTo(plain!.sectionSeconds.reduce((a, b) => a + b, 0), 3);
    expect(last[1] / plain!.seconds).toBeCloseTo(plain!.total, 1);
    expect(last[1]).toBe(plain!.sectionTotals.reduce((a, b) => a + b, 0));
    const again = await client.curves(keyOf(1), picksOf(1), specs, { account: SYNTHETIC_ACCOUNT });
    expect(again[1]).toBe(low);
    const heldTeam = h.teams.find((t) => t.members.some((m) => m.appKey === HELD_BACK))!;
    await expect(client.curves(heldTeam.key, picksOf(0), [null], { account: SYNTHETIC_ACCOUNT })).rejects.toMatchObject({ reason: "notInApp" } satisfies Partial<RunError>);
    client.dispose();
  });

  it("runs the whole check on Season 43 too: floors with the game data's HP and RES and the batch-24 Gear, no team failing on one", async () => {
    const season = await loadSeason(toaIndex.seasons.find((s) => s.season === 43)!);
    const client = createRileyClient({ createWorker: () => inProcessWorker(E), notInApp: holdBack });
    const check = await runToaCheck(client, season, { account: SYNTHETIC_ACCOUNT, savedTeams: [{ name: "mine", characterIds: SYNTHETIC_TEAM }], limit: 4 });
    expect(check.candidates.length).toBeGreaterThan(0);
    const floors = seasonProfiles(season).byFloor;
    expect([...floors.keys()].sort()).toEqual(["echoing-4", "hazard-1", "hazard-2", "hazard-3", "hazard-4", "resonant-4"]);
    expect(check.results).toHaveLength(check.candidates.length * floors.size);
    for (const r of check.results) {
      expect(r.error, `${r.floorId} ${r.teamId}`).toBeUndefined();
      expect(r.seconds === null || (r.seconds > 0 && r.seconds <= 300), `${r.floorId} ${r.teamId}`).toBe(true);
      expect(r.odds?.q).toHaveLength(49);
    }
    client.dispose();
  }, LOAD);

  it("runs the whole check on the season's floors: every candidate timed on every timed floor, a held-back kit never among them", async () => {
    const season = await loadSeason(toaIndex.seasons[0]!);
    const client = createRileyClient({ createWorker: () => inProcessWorker(E), notInApp: holdBack });
    const check = await runToaCheck(client, season, { account: SYNTHETIC_ACCOUNT, savedTeams: [{ name: "mine", characterIds: SYNTHETIC_TEAM }], limit: 4 });
    expect(check.candidates.length).toBeGreaterThan(0);
    expect(check.candidates.find((c) => c.saved === "mine")).toBeTruthy();
    expect(check.candidates.flatMap((c) => c.appKeys)).not.toContain(HELD_BACK);
    const floors = seasonProfiles(season).byFloor;
    expect(check.results).toHaveLength(check.candidates.length * floors.size);
    for (const r of check.results) {
      expect(r.error).toBeUndefined();
      expect(r.seconds === null || (r.seconds > 0 && r.seconds <= 300)).toBe(true);
      // crit luck rides along: the median kill sits on the average one
      expect(r.odds?.q).toHaveLength(49);
      if (r.seconds !== null && r.seconds < 290) expect(chanceBy(r.odds, r.seconds + 3)!).toBeGreaterThan(0.5);
    }
    client.dispose();
  }, LOAD);
});
