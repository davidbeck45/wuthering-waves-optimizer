// Wuthering Tools+ Echo Lab — Transducers on spare echoes (batch 8, lane `spare`): a fully tuned 5-star echo nobody
// wears, re-rolled with some lines kept, measured against the echo its best owner wears in that slot.
//
// A Transducer on a spare only pays if the result is then worn, so every figure is against the build as it is (the echo
// worn now in the slot): the spare is put in the slot with the swap the Echo Lab's swap badges use (`swapInto` +
// `withInventoryRecord`: the set bonus, the main echo and the set passives recompute), the line model of the spare with
// no substats is built there, the engine scores each kept-line set (the anchors), and the lock-set reader reads every
// outcome against the worn build (`baseIsEcho: false`: no outcome is "no change"). A plan's `pImprove` is the chance
// the re-rolled spare beats the echo worn now, `expectedGain` the expected gain of one try when you equip the result
// only if it does. The plans are read by `rerollPlans`, the very code an equipped echo's advice uses. Pure/async,
// worker-safe; the job kind `spareReroll` in pass.ts routes here.
import { SUBSTAT_KEYS, type SubstatKey } from "../substats/substatWeights";
import { echoLines, makePacer, prepareCharacter, scoreBuild, statsOf, swapInto, withInventoryRecord, withLines, type EchoLine, type LabSession, type RunControl } from "./core";
import { stableKey } from "./fingerprint";
import { confirmDead, lineModel, lineTable } from "./lineModel";
import { lockSetReader, type LockSetReader } from "./lockSets";
import { rankSlots } from "./prescore";
import { LOCK_COST_NOTE, rerollAssumptions, rerollPlans, type RerollAdviceResult, type RerollOptions } from "./rerollAdvice";
import { outcomeKey, type NewLine } from "./rolls";
import { menuEnergyRegen } from "../energy/energyHave";
import { erFactorFor } from "../energy/erAwareScorer";

export interface SpareTarget {
  characterId: string;
  slot: number;
}

export interface SpareRerollResult {
  echoId: string;
  target: SpareTarget;
  /** the advice, on the scale of the target's build as it is (a plan's gain is against the echo worn now) */
  advice: RerollAdviceResult;
  /** the echo worn in that slot now (what the spare would replace); null for an empty slot */
  replacedEchoId: string | null;
  replacedEcho: string | null;
  /** the spare as it is in that slot, against the build as it is (below 0 for nearly every spare: that is why it is spare) */
  asIs: number;
  /**
   * Energy Regen points the swap takes from a build the app knows no need for, with the best plan for it (the spare's
   * Energy Regen line kept): the worn echo's Energy Regen (main stat and lines) less the spare's main stat and line.
   * Above 0, no plan keeps the build's Energy Regen: under "Keep Energy Regen where the app knows no need" (on by
   * default) the spare is not advised. Null when the rule does not apply (a need is known, or the switch is off).
   */
  erLoss: number | null;
}

/** Below this, a difference of Energy Regen points is rounding. */
const ER_EPS = 1e-6;

export interface SpareErKeep {
  /** pass `keepUnknownEr` to the plans: the spare's Energy Regen line is a floor (it holds up what the build has now) */
  keepLine: boolean;
  /** what the swap takes from the build with the line kept (see `SpareRerollResult.erLoss`) */
  erLoss: number | null;
}

/**
 * "Keep Energy Regen where the app knows no need", for a spare: what is protected is the build's Energy Regen, not the
 * spare's line. The swap takes the worn echo's Energy Regen (`wornEr`, main stat and lines) and gives the spare's main
 * stat (`spareMainEr`) plus the Energy Regen line a plan keeps (`spareLineEr`; a re-rolled line may land Energy Regen,
 * but nobody can count on it). The line is a floor only where keeping it is what keeps the build whole; where the worn
 * echo holds no more than the spare's main stat it is free to go; where even keeping it loses points, no plan is
 * advised. Off (`keepUnknownEr` not set) or with a need known (the Energy Regen factor scores it): no rule.
 */
export function spareErKeep(options: Pick<RerollOptions, "erNeed" | "keepUnknownEr">, wornEr: number, spareMainEr: number, spareLineEr: number | null): SpareErKeep {
  const needKnown = options.erNeed != null && Number.isFinite(options.erNeed) && options.erNeed > 0;
  if (needKnown || !options.keepUnknownEr) return { keepLine: false, erLoss: null };
  const without = wornEr - spareMainEr;
  if (without <= ER_EPS) return { keepLine: false, erLoss: 0 };
  const kept = without - (spareLineEr ?? 0);
  return { keepLine: spareLineEr != null && kept <= ER_EPS, erLoss: kept > ER_EPS ? kept : 0 };
}

