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
}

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
    seen.add(key);
    const at = Number((item as { at?: unknown }).at);
    out.push({ characterIds: clean, at: Number.isFinite(at) ? at : 0 });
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

export const isPlayed = (teams: readonly PlayTeam[], characterIds: ReadonlyArray<string | null>): boolean => {
  const key = compositionKey(characterIds);
  return teams.some((t) => compositionKey(t.characterIds) === key);
};

/** The list with this composition marked as played (unchanged when it already is, or it is not a team). */
export function withPlayed(teams: readonly PlayTeam[], characterIds: ReadonlyArray<string | null>, at: number): PlayTeam[] {
  const ids = characterIds.filter((id): id is string => Boolean(id));
  if (ids.length < 2 || ids.length > 3 || new Set(ids).size !== ids.length || isPlayed(teams, ids)) return [...teams];
  return [...teams, { characterIds: ids, at }].slice(-PLAY_TEAMS_LIMIT);
}

/** The list without this composition. */
export function withoutPlayed(teams: readonly PlayTeam[], characterIds: ReadonlyArray<string | null>): PlayTeam[] {
  const key = compositionKey(characterIds);
  return teams.filter((t) => compositionKey(t.characterIds) !== key);
}
