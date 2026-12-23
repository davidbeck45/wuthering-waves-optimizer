// Wuthering Tools+ — the optimizer's main echo and its Phantom skin are one echo (batch 34, David's Anna run).
//
// The app lists a Phantom skin as an echo of its own ("Phantom: Twin Nova - Collapsar Blade") and most inventories hold
// the base one. A search built around the skin then found no main echo and ended in "No loadouts were found". The two
// play the same (every skin's buffs equal its base's: mainEchoSkins.test.ts), so either finds the other. And a run with
// no main echo to build around now says which of the two reasons it is.
import type { OptimizerEmptyReason } from "../../calculator/optimizer";
import { mainEchoesData } from "../../echoes";
import { getMainEchoBuffs, type MainEchoBuffState, type OptimizerMainEchoBuffEntry } from "../../echoes/mainEchoBuffs";
import { skinBaseOf } from "../wavescan/newEchoes";

type EchoRow = { echo?: unknown };
type Stats = Record<string, unknown>;

/** The chosen echo `key` plays as: itself when it was chosen, else a chosen skin or base of it. */
const chosenFor = (key: string, chosen: readonly string[]): string | undefined => (chosen.includes(key) ? key : chosen.find((c) => skinBaseOf(c) === skinBaseOf(key)));

/** The chosen main echoes, plus the skin or base of each that is in the pool, scored with the buff set up for the chosen one. */
export function mainEchoesInPool(chosen: readonly string[], stats: Stats, pool: readonly EchoRow[]): { keys: string[]; stats: Stats } {
  const keys = [...chosen];
  const all = { ...stats };
  for (const key of new Set(pool.map((e) => String(e?.echo ?? "")))) {
    const as = chosenFor(key, chosen);
    if (!as || as === key) continue;
    keys.push(key);
    if (stats[as]) all[key] = stats[as];
    else delete all[key];
  }
  return { keys, stats: all };
}

/** Why no loadout can start: no chosen main echo among the sets' echoes, or each one is worn by another resonator. */
export function mainEchoReason(chosen: readonly string[], inSets: readonly EchoRow[], searched: readonly EchoRow[]): OptimizerEmptyReason | null {
  const has = (pool: readonly EchoRow[]) => pool.some((e) => chosenFor(String(e?.echo ?? ""), chosen) !== undefined);
  if (!chosen.length || !inSets.length || has(searched)) return null; // an empty set filter has Ryan's own sentence
  return has(inSets) ? "main-echo-worn" : "no-main-echo";
}

/** The optimizer's buff settings for the main echo of a result, under that echo's own buff keys. */
export function optimizerMainEchoEntry(optimizer: { mainEchoes?: string[]; mainEchoBuffs?: Record<string, OptimizerMainEchoBuffEntry> }, key: string): OptimizerMainEchoBuffEntry | undefined {
  const as = chosenFor(key, optimizer.mainEchoes ?? []) ?? key;
  const entry = optimizer.mainEchoBuffs?.[as];
  if (as === key || !entry?.buffs) return entry;
  const data = mainEchoesData as Record<string, Parameters<typeof getMainEchoBuffs>[0]>;
  const mine = getMainEchoBuffs(data[key]);
  const buffs: Record<string, MainEchoBuffState> = {};
  getMainEchoBuffs(data[as]).forEach((buff, i) => {
    const state = entry.buffs![buff.key];
    if (state && mine[i]) buffs[mine[i]!.key] = state;
  });
  return { ...entry, buffs };
}