/** One spare's lock sets ready to read, in the target's slot. */
export interface SpareLockSets {
  characterId: string;
  name: string;
  slot: number;
  echoId: string;
  echo: string | null;
  replacedEchoId: string | null;
  replacedEcho: string | null;
  /** the target's rotation damage as the lab scores it (no ER factor) */
  labBase: number;
  /** the target's build as it is, on the scale every lock set is read on (× the ER factor with a need) */
  base: number;
  lines: EchoLine[];
  erNeed: number | null;
  /** the ER the build has with the spare in the slot (%) */
  erHave: number | null;
  /** Energy Regen of the echo worn in the slot now (main stat and lines; 0 for an empty slot) */
  wornEr: number;
  /** Energy Regen of the spare's main stat (0 unless its main stat is Energy Regen) */
  spareMainEr: number;
  /** by lock mask: the engine's score with the spare in the slot holding only those lines; `anchors[full]` = the spare as it is */
  anchors: Float64Array;
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  scoreLines: (list: Array<{ key: string; value: number }>) => Promise<number>;
  reader: LockSetReader;
}

const WORK_ESTIMATE = 90;

/** True for a record the game lets a Transducer re-roll: a 5-star echo with all five lines. */
export const rerollable = (echo: Record<string, any> | null | undefined): boolean => Number(echo?.rank) === 5 && echoLines(echo).length >= 5;

export async function spareLockSets(session: LabSession, echoId: string, target: SpareTarget, options: RerollOptions = {}, control: RunControl = {}): Promise<SpareLockSets> {
  const pace = makePacer(control);
  const echo = session.echoById.get(echoId);
  if (!echo) throw new Error(`No echo ${echoId} in the inventory`);
  const lines = echoLines(echo);
  if (lines.length < 5) throw new Error(`This echo has ${lines.length} of 5 lines: finish tuning it first (Tune or Feed)`);
  if (Number(echo.rank) !== 5) throw new Error("Only a 5-star echo can be re-rolled with a Transducer");
  const lab = await prepareCharacter(session, target.characterId, pace);
  if (!lab) throw new Error(`${target.characterId} can't be scored: ${session.skipped.get(target.characterId) ?? "unknown"}`);
  const worn = lab.slots[target.slot];
  if (worn?.echoId === echoId) throw new Error(`${lab.name} already wears this echo: read it on the ranking`);

  const erNeed = options.erNeed != null && Number.isFinite(options.erNeed) && options.erNeed > 0 ? options.erNeed : null;
  const erFactor = erFactorFor(lab.id, erNeed);
  const base = erFactor ? lab.base * (await erFactor(session.account.characters, session.account.echoes)) : lab.base;
  // the spare in the slot: the pointer swap once, then the inventory record carries the lines being tried
  const swapped = swapInto(session, lab, session.account.echoes, echoId, target.slot);
  const erHave = erFactor ? await menuEnergyRegen(lab.id, swapped, session.account.echoes) : null;

  const memo = new Map<string, number>();
  const asLines = (list: Array<{ key: string; value: number }>): NewLine[] => list.map((l) => ({ key: l.key as SubstatKey, value: l.value }));
  let work = 0;
  const scoreLines = async (list: Array<{ key: string; value: number }>): Promise<number> => {
    const key = outcomeKey(asLines(list));
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const echoes = withInventoryRecord(session.account.echoes, withLines(echo, list));
    const raw = await scoreBuild(session, lab, swapped, echoes);
    const avg = erFactor ? raw * (await erFactor(swapped, echoes)) : raw;
    memo.set(key, avg);
    work += 1;
    await pace({ phase: "reroll", done: Math.min(work, WORK_ESTIMATE), total: WORK_ESTIMATE, label: lab.name });
    return avg;
  };

  // 1. the line model of the spare with no substats, in the target's slot
  const blank = await scoreLines([]);
  const guessKey = `deadStats|${lab.id}|${erNeed ?? ""}`;
  const guess = ((session.memo.get(guessKey) as SubstatKey[] | undefined) ?? []).filter((k) => SUBSTAT_KEYS.includes(k));
  const dead = guess.length ? await confirmDead(blank, guess, (ls) => scoreLines(ls)) : new Set<string>();
  const table = await lineTable(blank, (key, value) => scoreLines([{ key, value }]), dead);
  const model = await lineModel(blank, table, (ls) => scoreLines(ls), 5);

  // 2. the engine's own score of every kept-line set, the spare as it is included
  const full = (1 << lines.length) - 1;
  const anchors = new Float64Array(full + 1).fill(Number.NaN);
  anchors[0] = blank;
  for (let mask = 1; mask <= full; mask++) anchors[mask] = await scoreLines(lines.filter((_, i) => mask & (1 << i)));
  const reader = lockSetReader({
    model,
    lines,
    base,
    anchors,
    baseIsEcho: false,
    canRepeat: options.canRepeat ?? true,
    samples: options.samples,
    seed: options.seed ?? `${echoId}|${lab.id}|${target.slot}`,
  });
  return {
    characterId: lab.id,
    name: lab.name,
    slot: target.slot,
    echoId,
    echo: (echo.echo as string | undefined) ?? null,
    replacedEchoId: worn?.echoId ?? null,
    replacedEcho: worn?.species ?? null,
    labBase: lab.base,
    base,
    lines,
    erNeed,
    erHave,
    wornEr: worn?.record ? (statsOf(worn.record).EnergyRegen ?? 0) : 0,
    spareMainEr: statsOf(withLines(echo, [])).EnergyRegen ?? 0,
    anchors,
    scoreLines,
    reader,
  };
}

