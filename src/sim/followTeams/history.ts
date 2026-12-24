// Wuthering Tools+: the record of the teams that keep up by themselves (batch 36, beta "followTeams"), under one name in
// the browser. Per team: the last five times it was brought up to date (when, why, what moved), a copy of the team as it
// was before the newest of them, and the player's word: an undone team is held, a team from before the stamps may follow
// once the player said so. Only the newest change keeps its copy: five of eight teams would take 0.6 MB of the 5 MB.
// Nothing here is read or written while the switch is off, but for a hold a sync by hand lifts.
import { shallowRef } from "vue";
import { cyrb53, stableStringify } from "../persist/hash";
import type { TeamLike } from "../rankings/syncTeams";

export const HISTORY_KEY = "wtplus:teams:history:v1";
export const KEEP_CHANGES = 5;

export interface TeamChange {
  at: number;
  /** why: "Aemeath is S5 now", "Team rankings' update of December 10" */
  cause: string;
  /** what moved: "3 actions, rotation 24.5 s to 26.1 s" */
  moved: string;
}

export interface TeamHistory {
  /** newest first */
  changes: TeamChange[];
  /** the team before the newest change, and what that change left it as (`recordHash`); gone once undone */
  before?: TeamLike;
  after?: string;
  /** undone by the player: stays as it is until they sync it by hand */
  held?: true;
  /** the engine and account it was last tried at without coming out: not tried again until one moves */
  tried?: string;
}

export interface FollowHistory {
  v: 1;
  teams: Record<string, TeamHistory>;
  /** teams the player was asked about ("let them follow your account?") */
  asked: string[];
}

/** A team's record as one string, whatever order its fields were written in; its pins and its status are the player's own. */
export function recordHash(team: TeamLike): string {
  const { buildIds: _pins, buildStatus: _status, ...rest } = JSON.parse(JSON.stringify(team)) as Record<string, unknown>;
  return cyrb53(stableStringify(rest));
}

type Area = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const empty = (): FollowHistory => ({ v: 1, teams: {}, asked: [] });

export function readHistory(storage: Area | null = area()): FollowHistory {
  try {
    const rec = JSON.parse(storage?.getItem(HISTORY_KEY) ?? "null") as FollowHistory | null;
    if (!rec || rec.v !== 1 || !rec.teams || typeof rec.teams !== "object") return empty();
    const teams = Object.fromEntries(Object.entries(rec.teams).filter(([, t]) => t && Array.isArray(t.changes)));
    return { v: 1, teams, asked: Array.isArray(rec.asked) ? rec.asked.filter((x) => typeof x === "string") : [] };
  } catch {
    return empty();
  }
}

/** False when the browser would not store it. */
export function saveHistory(next: FollowHistory, storage: Area | null = area()): boolean {
  try {
    if (!storage) return false;
    if (!Object.keys(next.teams).length && !next.asked.length) storage.removeItem(HISTORY_KEY);
    else storage.setItem(HISTORY_KEY, JSON.stringify(next));
    history.value = next;
    return true;
  } catch {
    return false;
  }
}

/** What the browser holds, for the page: read again by whoever shows it, and after another tab's write. */
export const history = shallowRef<FollowHistory>(empty());
export const refreshHistory = (): void => void (history.value = readHistory());

/** The history with one change to it; the teams that are gone take their records with them. */
export function changedHistory(rec: FollowHistory, existing: ReadonlySet<string>, change: (teams: Record<string, TeamHistory>) => void): FollowHistory {
  const teams = Object.fromEntries(Object.entries(rec.teams).filter(([id]) => existing.has(id)).map(([id, t]) => [id, { ...t }]));
  change(teams);
  return { v: 1, teams, asked: rec.asked.filter((id) => existing.has(id)) };
}

export const withChange = (was: TeamHistory | undefined, change: TeamChange, before: TeamLike, after: string): TeamHistory => ({
  changes: [change, ...(was?.changes ?? [])].slice(0, KEEP_CHANGES),
  before,
  after,
});

/** A sync by hand: these teams follow again. Writes only where there is something to lift. */
export function liftHolds(ids: readonly string[]): void {
  const rec = readHistory();
  const held = ids.filter((id) => rec.teams[id]?.held || rec.teams[id]?.tried);
  if (!held.length) return;
  for (const id of held) {
    const { held: _h, tried: _t, ...rest } = rec.teams[id]!;
    rec.teams[id] = rest;
  }
  saveHistory(rec);
}

function area(): Area | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
