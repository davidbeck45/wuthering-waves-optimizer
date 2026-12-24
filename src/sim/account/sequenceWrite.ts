// Wuthering Tools+: a stored resonator put at another sequence (batch 36), the writing half of sequence.ts. It stands
// in a file of its own because it needs the calculator's buff tables, which the palette and Today do not load.
//
// Every "what does the next sequence give" on the site is this one build: My roster rankings, My account's plan, Weapon
// value, the Pull advisor, a shared account's preview and Ask. The levels, the buffs of each and the realistic stacks
// are the calculator's own (calculator/resonanceChainLevels.ts), so the pages and the calculator give one answer. Until
// batch 36 only the first buff of a node was switched on, whatever the stance: Cantarella's S6 read as +10.1 % for +30.0 %.
import {
  applyToggleUpdates,
  groupChainBuffs,
  isChainBuffEnabled,
  realisticChainStacks,
  withMutualExclusionDisables,
  type ResonanceChainBuffDef,
  type ResonanceChainUpdate,
} from "../../calculator/resonanceChainLevels";
import { filterBuffsForStance, resolveActiveStance, type StanceBoundBuff } from "../../calculator/stances";
import { sequenceOf } from "./sequence";

export interface SequenceKit {
  basic?: { stances?: string[] };
  resonanceChains?: Array<ResonanceChainBuffDef & StanceBoundBuff>;
}

/**
 * A copy of `record` at sequence `target`, as the calculator's track sets it in the stance in play: every buff of a
 * level that is gained on, every buff above the target off, and what a gained buff supersedes off too (Lupa's S3).
 *
 * Two things follow the calculator's "what the next sequence adds" (`nextChainLevelUpdates`), not a press on the track:
 *   - a level the resonator already has stays as the player set it. A press would switch on an effect they had switched
 *     off by hand below the target, and its damage would be counted as the new sequence's.
 *   - a gained buff with stacks gets the realistic ones. A press leaves them at 0, where the buff gives nothing. Stacks
 *     the player stored are kept, so a sequence lowered and raised again is the build it was.
 *
 * As on the calculator, two buffs of one node that the game never gives at once are both on when the kit does not name them
 * as mutually exclusive. There is one: Phrolova's S6 counts Off-Field (+40 % taken) and On-Field (+60 % Havoc) together,
 * +86.7 % on a build where one of them makes about +50 to +55 %.
 */
export function atSequence<T extends Record<string, any>>(kit: SequenceKit | null | undefined, record: T, target: number): T {
  const now = sequenceOf(record);
  if (target === now) return record;
  const stance = record.activeStance ?? resolveActiveStance(kit?.basic?.stances, undefined, record.buffs);
  const defs = filterBuffsForStance(kit?.resonanceChains ?? [], stance);
  const chains = record.resonanceChains;
  const updates: Record<string, ResonanceChainUpdate> = {};
  for (const { level, buffs } of groupChainBuffs(defs)) {
    // a target below the present level that stands empty (a gap) is switched on, or the build would read lower still
    const gained = level > now || (level === target && !buffs.some((b) => isChainBuffEnabled(chains, b.key)));
    for (const buff of buffs) {
      if (level > target) {
        if (!buff.alwaysEnabled) updates[buff.key] = { isEnabled: false };
      } else if (gained) {
        const stacksToSet = buff.hasStacks && !(Number(chains?.[buff.key]?.stacks) > 0);
        updates[buff.key] = stacksToSet ? { isEnabled: true, stacks: realisticChainStacks(buff) } : { isEnabled: true };
      }
    }
  }
  return applyToggleUpdates(record, withMutualExclusionDisables(updates, defs));
}

/** Whether the kit has a buff for this level in any stance. A node without one (Zhezhi's S2) gives nothing to count. */
export const hasSequence = (kit: SequenceKit | null | undefined, level: number): boolean =>
  groupChainBuffs(kit?.resonanceChains ?? []).some((group) => group.level === level);
