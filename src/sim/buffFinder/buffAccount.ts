// Wuthering Tools+ — what an account holds, as the Team buffs finder asks it (`ownedOf` in buffIndex.ts): who is on
// the account with which sequence and weapon, and how many echoes of each set and each kind lie in the inventory.
// One reading for the page and for `cli -- buffs`, from the stores' plain data (no Vue).
import { accountCharacterOf } from "../account/accountState";
import type { AccountHas } from "./buffIndex";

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
  return { characters: chars, sets, echoes: kinds };
}
