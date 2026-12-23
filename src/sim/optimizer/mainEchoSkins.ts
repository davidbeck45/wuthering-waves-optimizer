// Wuthering Tools+ — the optimizer's main echo and its Phantom skin are one echo (batch 34, David's Anna run).
//
// The app lists a Phantom skin as an echo of its own ("Phantom: Twin Nova - Collapsar Blade") and most inventories hold
// the base one. A search built around the skin then found no main echo and ended in "No loadouts were found". The two
// play the same (every skin's buffs equal its base's: mainEchoSkins.test.ts), so either finds the other. And a run with
// no main echo to build around now says why.
import type { OptimizerEmptyReason } from "../../calculator/optimizer";
import { mainEchoesData } from "../../echoes";
import { getMainEchoBuffs, type MainEchoBuffState, type OptimizerMainEchoBuffEntry } from "../../echoes/mainEchoBuffs";
import { skinBaseOf } from "../wavescan/newEchoes";

type EchoRow = { echo?: unknown };
type Stats = Record<string, unknown>;

const buffsOf = (key: string) => getMainEchoBuffs((mainEchoesData as Record<string, Parameters<typeof getMainEchoBuffs>[0]>)[key]);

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

/**
 * Why no loadout can start. `owned` is the inventory in the chosen sets, `allowed` what is left without the echoes the
 * player took out of the optimizer, `searched` what is left without the ones other resonators wear.
 */
export function mainEchoReason(chosen: readonly string[], owned: readonly EchoRow[], allowed: readonly EchoRow[], searched: readonly EchoRow[]): OptimizerEmptyReason | null {
  const has = (pool: readonly EchoRow[]) => pool.some((e) => chosenFor(String(e?.echo ?? ""), chosen) !== undefined);
  if (!chosen.length || !owned.length || has(searched)) return null; // an empty set filter has Ryan's own sentence
  if (has(allowed)) return "main-echo-worn";
  return has(owned) ? "main-echo-ignored" : "no-main-echo";
}

/** The key the buff `buffKey` of `echoKey` has on `on`, when the two are one echo: a skin names its buffs its own way. */
export function sameMainEchoBuffKey(echoKey: string, buffKey: string, on: string): string | undefined {
  if (echoKey === on) return buffKey;
  if (skinBaseOf(echoKey) !== skinBaseOf(on)) return undefined;
  const i = buffsOf(echoKey).findIndex((buff) => buff.key === buffKey);
  return buffsOf(on)[i]?.key;
}

/**
 * The optimizer's buff settings for the main echo of a result, under that echo's own buff keys. The choice may have moved
 * on since the run (the classic screen shows both at once), so an echo that is not chosen any more takes the setting
 * there is: the chosen skin's or base's, its own, then that of any other version of it.
 */
export function optimizerMainEchoEntry(optimizer: { mainEchoes?: string[]; mainEchoBuffs?: Record<string, OptimizerMainEchoBuffEntry> }, key: string): OptimizerMainEchoBuffEntry | undefined {
  const saved = optimizer.mainEchoBuffs ?? {};
  const chosen = chosenFor(key, optimizer.mainEchoes ?? []);
  const versions = Object.keys(saved).filter((other) => skinBaseOf(other) === skinBaseOf(key));
  const as = chosen === key ? key : ([chosen, key, ...versions].find((k) => k !== undefined && saved[k]) ?? key);
  const entry = saved[as];
  if (as === key || !entry?.buffs) return entry;
  const buffs: Record<string, MainEchoBuffState> = {};
  for (const [buffKey, state] of Object.entries(entry.buffs)) {
    const mine = sameMainEchoBuffKey(as, buffKey, key);
    if (mine) buffs[mine] = state;
  }
  return { ...entry, buffs };
}