export async function spareReroll(session: LabSession, echoId: string, target: SpareTarget, options: RerollOptions = {}, control: RunControl = {}): Promise<SpareRerollResult> {
  const memoKey = `spareReroll|${echoId}|${target.characterId}|${target.slot}|${stableKey(options)}`;
  const memoised = session.memo.get(memoKey) as SpareRerollResult | undefined;
  if (memoised) return { ...memoised, advice: { ...memoised.advice, scorings: 0 } };
  const startScorings = session.scorings;
  const sets = await spareLockSets(session, echoId, target, options, control);
  const spareEr = sets.lines.find((l) => l.key === "EnergyRegen")?.value ?? null;
  const erKeep = spareErKeep(options, sets.wornEr, sets.spareMainEr, spareEr);
  // the switch keeps the spare's own Energy Regen line only where that line keeps the build's Energy Regen whole
  const planOptions: RerollOptions = { ...options };
  if (erKeep.keepLine) planOptions.keepUnknownEr = true;
  else delete planOptions.keepUnknownEr;
  const { lines, plans, recommended, allPlans } = await rerollPlans(sets, planOptions, control);
  const full = (1 << sets.lines.length) - 1;
  const result: SpareRerollResult = {
    echoId,
    target: { characterId: sets.characterId, slot: sets.slot },
    advice: {
      characterId: sets.characterId,
      name: sets.name,
      slot: sets.slot,
      echoId,
      echo: sets.echo,
      base: sets.labBase,
      lines,
      plans,
      recommended,
      allPlans,
      lockCostNote: LOCK_COST_NOTE,
      assumptions: rerollAssumptions(options.canRepeat ?? true, sets.erNeed, Boolean(options.erFree)),
      scorings: session.scorings - startScorings,
      erNeed: sets.erNeed,
      erHave: sets.erHave,
      ...(options.erFree && sets.erNeed == null ? { erFree: true } : {}),
    },
    replacedEchoId: sets.replacedEchoId,
    replacedEcho: sets.replacedEcho,
    asIs: sets.base > 0 ? sets.anchors[full] / sets.base - 1 : 0,
    erLoss: erKeep.erLoss,
  };
  session.memo.set(memoKey, result);
  return result;
}

/** A spare that cannot go on this resonator: every slot that takes it is closed by the swap rules (it would break a set
 *  bonus, cost more Energy Regen than one roll, or cost Healing Bonus), or no slot takes it by the game's rules (none of
 *  its cost, the main-echo slot for another species, a species the resonator wears in another slot). */
export interface SpareNoSlot {
  echoId: string;
  characterId: string;
  noSlot: true;
}
export type SpareForResult = SpareRerollResult | SpareNoSlot;
export const isNoSlot = (r: SpareForResult | { error: string } | null | undefined): r is SpareNoSlot => !!r && "noSlot" in r;

/**
 * A spare judged on one resonator (the Re-roll advisor's spare echoes, 2026-12-01): it goes into the slot where it does
 * the most among those the swap rules leave it, picked as `bestOwners` picks an owner's slot (`rankSlots`, then the
 * exact score of each: with two slots of its cost the linear pre-score can pick the other one, and the Transducers tab
 * reads the spare in `bestOwners`' slot), and `spareReroll` reads it there against the echo worn in that slot now.
 */
export async function spareRerollFor(session: LabSession, echoId: string, characterId: string, options: RerollOptions = {}, control: RunControl = {}): Promise<SpareForResult> {
  const echo = session.echoById.get(echoId);
  if (!echo) throw new Error(`No echo ${echoId} in the inventory`);
  const pace = makePacer(control);
  const lab = await prepareCharacter(session, characterId, pace);
  if (!lab) throw new Error(`${characterId} can't be scored: ${session.skipped.get(characterId) ?? "unknown"}`);
  const ranked = await rankSlots(session, lab, echo);
  if (!ranked.length) return { echoId, characterId: lab.id, noSlot: true };
  let slot = ranked[0]!.slot;
  if (ranked.length > 1) {
    let best = -Infinity;
    for (const r of ranked) {
      await pace();
      let avg: number;
      try {
        avg = await scoreBuild(session, lab, swapInto(session, lab, session.account.echoes, echoId, r.slot), session.account.echoes);
      } catch {
        continue;
      }
      // a tie keeps the pre-score's order, as bestOwners' stable sort does
      if (avg > best) [best, slot] = [avg, r.slot];
    }
  }
  return spareReroll(session, echoId, { characterId: lab.id, slot }, options, control);
}
