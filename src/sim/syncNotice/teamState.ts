// Wuthering Tools+: where a saved team from Team rankings stands (batch 36), one answer for every page that says it. Read
// from the stamps of teamOrigin.ts against today's engine and the account as it is; no solve.
//
//   edited           the player changed its actions, enemy or time since it was read: never rewritten without being asked
//   behind-engine    read from an older engine than the site runs
//   behind-account   read when a member had another sequence, weapon or refinement
//   unknown          saved before the stamps (batch 36), or with a stamp that can't be compared (`accountMoved`): current by the
//                    engine, but an edit or an account change cannot be seen
//   current          as today's engine plays it at this account
//
// The player's own teams have no state (null). The exact set of things that count as "the account": the three members'
// sequence, weapon and refinement, the ones a loop is chosen by. Echoes move a team's figure, not its rotation. They are
// read off the builds the team plays (`resolveTeamBuilds`: a slot's pin, a build named after both teammates, else the open
// one), as every figure of a saved team is: the build that happens to be open says nothing about a team pinned to another.
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { refinementOf, sequenceOf } from "../myRankings/rankRoster";
import { accountKeyOf, rileyNameOf } from "../rankings/rileyNames";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { resolveTeamBuilds } from "../teamContext/resolveTeam";
import { isBehind, isWuwaCalcTeam } from "./syncNotice";
import { contentHash, type TeamOriginFields } from "./teamOrigin";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type TeamState = "current" | "behind-engine" | "behind-account" | "edited" | "unknown";
type Characters = Record<string, any> | null | undefined;

export interface StampedTeam extends TeamOriginFields {
  id: string;
  name: string;
  characterIds?: Array<string | null> | null;
  buildIds?: Array<string | null> | null;
  actions?: unknown[] | null;
  enemyConfig?: unknown;
  duration?: unknown;
}

/** Who a stamp is taken of: the members and the build each slot is pinned to. */
export type PinnedMembers = { characterIds?: Array<string | null> | null; buildIds?: Array<string | null> | null };

/** How a stamp begins that was taken off the builds the team plays. One without it is from the first day of the stamps
 *  (2026-12-24, never on the public site): it was taken off the open builds, by a reader that took a lowered resonator for S6. */
const PLAYED = "2|";

/** The members at their open builds, whatever the team pins: what a run of the account's own Team Cost was read at. */
export function openStampOf(characterIds: ReadonlyArray<string | null> | null | undefined, characters: Characters): string {
  const members = (characterIds ?? [])
    .filter((id): id is string => Boolean(id))
    .map((id) => {
      const data = characters?.[accountKeyOf(id, characters)];
      return `${rileyNameOf(id)}:${data?.weapon ? `${sequenceOf(data)}:${data.weapon}:${refinementOf(data)}` : "-"}`;
    })
    .sort()
    .join("|");
  return PLAYED + members;
}

/** A team's members as it plays them, "2|Aemeath:6:Everbright Polestar:1|…" in name order: a Rover reads the same in
 *  either form, a slot swap changes nothing, a member without a weapon is "-" (the solver plays them S0 R1). */
export function accountStampOf(team: PinnedMembers, characters: Characters): string {
  const { characters: played } = resolveTeamBuilds({ characterIds: team.characterIds ?? [], buildIds: team.buildIds ?? [] }, characters ?? {}, { auto: autoTeamBuffs.value });
  return openStampOf(team.characterIds, played);
}

/** Did the account move since a team was read? "unsure": its stamp is from before the stamps named the played builds and
 *  fits neither those nor the open ones, so an account change cannot be told from the change of the stamp itself. */
export function accountMoved(team: StampedTeam, characters: Characters): "no" | "yes" | "unsure" {
  const { accountStamp: was } = team;
  if (!was) return "no";
  const now = accountStampOf(team, characters);
  if (was.startsWith(PLAYED)) return was === now ? "no" : "yes";
  return PLAYED + was === now || PLAYED + was === openStampOf(team.characterIds, characters) ? "no" : "unsure";
}

/** What an import or a sync writes on the team it has just written, at the account it was read at. `atAccount` false: the
 *  run was another tier's, so no change of the account makes it older. */
export function stampOrigin(team: Record<string, any>, characters: Characters, atAccount = true): void {
  team.wuwaCalcCommit = WUWA_CALC_COMMIT;
  team.generatedAs = contentHash(team);
  if (atAccount) team.accountStamp = accountStampOf(team, characters);
  else delete team.accountStamp;
  delete team.fromFile;
  delete team.held;
}

export const isEdited = (team: StampedTeam): boolean => Boolean(team.generatedAs) && team.generatedAs !== contentHash(team);

export function teamStateOf(team: StampedTeam, characters: Characters, current: string = WUWA_CALC_COMMIT): TeamState | null {
  if (!isWuwaCalcTeam(team)) return null;
  if (isEdited(team)) return "edited";
  if (isBehind(team, current)) return "behind-engine";
  const moved = accountMoved(team, characters);
  if (moved === "yes") return "behind-account";
  return team.generatedAs && moved === "no" ? "current" : "unknown";
}

export interface AccountMove {
  /** Riley's name of the resonator */
  name: string;
  /** what it is now, a sentence's end: "is S5 now" */
  text: string;
}

/** What moved in the account since these teams were read, one entry per resonator, in the teams' order. */
export function accountMovesOf(teams: readonly StampedTeam[], characters: Characters): AccountMove[] {
  const read = (stamp: string): Map<string, string[]> => new Map(stamp.split("|").map((m) => [m.split(":")[0]!, m.split(":").slice(1)]));
  const out = new Map<string, AccountMove>();
  for (const team of teams) {
    const was = read(team.accountStamp ?? "");
    for (const [name, now] of read(accountStampOf(team, characters))) {
      const old = was.get(name);
      if (!old || out.has(name) || old.join(":") === now.join(":")) continue;
      const text = now[0] === "-" ? "has no weapon now" : old[0] === "-" ? `is S${now[0]} now` : old[0] !== now[0] ? `is S${now[0]} now` : old[1] !== now[1] ? "has another weapon now" : `has the weapon at R${now[2]} now`;
      out.set(name, { name, text });
    }
  }
  return [...out.values()];
}

export interface KeptTeams<T extends StampedTeam> {
  /** the generated teams, in the store's order, with their state */
  teams: Array<{ team: T; state: TeamState }>;
  engine: T[];
  account: T[];
  edited: T[];
}

/** Every saved team from Team rankings by where it stands. */
export function keptTeams<T extends StampedTeam>(teams: readonly T[] | null | undefined, characters: Characters, current: string = WUWA_CALC_COMMIT): KeptTeams<T> {
  const list = (teams ?? []).flatMap((team) => {
    const state = team && typeof team.name === "string" ? teamStateOf(team, characters, current) : null;
    return state ? [{ team, state }] : [];
  });
  const of = (s: TeamState): T[] => list.filter((t) => t.state === s).map((t) => t.team);
  return { teams: list, engine: of("behind-engine"), account: of("behind-account"), edited: of("edited") };
}
