// Wuthering Tools+ Echo Lab — what a logged re-roll did (batch 8, lane `reroll-log`): an equipped echo's lines before
// and after a Transducer, scored by the engine on its wearer's build. No model: the engine's own score of the build as
// it is (`prepareCharacter`'s best rotation) against the same build with the given five lines in that echo's place
// (`withSlotRecord`, so an inventory echo and an inline one are both read as the engine reads them). The job kind
// `rerollOutcome` in pass.ts routes here.
//
// With an Energy Regen need (`erNeed`, the same need the advice was read on) both scores are damage × (1 − Energy
// Regen deficit), the scale `echoLockSets` reads every lock set on (`erFactorFor`): the measure and the advice's
// expected gain are then one figure, and a try that loses or gains an Energy Regen line counts for it.
import { erFactorFor } from "../energy/erAwareScorer";
import { makePacer, prepareCharacter, relGain, scoreBuild, withLines, withSlotRecord, type LabSession, type RunControl } from "./core";

export interface RerollOutcomeResult {
  characterId: string;
  slot: number;
  /** the build's rotation damage with the lines it has now, and with the given lines in that echo's place; with an
   *  Energy Regen need each × (1 − Energy Regen deficit), as the advice reads them */
  base: number;
  score: number;
  /** score / base − 1 */
  change: number;
  /** the Energy Regen need both scores count; null: plain damage */
  erNeed: number | null;
}

export async function rerollOutcome(
  session: LabSession,
  characterId: string,
  slot: number,
  lines: ReadonlyArray<{ key: string; value: number }>,
  control: RunControl = {},
  options: { erNeed?: number | null } = {},
): Promise<RerollOutcomeResult> {
  const pace = makePacer(control);
  const lab = await prepareCharacter(session, characterId, pace);
  if (!lab) throw new Error(`${characterId} cannot be scored: ${session.skipped.get(characterId) ?? "not set up"}`);
  const own = lab.slots[slot];
  if (!own) throw new Error(`${lab.name} wears no echo in slot ${slot + 1}`);
  const erFactor = erFactorFor(lab.id, options.erNeed);
  const base = erFactor ? lab.base * (await erFactor(session.account.characters, session.account.echoes)) : lab.base;
  const next = withSlotRecord(session, lab, slot, withLines(own.record, lines.map((l) => ({ key: l.key, value: l.value }))));
  await pace();
  const raw = await scoreBuild(session, lab, next.characters, next.echoes);
  const score = erFactor ? raw * (await erFactor(next.characters, next.echoes)) : raw;
  return { characterId, slot, base, score, change: relGain(base, score), erNeed: erFactor ? (options.erNeed as number) : null };
}
