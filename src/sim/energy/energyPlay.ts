// Wuthering Tools+ — "Teams I play" (batch 8): the compositions the player marked as played on the Energy check or on
// the Echo Lab's Transducers tab, kept in localStorage `wtplus:energy:playTeams`. A played team counts for the Energy
// Regen needs exactly as a saved team does (useEnergyNeeds.ts `floors`), without building a whole team rotation: a
// need belongs to a team, not to a resonator, so the player says which team they play a resonator in and the app
// measures it. Each entry is three app keys, in the order they were marked (the members as the player has them: a
// Rover form as the account holds it). A record only Tools+ keeps and nothing could make again: it is in a backup
// (`STORAGE_RULES`, backup "account") and goes with Delete your data.
import { compositionKey } from "./energyNeed";

export const PLAY_TEAMS_KEY = "wtplus:energy:playTeams";
/** more than any account fields in practice; a bound so a broken file cannot grow the list without end */
export const PLAY_TEAMS_LIMIT = 60;

export interface PlayTeam {
  characterIds: string[];
  /** when it was marked (ms since epoch) */
  at: number;
  /** the members the mark counts for (batch 8 follow-up). Absent: every member, a whole-team mark (what every list
   *  stored before it means). A mark made on the Transducers tab is about one resonator ("which team do you play them
   *  in?"): it counts for them alone, so it never moves a teammate's Energy Regen need. Never empty, never every member */
  only?: string[];
}

/** The members a played team counts for. */
export const countsFor = (t: Pick<PlayTeam, "characterIds" | "only">): string[] => (t.only ? t.only.filter((id) => t.characterIds.includes(id)) : [...t.characterIds]);

/** `only` held to the team's members, without repeats, in team order: null when nothing is left; undefined when it names
 *  every member (a whole-team mark). */
function onlyOf(characterIds: readonly string[], only: Iterable<string>): string[] | null | undefined {
  const want = new Set(only);
  const kept = characterIds.filter((id) => want.has(id));
  if (!kept.length) return null;
  return kept.length === characterIds.length ? undefined : kept;
}

const entry = (characterIds: string[], at: number, only: string[] | undefined): PlayTeam => (only ? { characterIds, at, only } : { characterIds, at });

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

/** The played teams in a stored text; anything this build cannot read is dropped, one duplicate composition kept. */
export function parsePlayTeams(raw: string | null | undefined): PlayTeam[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  const list = (data as { teams?: unknown })?.teams;
  if (!Array.isArray(list)) return [];
  const out: PlayTeam[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const ids = (item as { characterIds?: unknown })?.characterIds;
    if (!Array.isArray(ids)) continue;
    const clean = ids.filter((id): id is string => typeof id === "string" && id.length > 0);
    if (clean.length < 2 || clean.length > 3 || new Set(clean).size !== clean.length) continue;
    const key = compositionKey(clean);
    if (seen.has(key)) continue;
    const at = Number((item as { at?: unknown }).at);
    // a stored `only` is read narrowly: names outside the team are dropped, and nothing left drops the entry (a mark
    // the player made for one resonator is never widened into a whole team because the file was odd)
    const rawOnly = (item as { only?: unknown }).only;
    let only: string[] | undefined;
    if (rawOnly !== undefined) {
      const read = Array.isArray(rawOnly) ? onlyOf(clean, rawOnly.filter((id): id is string => typeof id === "string")) : null;
      if (read === null) continue;
      only = read;
    }
    seen.add(key);
    out.push(entry(clean, Number.isFinite(at) ? at : 0, only));
    if (out.length >= PLAY_TEAMS_LIMIT) break;
  }
  return out;
}

export const encodePlayTeams = (teams: readonly PlayTeam[]): string => JSON.stringify({ v: 1, teams });

export function loadPlayTeams(storage: StorageLike | null = defaultStorage()): PlayTeam[] {
  try {
    return parsePlayTeams(storage?.getItem(PLAY_TEAMS_KEY));
  } catch {
    return [];
  }
}

