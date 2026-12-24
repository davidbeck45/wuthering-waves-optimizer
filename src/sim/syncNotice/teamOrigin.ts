// Wuthering Tools+: what a team read from Team rankings carries of its origin (batch 36), in three fields on the saved
// record that travel with it through an export, a backup and a rename:
//
//   wuwaCalcCommit   the engine its rotation was read from
//   generatedAs      `contentHash` of the team as the import or the sync wrote it: other content now is the player's edit
//   accountStamp     the three members' sequence, weapon and refinement it was read at; absent on a team read at another
//                    tier than the player's account (a stock team, a row of the S6 table), which the account cannot outdate
//
// and one a file import sets, `fromFile`: the team may be a friend's, so nothing brings it up to date by itself until the
// player says so (src/sim/followTeams). And one the player's word sets, `held`: this team stays as it is until they sync it
// by hand, "undone" when they put it back, "no" when they said so to the question. It stands on the team, so a backup, an
// account export and the next browser keep it; the file of a single team does not carry it, the friend has said nothing.
//
// In here only what the team store needs, so the store's chunk gains the hash and nothing else; the states made of the
// fields are teamState.ts.
import { cyrb53, stableStringify } from "../persist/hash";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface TeamOriginFields {
  wuwaCalcCommit?: string | null;
  generatedAs?: string | null;
  accountStamp?: string | null;
  fromFile?: boolean;
  held?: "undone" | "no";
}

/** A field that says nothing: a switch left off, no stacks, an empty list. The screens write some of these out. */
const says = (v: unknown): boolean => !(v === null || v === undefined || v === false || v === 0 || v === "" || (Array.isArray(v) && !v.length));
const said = (o: Record<string, any> | null | undefined): Record<string, any> => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => says(v)));

/** A Rover's key without the form ("RoverAero" for both): Teams reads a saved team under the form the account plays. */
const kitOf = (id: string | null): string | null => (id && /^Rover/.test(id) ? id.replace(/(?:fe)?male$/i, "") : id);

/** A team's content, what a sync writes and a player edits: who is in it, what they press in which order, how long it
 *  takes and against which enemy. Not in it: the name, the pinned builds, the slot a member stands in, a Rover's form,
 *  fresh ids. */
export function contentHash(team: Record<string, any> | null | undefined): string {
  const ids: Array<string | null> = (team?.characterIds ?? []).map(kitOf);
  const actions = ((team?.actions ?? []) as Array<Record<string, any>>).map(({ id: _id, order: _order, slot, ...a }) => ({ ...said(a), by: ids[slot] ?? null }));
  return cyrb53(stableStringify({ who: ids.filter(Boolean).slice().sort(), actions, enemy: said(team?.enemyConfig), seconds: Number(team?.duration) || 0 }));
}

/** For the team store's `importTeam`: the origin fields of what was imported, on the team just made of it. A stock team
 *  comes with `generatedAs: true` (presets/index.ts): its hash is taken here, once, of the team as saved. */
export function keepOrigin(team: Record<string, any>, from: Record<string, any>): void {
  if (from.wuwaCalcCommit) team.wuwaCalcCommit = from.wuwaCalcCommit;
  if (from.accountStamp) team.accountStamp = from.accountStamp;
  if (from.fromFile) team.fromFile = true;
  // unedited as it comes: hashed as saved, since the store fills in enemy settings the file may not have
  if (from.generatedAs) team.generatedAs = from.generatedAs === true || from.generatedAs === contentHash(from) ? contentHash(team) : from.generatedAs;
}

/** The three fields of a team, those it has: what an export writes and an import reads back. */
export function originFieldsOf(team: Record<string, any>): TeamOriginFields {
  const out: TeamOriginFields = {};
  for (const key of ["wuwaCalcCommit", "generatedAs", "accountStamp"] as const) if (typeof team[key] === "string" && team[key]) out[key] = team[key];
  return out;
}
