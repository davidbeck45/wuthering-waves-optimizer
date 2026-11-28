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
import { spareErKeep, spareLockSets, spareReroll } from "./spareTransducers";
import { spareCandidates, spareErLossRows, spareRows } from "./spareView";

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

  it("keeps the build's Energy Regen, not the spare's line, where no need is known and the switch is on", () => {
    const on = { keepUnknownEr: true };
    // the worn echo holds 10.8, the spare none: no plan keeps the build whole
    expect(spareErKeep(on, 10.8, 0, null)).toEqual({ keepLine: false, erLoss: 10.8 });
    // the spare's line covers it: that line is the floor
    expect(spareErKeep(on, 10.8, 0, 12.4)).toEqual({ keepLine: true, erLoss: 0 });
    // a smaller line does not: still a loss with it kept
    expect(spareErKeep(on, 10.8, 0, 6.8).erLoss).toBeCloseTo(4, 9);
    // the worn echo holds none: the spare's line is free to go
    expect(spareErKeep(on, 0, 0, 12.4)).toEqual({ keepLine: false, erLoss: 0 });
    // an Energy Regen main stat on the spare counts
    expect(spareErKeep(on, 32, 32, null)).toEqual({ keepLine: false, erLoss: 0 });
    // switch off, or a need known: no rule
    expect(spareErKeep({}, 10.8, 0, null)).toEqual({ keepLine: false, erLoss: null });
    expect(spareErKeep({ erNeed: 120, keepUnknownEr: true }, 10.8, 0, null)).toEqual({ keepLine: false, erLoss: null });
  });

  it(
    "on the engine: a spare without Energy Regen in place of one with it is not advised with the switch on; a covering line is kept by every plan; a line the build does not have now may be re-rolled",
    async () => {
      const pass = await bestOwners(createLabSession(clone()), {}, quiet);
      const c = spareCandidates(pass).candidates[0];
      const target = { characterId: c.best!.characterId, slot: c.best!.slot };
      const wornId = String(c.best!.replacedEchoId);
      const lineAt = (rec: any, key: string): number => [1, 2, 3, 4, 5].find((n) => rec[`echoSubStatsType${n}`] === key) ?? 0;
      const setEr = (rec: any, value: number | null): void => {
        const at = lineAt(rec, "EnergyRegen");
        if (value == null) {
          if (!at) return;
          const free = SUBSTAT_KEYS.find((k) => k !== "EnergyRegen" && !lineAt(rec, k))!;
          rec[`echoSubStatsType${at}`] = free;
          rec[`echoSubStatsValue${at}`] = tier(free, 3);
          return;
        }
        // on a line that is no crit line, so the rest of the echo still reads as a damage echo
        const n = at || [1, 2, 3, 4, 5].find((i) => !/^Crit/.test(rec[`echoSubStatsType${i}`]))!;
        rec[`echoSubStatsType${n}`] = "EnergyRegen";
        rec[`echoSubStatsValue${n}`] = value;
      };
      const run = async (wornEr: number | null, spareEr: number | null, options: { keepUnknownEr?: true }) => {
        const acct = clone();
        const byId = (id: string) => acct.echoes.find((e: any) => e.echoId === id) as any;
        setEr(byId(wornId), wornEr);
        setEr(byId(c.echoId), spareEr);
        return spareReroll(createLabSession(acct), c.echoId, target, options, quiet);
      };
      const erField = (r: Awaited<ReturnType<typeof run>>) => r.advice.lines.find((l) => l.key === "EnergyRegen")?.field;

      // 1. no Energy Regen on the spare, 10.8 on the worn echo, no need known
      const lost = await run(10.8, null, { keepUnknownEr: true });
      expect(lost.erLoss).toBeGreaterThan(10);
      expect(spareRows([lost])).toHaveLength(0);
      expect(spareErLossRows([lost])).toHaveLength(1);
      const off = await run(10.8, null, {});
      expect(off.erLoss).toBeNull();
      expect(spareRows([off])).toHaveLength(1);

      // 2. the spare's 12.4 covers the worn echo's 10.8: every plan keeps it
      const covered = await run(10.8, 12.4, { keepUnknownEr: true });
      expect(covered.erLoss).toBe(0);
      const field = erField(covered)!;
      expect(covered.advice.lines.find((l) => l.field === field)?.erFloor).toBe(true);
      expect(covered.advice.plans.length).toBeGreaterThan(0);
      // every plan that keeps a line keeps this one (the plan that keeps none is shown, never advised)
      for (const plan of covered.advice.plans.filter((p) => p.locks > 0)) expect(plan.lockedFields).toContain(field);
      if (covered.advice.recommended) expect(covered.advice.recommended.lockedFields).toContain(field);

      // 3. the worn echo holds none: the spare's line is no floor, a plan may re-roll it
      const free = await run(null, 12.4, { keepUnknownEr: true });
      expect(free.erLoss).toBe(0);
      expect(free.advice.lines.find((l) => l.key === "EnergyRegen")?.erFloor).toBeFalsy();
      expect(free.advice.allPlans.some((p) => p.rerolledFields.includes(erField(free)!))).toBe(true);
    },
    T,
  );

  it(
    "with a need known: the spare's own Energy Regen line that holds the need up is never re-rolled, and a spare without one that leaves the build short reads the shortfall in its figures",
    async () => {
      const pass = await bestOwners(createLabSession(clone()), {}, quiet);
      const c = spareCandidates(pass).candidates[0];
      const target = { characterId: c.best!.characterId, slot: c.best!.slot };
      const wornId = String(c.best!.replacedEchoId);
      const lineAt = (rec: any, key: string): number => [1, 2, 3, 4, 5].find((n) => rec[`echoSubStatsType${n}`] === key) ?? 0;
      const setEr = (rec: any, value: number | null): void => {
        const at = lineAt(rec, "EnergyRegen");
        if (value == null) {
          if (!at) return;
          const free = SUBSTAT_KEYS.find((k) => k !== "EnergyRegen" && !lineAt(rec, k))!;
          rec[`echoSubStatsType${at}`] = free;
          rec[`echoSubStatsValue${at}`] = tier(free, 3);
          return;
        }
        const n = at || [1, 2, 3, 4, 5].find((i) => !/^Crit/.test(rec[`echoSubStatsType${i}`]))!;
        rec[`echoSubStatsType${n}`] = "EnergyRegen";
        rec[`echoSubStatsValue${n}`] = value;
      };
      const run = async (wornEr: number | null, spareEr: number | null, erNeed: number) => {
        const acct = clone();
        const byId = (id: string) => acct.echoes.find((e: any) => e.echoId === id) as any;
        setEr(byId(wornId), wornEr);
        setEr(byId(c.echoId), spareEr);
        return spareReroll(createLabSession(acct), c.echoId, target, { erNeed }, quiet);
      };

      // 1. the spare's 12.4 in the slot: the build has `have`; a need 5 points under it needs the line
      const probe = await run(12.4, 12.4, 1);
      const have = probe.advice.erHave!;
      expect(have).toBeGreaterThan(100);
      const held = await run(12.4, 12.4, have - 5);
      const er = held.advice.lines.find((l) => l.key === "EnergyRegen")!;
      expect(er.erFloor).toBe(true);
      for (const plan of held.advice.plans.filter((p) => p.locks > 0)) expect(plan.lockedFields).toContain(er.field);
      if (held.advice.recommended) expect(held.advice.recommended.lockedFields).toContain(er.field);
      expect(held.erLoss).toBeNull();

      // 2. no Energy Regen on the spare in place of the worn 10.8 the build needs: short with the spare in, and the
      //    figures carry it (the same spare reads lower against the need than with none)
      const loose = await run(10.8, null, 1);
      const short = await run(10.8, null, loose.advice.erHave! + 5);
      expect(short.advice.erHave!).toBeLessThan(short.advice.erNeed!);
      expect(short.asIs).toBeLessThan(loose.asIs);
      const best = (r: typeof short) => Math.max(0, ...r.advice.plans.map((p) => p.expectedGain));
      expect(best(short)).toBeLessThanOrEqual(best(loose) + 1e-12);
    },
    T,
  );
});