/** false when the browser refused the write (a full or blocked storage): the list stays for this page load only */
export function savePlayTeams(teams: readonly PlayTeam[], storage: StorageLike | null = defaultStorage()): boolean {
  try {
    if (!storage) return false;
    storage.setItem(PLAY_TEAMS_KEY, encodePlayTeams(teams));
    return true;
  } catch {
    return false;
  }
}

/** Is this composition marked as played: at all, or (with `forId`) for that member. */
export const isPlayed = (teams: readonly PlayTeam[], characterIds: ReadonlyArray<string | null>, forId?: string): boolean => {
  const key = compositionKey(characterIds);
  const t = teams.find((x) => compositionKey(x.characterIds) === key);
  return Boolean(t) && (forId == null || countsFor(t!).includes(forId));
};

/** Is this composition marked for every member (a whole-team mark). */
export const isPlayedWhole = (teams: readonly PlayTeam[], characterIds: ReadonlyArray<string | null>): boolean => {
  const key = compositionKey(characterIds);
  return teams.some((x) => compositionKey(x.characterIds) === key && !x.only);
};

/** The list with this composition marked as played: for every member, or (`only`) for those members. A mark for some
 *  members of a composition marked for others widens it, and it becomes a whole-team mark once it names everyone; a
 *  whole-team mark drops `only`; a mark for some of a composition already marked whole changes nothing. Unchanged when
 *  it is not a team. */
export function withPlayed(teams: readonly PlayTeam[], characterIds: ReadonlyArray<string | null>, at: number, only?: readonly string[]): PlayTeam[] {
  const ids = characterIds.filter((id): id is string => Boolean(id));
  if (ids.length < 2 || ids.length > 3 || new Set(ids).size !== ids.length) return [...teams];
  const key = compositionKey(ids);
  const i = teams.findIndex((t) => compositionKey(t.characterIds) === key);
  if (i < 0) {
    const want = only ? onlyOf(ids, only) : undefined;
    if (want === null) return [...teams];
    return [...teams, entry(ids, at, want)].slice(-PLAY_TEAMS_LIMIT);
  }
  const held = teams[i]!;
  if (!held.only) return [...teams];
  const next = only ? onlyOf(held.characterIds, [...held.only, ...only]) : undefined;
  const out = [...teams];
  out[i] = entry(held.characterIds, held.at, next ?? undefined);
  return out;
}

/** The marks under the keys wuwa_calc's teams go by on this account (`accountKeyOf`), as the page lists the teams to mark. A
 *  team marked before the Rover was set up names the other form: its need was filed for a resonator nobody here has, and the
 *  row said "not set up" for good. A mark on the weaker of two forms read that one's Energy Regen beside the other's gear.
 *  One team marked under both forms is one mark. */
export const playTeamsFor = (teams: readonly PlayTeam[], ownKey: (id: string) => string): PlayTeam[] => // eslint-disable-line no-unused-vars -- the parameter of a function type
  teams.reduce<PlayTeam[]>((out, t) => withPlayed(out, t.characterIds.map(ownKey), t.at, t.only?.map(ownKey)), []);

/** The list without this composition, or (`only`) with the mark taken off for those members: the others stay counted
 *  (a whole-team mark becomes a mark for the rest), and the last one out removes the entry. */
export function withoutPlayed(teams: readonly PlayTeam[], characterIds: ReadonlyArray<string | null>, only?: readonly string[]): PlayTeam[] {
  const key = compositionKey(characterIds);
  if (!only) return teams.filter((t) => compositionKey(t.characterIds) !== key);
  const out: PlayTeam[] = [];
  for (const t of teams) {
    if (compositionKey(t.characterIds) !== key) {
      out.push(t);
      continue;
    }
    const left = onlyOf(t.characterIds, countsFor(t).filter((id) => !only.includes(id)));
    if (left === null) continue;
    out.push(entry(t.characterIds, t.at, left));
  }
  return out;
}
