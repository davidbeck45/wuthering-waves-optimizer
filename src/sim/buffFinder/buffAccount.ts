// Wuthering Tools+ — what an account holds, as the Team buffs finder asks it (`ownedOf` in buffIndex.ts): who is on
// the account with which sequence and weapon, and how many echoes of each set and each kind lie in the inventory.
// One reading for the page and for `cli -- buffs`, from the stores' plain data (no Vue).
import { accountCharacterOf } from "../account/accountState";
import { findKit, kitSlug } from "../kits/kits";
import { roverTwinOf, sameKit } from "../rankings/rileyNames";
import type { AccountHas, IndexOptions, KitTraits } from "./buffIndex";
import { kitShiftings } from "../teamContext/modes";
import { ALL_MODES, modesOf, unisonOf } from "./kitTraits";

/* eslint-disable @typescript-eslint/no-explicit-any */

export function accountHasOf(
  characters: Record<string, Record<string, any>> | null | undefined,
  echoes: ReadonlyArray<Record<string, any>> | null | undefined,
  twinOf: (key: string) => string | null = () => null,
): AccountHas {
  const all = characters ?? {};
  const chars: AccountHas["characters"] = new Map();
  for (const [key, data] of Object.entries(all)) {
    const c = accountCharacterOf(key, data);
    if (!c.owned) continue;
    chars.set(key, { sequence: c.sequence, weapon: c.weapon, refinement: c.refinement });
  }
  // the index names a Rover by one gender's key: an account that plays the other has that kit too. Added after the
  // loop, and only where the twin is not on the account itself (its own record wins).
  for (const [key, entry] of [...chars]) {
    const twin = twinOf(key);
    if (twin && !chars.has(twin)) chars.set(twin, entry);
  }
  const sets = new Map<string, number>();
  const kinds = new Map<string, number>();
  for (const e of echoes ?? []) {
    if (typeof e?.echoSet === "string" && e.echoSet) sets.set(e.echoSet, (sets.get(e.echoSet) ?? 0) + 1);
    if (typeof e?.echo === "string" && e.echo) kinds.set(e.echo, (kinds.get(e.echo) ?? 0) + 1);
  }
  return { characters: chars, sets, echoes: kinds, rover: [...chars.keys()].some((k) => twinOf(k) != null), empty: chars.size === 0 && sets.size === 0 && kinds.size === 0 };
}

/** How the page and the CLI build the index: released kits, a Rover once, buffs bound to their provider's modes. */
export const indexOptions = (inRoster: (key: string) => boolean): IndexOptions => ({ inRoster, twinOf: roverTwinOf, modesOf, allModes: ALL_MODES });

/** What a resonator's kit can do that a buff may ask of its receiver. */
export const traitsOf = (appKey: string): KitTraits => ({ modes: modesOf(appKey), shiftings: kitShiftings(appKey), unison: unisonOf(appKey) });

/** "Their own kit" for the finder: the same character, a Rover's two genders, and every other Rover form too. A team
 *  holds one Rover, so no Rover is offered another Rover's buffs. */
export const sameResonator = (a: string, b: string): boolean => sameKit(a, b) || (roverTwinOf(a) != null && roverTwinOf(b) != null);

/** The brief a name means, however it is written: what /kit takes (a slug, Riley's name, an app key), an app key in
 *  any case, or the name the app shows ("rover aero", "Xiangli Yao"). One reading for /buffs?for= and `--for`. */
export function findKitByAnyName<T extends { name: string; appKey: string }>(kits: readonly T[], wanted: string | null | undefined, label: (appKey: string) => string): T | null {
  const text = String(wanted ?? "").trim();
  if (!text) return null;
  const exact = findKit(kits, text);
  if (exact) return exact;
  const lower = text.toLowerCase();
  const slug = kitSlug(text);
  return (
    kits.find((k) => k.appKey.toLowerCase() === lower || roverTwinOf(k.appKey)?.toLowerCase() === lower) ??
    kits.find((k) => kitSlug(label(k.appKey)) === slug || (roverTwinOf(k.appKey) != null && kitSlug(label(roverTwinOf(k.appKey)!)) === slug)) ??
    null
  );
}
