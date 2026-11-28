// Wuthering Tools+ Echo Lab — Transducers on spare echoes (spareTransducers.ts): first on a formula where the truth can
// be counted outcome by outcome (a spare measured against a worn echo 5 % better), then on the public test account
// against the real engine, the same tries on both sides, as lockSets.test.ts checks equipped echoes.
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/echoLabAccount.json";
import { SUBSTAT_KEYS, type SubstatKey } from "../substats/substatWeights";
import { bestOwners } from "./bestOwner";
import { createLabSession, type LabAccount } from "./core";
import { seededRandom } from "./fingerprint";
import { lineModel, lineTable } from "./lineModel";
import { lockSetReader, type HeldLine } from "./lockSets";
import { rerollPlans } from "./rerollAdvice";
import { enumerateOutcomes, sampleOutcome, tierOdds, type NewLine } from "./rolls";
import { spareLockSets, spareReroll } from "./spareTransducers";
import { spareCandidates } from "./spareView";

const account = fixture as unknown as LabAccount;
const clone = (): LabAccount => JSON.parse(JSON.stringify(account));
const quiet = { yieldMs: 0 };
const T = 60_000;

const tier = (key: SubstatKey, t: number): number => tierOdds(key).values[t];

/** the formula lockSets.test.ts counts on: ATK% and flat ATK in one part, a capped crit product, three DMG Bonuses */
const damage = (lines: ReadonlyArray<{ key: string; value: number }>): number => {
  const of = (key: SubstatKey): number => lines.find((l) => l.key === key)?.value ?? 0;
  const atk = 1000 * (1 + (40 + of("ATK")) / 100) + of("ATK_FLAT");
  const crit = 1 + (Math.min(100, 55 + of("CritRate")) / 100) * ((70 + of("CritDMG")) / 100);
  const bonus = 0.4 * (1 + (30 + of("ResonanceSkillDMGBonus")) / 100) + 0.3 * (1 + (30 + of("BasicAttackDMGBonus")) / 100) + 0.3 * (1 + (30 + of("HeavyAttackDMGBonus")) / 100);
  return atk * crit * bonus;
};

const SPARE: HeldLine[] = [
  { field: 1, key: "CritRate", value: tier("CritRate", 3) },
  { field: 2, key: "CritDMG", value: tier("CritDMG", 2) },
  { field: 3, key: "ATK", value: tier("ATK", 5) },
  { field: 4, key: "DEF_FLAT", value: tier("DEF_FLAT", 1) },
  { field: 5, key: "HP", value: tier("HP", 4) },
];

describe("A spare echo measured against the echo worn now, on a known formula", () => {
  it("reads the spare as it is at 1 / 1.05 − 1, and every plan's chance and gain against the worn echo", async () => {
    const worn = damage(SPARE) * 1.05;
    const ctx = damage([]);
    const model = await lineModel(ctx, await lineTable(ctx, async (key, value) => damage([{ key, value }])), async (ls) => damage(ls), 5);
    const full = (1 << SPARE.length) - 1;
    const anchors = new Float64Array(full + 1);
    for (let mask = 0; mask <= full; mask++) anchors[mask] = damage(SPARE.filter((_, i) => mask & (1 << i)));
    const reader = lockSetReader({ model, lines: SPARE, base: worn, baseIsEcho: false, anchors, seed: "spare" });
    const sets = { lines: SPARE.map((l) => ({ ...l })), base: worn, erNeed: null, erHave: null, anchors, reader };
    // the baseline: the spare as it is against the worn echo
    expect(anchors[full] / worn - 1).toBeCloseTo(1 / 1.05 - 1, 12);
    const { allPlans, plans } = await rerollPlans(sets, {}, quiet);
    expect(allPlans).toHaveLength(31);
    // keep the two crit lines: count every outcome against the worn echo
    const plan = allPlans.find((p) => p.lockedFields.join() === "1,2")!;
    const kept = SPARE.slice(0, 2);
    let p = 0;
    let gain = 0;
    for (const o of enumerateOutcomes(
      SUBSTAT_KEYS.filter((k) => !kept.some((l) => l.key === k)),
      3,
    )) {
      const d = damage([...kept, ...o.lines]) / worn - 1;
      if (d > 1e-9) {
        p += o.p;
        gain += d * o.p;
      }
    }
    expect(plan.pImprove).toBeCloseTo(p, 9);
    expect(plan.expectedGain).toBeCloseTo(gain, 9);
    // a line's worth is read against the spare as it is, not the worn echo: dead lines are worth nothing
    const { lines } = await rerollPlans(sets, {}, quiet);
    expect(lines.find((l) => l.key === "HP")!.worth).toBeCloseTo(0, 12);
    expect(plans.map((x) => x.locks)).toEqual([4, 3, 2, 1, 0]);
  });
});

describe("Spare echoes on the public test account, against the engine", () => {
  it(
    "lands each re-rolled spare within 0.03 points of the build scored by the engine, the same tries on both sides",
    async () => {
      const session = createLabSession(clone());
      const pass = await bestOwners(session, {}, quiet);
      const { candidates } = spareCandidates(pass);
      expect(candidates.length).toBeGreaterThanOrEqual(3);
      const rng = seededRandom("spare-engine-check");
      let worst = 0;
      let flips = 0;
      let tries = 0;
      for (const e of candidates.slice(0, 3)) {
        const target = { characterId: e.best!.characterId, slot: e.best!.slot };
        const sets = await spareLockSets(session, e.echoId, target, {}, quiet);
        const result = await spareReroll(session, e.echoId, target, {}, quiet);
        // the spare as it is reads what the pass's swap said
        expect(result.asIs).toBeCloseTo(e.best!.gain, 9);
        expect(result.asIs).toBeLessThanOrEqual(0);
        expect(result.replacedEchoId).toBe(e.best!.replacedEchoId);
        for (const plan of result.advice.plans) {
          const mask = sets.lines.reduce((m, l, i) => (plan.lockedFields.includes(l.field) ? m | (1 << i) : m), 0);
          const kept = sets.lines.filter((_, i) => mask & (1 << i));
          const pool = SUBSTAT_KEYS.filter((k) => !kept.some((l) => l.key === k));
          for (let i = 0; i < 12; i++) {
            const fresh: NewLine[] = sampleOutcome(rng, pool, sets.lines.length - kept.length);
            const engine = (await sets.scoreLines([...kept, ...fresh])) / sets.base - 1;
            const model = sets.reader.changeOf(mask, fresh);
            worst = Math.max(worst, Math.abs(model - engine));
            if (engine > 1e-9 !== model > 1e-9) flips += 1;
            tries += 1;
          }
        }
      }
      expect(tries).toBe(180);
      expect(worst).toBeLessThan(3e-4);
      expect(flips).toBeLessThanOrEqual(2);
    },
    T,
  );

  it(
    "refuses an echo the target already wears, and one that is not fully tuned",
    async () => {
      const session = createLabSession(clone());
      const galbrena = account.characters.Galbrena as any;
      const worn = String(galbrena.echoes[1].echoId);
      await expect(spareReroll(session, worn, { characterId: "Galbrena", slot: 1 }, {}, quiet)).rejects.toThrow(/already wears/);
      const short = clone();
      const echo = short.echoes.find((x: any) => x.echoId !== worn) as any;
      delete echo.echoSubStatsType5;
      delete echo.echoSubStatsValue5;
      await expect(spareReroll(createLabSession(short), echo.echoId, { characterId: "Galbrena", slot: 1 }, {}, quiet)).rejects.toThrow(/4 of 5 lines/);
    },
    T,
  );
});
