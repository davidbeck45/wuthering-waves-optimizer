// Wuthering Tools+ — Jinhsi's Incarnation heavy attack in what plus keeps (batch 30, 2026-12-20).
//
// Ryan's migration 11 gave the attack a key of its own: `HeavyAttackDMG` under Forte Circuit became
// `IncarnationHeavyAttackDMG`. It rewrites the three account stores and the settings, once, when the data version moves
// from 10 to 11. An action that still carries the old key resolves to no attack at all: its damage is left out of the
// rotation without a word. The old key can reach a migrated account from what the migration does not know:
//   · Build history versions and share cards (share/buildCodec.ts reads both);
//   · the Undo of Build my team, Whole account and Sync my teams: whole records as they were (`before`), and
//     fingerprints of the records as the save left them, which the migration's own rename would read as an edit;
//   · a tab still on the build from before: it writes its whole state back over the migrated stores, and the data
//     version already says 11, so nothing would migrate them again.
// So each of those reads through here. His transform does the renaming (one rule for which actions are meant); it can
// run any number of times. Light on purpose: persistGuard.ts sits in the entry chunk, and so does his migration.
import { JINHSI, NEW_KEY, OLD_KEY, renameAction, renameJinhsiIncarnationHeavy, renameTeamActions } from "../../migrations/versions/011_renameJinhsiIncarnationHeavy";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Can this JSON hold the old key at all? Most accounts have Jinhsi and some HeavyAttackDMG, so the plain words would
 *  parse every store on every load. An action is flat up to its key and type; a target or a pin names the group. */
const MAY_HOLD_OLD = new RegExp(`forteCircuitAttacks\\|${OLD_KEY}|"key":"${OLD_KEY}"[^{}]*"type":"forteCircuit"|"type":"forteCircuit"[^{}]*"key":"${OLD_KEY}"`);

/** A stored account store or the settings with the attack under its key of today; the same string when nothing moves. */
export function withIncarnationHeavy(raw: string): string {
  return raw.includes(JINHSI) && MAY_HOLD_OLD.test(raw) ? renameJinhsiIncarnationHeavy(raw) : raw;
}

/** The same for a store already parsed (an import): the object itself when nothing moves. */
export function incarnationHeavyInStore<T>(store: T): T {
  const json = JSON.stringify(store);
  if (!json) return store;
  const next = withIncarnationHeavy(json);
  return next === json ? store : (JSON.parse(next) as T);
}

/** One character's record, build or shared config, renamed (a copy; any other character's comes back as it is). */
export function incarnationHeavyInRecord<T>(characterId: string, record: T): T {
  if (characterId !== JINHSI || !record || typeof record !== "object") return record;
  const json = JSON.stringify({ characters: { [JINHSI]: record } });
  const next = renameJinhsiIncarnationHeavy(json);
  return next === json ? record : (JSON.parse(next).characters[JINHSI] as T);
}

/** One team's record, renamed in the slots Jinhsi fills (a copy when it is Jinhsi's team). */
export function incarnationHeavyInTeam<T>(team: T): T {
  if (!(team as any)?.characterIds?.includes?.(JINHSI)) return team;
  const copy = JSON.parse(JSON.stringify(team)) as T;
  renameTeamActions(copy);
  return copy;
}

/** A rotation's actions on their own, for a character known from elsewhere (changed in place). */
export function incarnationHeavyInActions(characterId: string, actions: unknown[]): void {
  if (characterId === JINHSI) actions.forEach(renameAction);
}

/** A record or team as it read before the migration: what a fingerprint taken then was made of. Null when it holds
 *  nothing the migration renamed. The new key is Jinhsi's alone, so putting the old word back is exact. */
export function beforeIncarnationHeavy<T>(value: T): T | null {
  const json = JSON.stringify(value ?? null);
  return json.includes(NEW_KEY) ? (JSON.parse(json.replaceAll(NEW_KEY, OLD_KEY)) as T) : null;
}
