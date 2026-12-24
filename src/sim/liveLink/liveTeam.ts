// Wuthering Tools+: the arithmetic of the live line. Which saved team, at which account, and what an edit did to it in
// wuwa_calc: the same solve and the same choice of variant as Energy check and the cue card, so the line's "now" is the
// figure those pages show. No Vue, no stores: the engine and the plain data come in, so the test runs Riley's real one.
import { rileyAccountForTeam } from "../engine/rileyAccount";
import { wornBestOf, type MineSolve, type RileyAccount, type WornRow } from "../engine/rileyRun";
import type { WornOff } from "../engine/wornPicks";
import { characterShortName } from "../display/names";
import { resolveTeamBuilds } from "../teamContext/resolveTeam";
import { rileyNameOf } from "../rankings/rileyNames";
import { teamCharsOf } from "../teamLinks/teamLinks";
import { withGear, type Gear } from "./gear";

/* eslint-disable @typescript-eslint/no-explicit-any, no-unused-vars -- plain store data; the parameters of function and method types */
type Data = Record<string, any>;

export interface SavedTeam {
  id: string;
  characterIds: Array<string | null>;
  buildIds?: Array<string | null>;
}

/** What the line reads of the account: the plain records and inventory echoes of the stores. */
export interface LiveAccount {
  characters: Record<string, Data>;
  echoes: readonly any[];
  /** team buffs from the team's members: a build named after both teammates is then the one the team runs */
  auto: boolean;
}

/** The saved teams of three with `character` in them, and whether each runs the build the calculator has open. */
export function teamsOf(character: string, teams: readonly SavedTeam[], account: LiveAccount): Array<{ team: SavedTeam; onOpenBuild: boolean }> {
  return teams
    .filter((t) => teamCharsOf(t.characterIds ?? []) && t.characterIds.includes(character))
    .map((team) => {
      const slot = resolveTeamBuilds(team, account.characters, { auto: account.auto }).slots.find((s) => s.characterId === character);
      const open = account.characters[character]?.activeBuildId ?? null;
      return { team, onOpenBuild: !slot?.buildId || slot.buildId === open };
    });
}

/** The resonator without the sequence buffs of the kit they are not played in. A press on S1 in the calculator turns off
 *  what its own track shows, and that leaves out the other stance's variants ("SequenceNode6…FusionBurst" beside
 *  "SequenceNode6…"): one left on reads as S6 on every page that asks for the highest node (`sequenceOf`). A variant
 *  counts only with the buff it varies. */
export function onOwnTrack(record: Data): Data {
  const chains = (record.resonanceChains ?? {}) as Record<string, { isEnabled?: boolean } | undefined>;
  const keys = Object.keys(chains);
  const offBase = (key: string): boolean => keys.some((base) => base !== key && key.startsWith(base) && !chains[base]?.isEnabled);
  return { ...record, resonanceChains: Object.fromEntries(keys.filter((key) => !offBase(key)).map((key) => [key, chains[key]])) };
}

/** A team's account with `gear` on `character`: only its three members, so it costs an edit a millisecond or two. */
export function accountWith(gear: Gear, character: string, team: SavedTeam, account: LiveAccount): RileyAccount {
  const own = withGear(account.characters[character], account.echoes, gear);
  const members = Object.fromEntries(team.characterIds.flatMap((id) => (id && id !== character && account.characters[id] ? [[id, account.characters[id]]] : [])));
  return rileyAccountForTeam(team, { ...members, [character]: onOwnTrack(own.record) }, { echoes: own.echoes }, [], { auto: account.auto });
}

export interface LiveEngine {
  teamKeysFor(characterIds: Array<string | null>): Promise<string[]>;
  solveMine(teamKeys: string[], account: RileyAccount): Promise<MineSolve[]>;
  wornOf(solves: MineSolve[], account: RileyAccount): Promise<MineSolve[]>;
}

export interface Figure {
  /** his key of the variant played: another one is another rotation */
  teamKey: string;
  row: WornRow;
}

/** The team on the gear worn, or null where wuwa_calc has no rotation for it at this account. */
export async function figureOf(engine: LiveEngine, team: SavedTeam, account: RileyAccount): Promise<Figure | null> {
  const keys = await engine.teamKeysFor(team.characterIds);
  if (!keys.length) return null;
  const best = wornBestOf(await engine.wornOf(await engine.solveMine(keys, account), account));
  return best ? { teamKey: best.teamKey, row: best.worn } : null;
}

/** What in `gear` the engine was asked about, by the part of it `WornOff` names. */
function partsOf(account: RileyAccount, character: string): Record<WornOff["what"] | "weapon", string> {
  const name = rileyNameOf(character);
  const gear = account.gear?.[name];
  const entry = account.entries[name];
  return {
    echoes: String(Boolean(gear?.echoes)),
    set: JSON.stringify(gear?.sets ?? null),
    mainEcho: JSON.stringify(gear?.main ?? null),
    mainStats: JSON.stringify(gear?.stats ?? null),
    substats: String(Boolean(gear?.noSubstats)),
    weapon: `${entry?.weapon} ${entry?.refine}`,
  };
}

const NO_SUCH: Record<WornOff["what"] | "weapon", (name: string) => string> = {
  echoes: (name) => `wuwa_calc cannot run ${name} without echoes`,
  set: (name) => `wuwa_calc has no such set for ${name}`,
  mainEcho: (name) => `wuwa_calc has no such main echo for ${name}`,
  mainStats: (name) => `wuwa_calc has no such main stats for ${name}`,
  substats: (name) => `wuwa_calc cannot run ${name} without substats`,
  weapon: (name) => `wuwa_calc has no such weapon for ${name}`,
};

/** Why no percentage may stand: the edit changed a part of the gear the engine counted something else for, before or
 *  after it. "" where the two runs differ by the edit alone. */
export function notModelled(character: string, before: { account: RileyAccount; figure: Figure }, now: { account: RileyAccount; figure: Figure }): string {
  const was = partsOf(before.account, character);
  const is = partsOf(now.account, character);
  const offIn = (f: Figure): Set<string> => {
    const slot = f.row.members.findIndex((m) => m.appKey === character || m.name === rileyNameOf(character));
    return new Set([...(f.row.off[slot] ?? []).map((o) => o.what), ...(f.row.members[slot]?.weaponApproximated ? ["weapon"] : [])]);
  };
  const offNow = offIn(now.figure);
  const offBefore = offIn(before.figure);
  const name = characterShortName(character);
  // an echo taken off and none put on: the engine's lists are full sets of five, so it would say "no such set"
  const echoesOn = (account: RileyAccount): number => account.gear?.[rileyNameOf(character)]?.echoes ?? 0;
  const left = echoesOn(now.account);
  if (left && left < 5 && left < echoesOn(before.account)) return `wuwa_calc cannot run ${name} with an empty echo slot`;
  const moved = (Object.keys(NO_SUCH) as Array<keyof typeof NO_SUCH>).filter((part) => was[part] !== is[part]);
  const gone = moved.find((part) => offNow.has(part));
  if (gone) return NO_SUCH[gone](name);
  return moved.some((part) => offBefore.has(part)) ? `wuwa_calc could not count what ${name} wore before` : "";
}
