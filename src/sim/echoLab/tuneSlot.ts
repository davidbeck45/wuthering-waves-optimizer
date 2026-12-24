// Wuthering Tools+ Echo Lab — the engine's half of "when to stop tuning" (stopRule.ts): one slot of a resonator, read as
// the line model of an echo with no substats in it. With that model any echo on its way to +25 is counted without another
// engine run, so "Tuning one now?" answers a press at once; the pass and the Tuner plan read the same chances.
// Pure/async, worker-safe.
import type { SubstatKey } from "../substats/substatWeights";
import { echoLines, makePacer, prepareCharacter, scoreBuild, swapInto, withInventoryRecord, withLines, withSlotRecord, type LabCharacter, type LabSession, type LabSlot, type Pacer, type RunControl } from "./core";
import { lineModel, lineTable, type LineModel, type LineScorer } from "./lineModel";
import { costOfStopping, costToTheEnd, slotGoal, winChance, type TuneCost } from "./stopRule";

export interface TuneSlotResult {
  characterId: string;
  name: string;
  slot: number;
  /** the echo worn there: the one to beat */
  echoId: string | null;
  echo: string | null;
  set: string | null;
  echoCost: number | null;
  main: string | null;
  lines: Array<{ key: string; value: number }>;
  /** the build's damage per rotation as it is */
  base: number;
  /** an echo of that set, cost and main stat with no line yet, and what each line does to it */
  model: LineModel;
  /** the chance a new one, taken to +25, beats the one worn */
  pNew: number;
}

/** What one better echo costs: dropping each one the rule drops, and tuning every one to +25. Null when none can win. */
export type SlotCost = { early: TuneCost; toTheEnd: TuneCost } | null;

/** The line model on top of what `score([])` scores. `keys`: the substats that can still come. */
export async function modelOnTop(score: LineScorer, keys?: readonly SubstatKey[], draw = 5): Promise<LineModel> {
  const ctx = await score([]);
  return lineModel(ctx, await lineTable(ctx, (key, value) => score([{ key, value }]), new Set(), keys), score, draw);
}

const memoised = async <T>(session: LabSession, key: string, make: () => Promise<T>): Promise<T> => {
  const known = session.memo.get(key) as T | undefined;
  if (known !== undefined) return known;
  const made = await make();
  session.memo.set(key, made);
  return made;
};

/** The model of a new echo of the kind worn in this slot (same set, cost and main stat). */
export const wornKindModel = (session: LabSession, lab: LabCharacter, slot: number, pace?: Pacer): Promise<LineModel> =>
  memoised(session, `slotModel|${lab.id}|${slot}`, () => {
    const own = lab.slots[slot];
    if (!own) throw new Error(`${lab.name} wears no echo in slot ${slot + 1}`);
    return modelOnTop(async (lines) => {
      const clone = withSlotRecord(session, lab, slot, withLines(own.record, lines));
      await pace?.();
      return scoreBuild(session, lab, clone.characters, clone.echoes);
    });
  });

const wornKindChance = (session: LabSession, lab: LabCharacter, slot: number, pace?: Pacer): Promise<number> =>
  memoised(session, `slotNew|${lab.id}|${slot}`, async () => winChance(slotGoal(await wornKindModel(session, lab, slot, pace), lab.base)));

/**
 * The chance a brand-new echo beats the one worn in this slot: one of the kind worn, or one like `echo` when that has
 * another set or main stat and does better (the two differ in what a win needs, and either can be started instead).
 */
export async function newEchoChance(session: LabSession, lab: LabCharacter, slot: number, echo?: Record<string, any>, pace?: Pacer): Promise<number> {
  const worn = await wornKindChance(session, lab, slot, pace);
  const own = lab.slots[slot]?.record;
  if (!echo || (echo.echoSet === own?.echoSet && echo.stat === own?.stat)) return worn;
  const like = await memoised(session, `slotNew|${lab.id}|${slot}|${echo.echoSet}|${echo.stat}`, async () => {
    const characters = swapInto(session, lab, session.account.echoes, echo.echoId, slot);
    const model = await modelOnTop(async (lines) => {
      await pace?.();
      return scoreBuild(session, lab, characters, withInventoryRecord(session.account.echoes, withLines(echo, lines)));
    });
    return winChance(slotGoal(model, lab.base));
  });
  return Math.max(worn, like);
}

export const slotCost = (session: LabSession, lab: LabCharacter, slot: number, pace?: Pacer): Promise<SlotCost> =>
  memoised(session, `slotCost|${lab.id}|${slot}`, async () => {
    const early = costOfStopping(slotGoal(await wornKindModel(session, lab, slot, pace), lab.base));
    const toTheEnd = costToTheEnd(await wornKindChance(session, lab, slot, pace));
    return early && toTheEnd ? { early, toTheEnd } : null;
  });

async function wornSlot(session: LabSession, characterId: string, slot: number, pace: Pacer): Promise<{ lab: LabCharacter; own: LabSlot }> {
  const lab = await prepareCharacter(session, characterId, pace);
  if (!lab) throw new Error(`${characterId} can't be scored: ${session.skipped.get(characterId) ?? "unknown"}`);
  const own = lab.slots[slot];
  if (!own) throw new Error(`${lab.name} wears no echo in slot ${slot + 1}`);
  return { lab, own };
}

/** The slot, ready to answer for any echo on its way (about 30 to 90 engine runs). */
export async function tuneSlot(session: LabSession, characterId: string, slot: number, control: RunControl = {}): Promise<TuneSlotResult> {
  const pace = makePacer(control);
  const { lab, own } = await wornSlot(session, characterId, slot, pace);
  return {
    characterId: lab.id,
    name: lab.name,
    slot,
    echoId: own.echoId,
    echo: own.species,
    set: own.set,
    echoCost: own.cost,
    main: own.record?.stat ?? null,
    lines: echoLines(own.record).map((l) => ({ key: l.key, value: l.value })),
    base: lab.base,
    model: await wornKindModel(session, lab, slot, pace),
    pNew: await wornKindChance(session, lab, slot, pace),
  };
}

/** The slot's cost, a question of its own: on a healer, where eleven substats count, it takes seconds. */
export async function tuneCost(session: LabSession, characterId: string, slot: number, control: RunControl = {}): Promise<SlotCost> {
  const pace = makePacer(control);
  const { lab } = await wornSlot(session, characterId, slot, pace);
  return slotCost(session, lab, slot, pace);
}
