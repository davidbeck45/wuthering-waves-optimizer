// Wuthering Tools+ — "Your saved teams from Team rankings are behind": which saved teams were read off an older Riley's
// engine (wuwa_calc) than the one this app runs, found from a stamp on each team, with no solve.
//
// A team saved from Team rankings (an import from a team's page, a stock team preset, or one Sync my teams rewrote) is a
// copy: its actions, its per-tick stacks and its enemy settings were read off the engine on the day it was saved. From
// batch 5 (2026-11-23) each such team carries the engine commit it was read from (`wuwaCalcCommit`): an import and a
// Sync write `WUWA_CALC_COMMIT`, a stock team its manifest's `wuwaCalcCommit`. A team saved before that carries none
// and is read as older than the first update that stamps (`ENGINE_UPDATES`). A team the player built is not generated
// (`isWuwaCalcTeam`, by its name or its `generatedAs`) and is never counted; nor is one the player edited (teamState.ts). A starred stock team is not a saved team: it is read
// from the stock list every time, so it is never behind.
//
// The notice is handled until the next engine update: closing it, or a Sync, writes today's commit under
// `SYNC_NOTICE_KEY`; a later commit shows it again. A Sync stamps the teams it rewrote, but one it could not re-read
// (no build at the account's state, a trio Riley does not list) keeps its old stamp, so the handled mark is what
// takes the notice away after a Sync, not the stamps alone.
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";

export const SYNC_NOTICE_KEY = "wtplus:syncNotice:handled";

/** When each engine commit the app shipped became Team rankings' data: the date of Riley's newest commit in it. A commit
 *  missing here is named without a date ("its latest update"). Add a line when the engine is bumped. */
export const ENGINE_UPDATES: Readonly<Record<string, string>> = {
  // Riley's master 211d7d0 "update precompute" (2026-11-22) plus the fork's five patches
  "821f8db": "2026-11-22",
  // Riley's master c37c7f4 "fix s6 bug" (2026-11-30: the engine rebuilt, 1,250 teams, Calcharo and Taoqi) plus the five patches
  "1451031": "2026-11-30",
  // Riley's master 4745416 "fix dpr timer" (his evening of 2026-11-30, 05:16 UTC on 1 December: new Tune Break rules,
  // a break between a group's presses, about 30 kits retimed, 1,245 teams) plus the fork's ten commits. Dated by UTC, so the
  // notice does not name "30 November" a second time to a player who synced after the update above
  "7636f6c": "2026-12-01",
  // Riley's master f63d70a "fixes + animated banners" (2026-12-02: a press cast where it is not valid stops the run
  // instead of reading red, Tune Concord damage reads the enemy's RES, a written swap is a row of the run, Electro Rover,
  // Zani, Chisa and Spectro Rover retimed, 1,297 teams) plus the fork's ten commits
  "641cbb7": "2026-12-02",
  // 641cbb7 plus the fork's "s6r5 mdps +s2r1 supports" Team Cost and its shipped solves: the same runs (SAME_RUNS)
  "4090f3a": "2026-12-02",
  // Riley's master 87afee7 "fix cooldown waiting" (2026-12-04, with 68401ad and 9ab2d68 of 3 December: a fight is 4
  // rotations ending on the last one's handoff, not 2 minutes; the page reads DPR or DPS; tune responses are casts of
  // their own; holds lead in another way; 1,369 teams) plus the fork's twelve commits and four of its second check
  "c89fa3c": "2026-12-04",
  // Riley's master 2aeccb8 "cartethiya fix" (2026-12-08, with 20c7af0 and 1cf521c of 6 December: a build short of
  // Energy Regen may take up to two Energy Regen 3-cost echoes, Cartethyia, Chisa, Aero Rover, Anna and Lucielle
  // retimed, one line in about 20 more kits, every shipped solve regenerated) plus the fork's sixteen commits and two
  // of its second check (solver.ts under his 1,000-line limit; `mine` names the worn weapon)
  "2900949": "2026-12-08",
  // Riley's master d8369cf "big moves big changes" (2026-12-10, with eb3050b of the same day: Ciaccona plays Fleurdelys
  // in place of Nightmare: Kelpie in three of six stock loops, Qiuyuan's Bamboo's Shade pays only the resonator on the
  // field, nine Phrolova teams moved to another rotation, a Compare column only where a row is measured against
  // another build) plus the fork's eighteen commits.
  // His later commits are not taken: from 08a5f3f (2026-12-12) his code carries a licence that bars a competing product
  "64ab416": "2026-12-10",
};

/** Fork commits that change no run, each to the commit whose runs it repeats. A team read off either is current, and a
 *  notice handled at one is handled at the other: the update brought nothing to Sync. Add a line only for a commit that
 *  leaves every existing run as it was (the run fixture, `capture-runlite.mts`, moves its stamp and nothing else). */
export const SAME_RUNS: Readonly<Record<string, string>> = {
  // a Team Cost added (s6r5mdps_s2r1) and its solves shipped: no solver or run code touched
  "4090f3a": "641cbb7",
};

/** The commit whose runs `commit` gives; null for none. */
export const runsOf = (commit: string | null | undefined): string | null => (commit ? (SAME_RUNS[commit] ?? commit) : null);

/** importFromRankings.ts `isGeneratedTeamName`, which Sync my teams goes by. Its own copy here: that module pulls the
 *  character data and the cast mapper, too much for /account and /teams to load for one notice
 *  (syncNotice.test.ts holds the two to the same answers). */
export const isWuwaCalcTeam = (team: { name?: string | null; generatedAs?: unknown }): boolean => {
  const name = team?.name ?? "";
  // a team that says what it was read as stays one after a rename (batch 36, teamOrigin.ts)
  return Boolean(team?.generatedAs) || /^wuwa_calc /.test(name) || /\(wuwa_calc t\d+\)/.test(name) || /\(wuwa_calc\)\s*$/.test(name);
};

export interface TeamOrigin {
  id: string;
  name: string;
  /** the engine commit the team's rotation was read from; absent on a team saved before stamps */
  wuwaCalcCommit?: string | null;
}

export interface BehindTeams {
  /** the saved generated teams read from an older engine, in the store's order */
  teams: TeamOrigin[];
  /** how many saved generated teams there are in all */
  generated: number;
  /** the engine this app runs */
  current: string;
  /** "2026-11-22": when the current engine became Team rankings' data; null when not known */
  updatedOn: string | null;
}

/** Is this saved team a generated one read from another engine than `current`? */
export const isBehind = (team: TeamOrigin, current: string = WUWA_CALC_COMMIT): boolean =>
  isWuwaCalcTeam(team) && runsOf(team.wuwaCalcCommit) !== runsOf(current);

/** The saved teams behind today's engine. Pure: no store, no solve. */
export function behindTeams(teams: readonly TeamOrigin[] | null | undefined, current: string = WUWA_CALC_COMMIT): BehindTeams {
  const list = (teams ?? []).filter((t) => t && typeof t.name === "string");
  const generated = list.filter(isWuwaCalcTeam);
  return { teams: generated.filter((t) => isBehind(t, current)), generated: generated.length, current, updatedOn: ENGINE_UPDATES[current] ?? null };
}

/** Should the notice show: some team is behind and it was not closed (or synced) at this engine. After a "|" the handled
 *  mark says which account changes were seen (keptNotice.ts); the engine stands before it. */
export const showSyncNotice = (behind: BehindTeams, handled: string | null): boolean => behind.teams.length > 0 && runsOf(handled?.split("|")[0]) !== runsOf(behind.current);

/** "November 22" (the year only when it is not `now`'s). */
export function updateDayText(iso: string, now = Date.now()): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear();
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC", ...(sameYear ? {} : { year: "numeric" }) }).replace(" ", "\u00a0"); // "November 22" never breaks
}

/** The notice's first sentence. */
export function noticeHeadline(behind: BehindTeams, now = Date.now()): string {
  const n = behind.teams.length;
  const when = behind.updatedOn ? `its update of ${updateDayText(behind.updatedOn, now)}` : "its latest update";
  const who = n === behind.generated ? (n === 1 ? "Your saved team" : n === 2 ? "Both of your saved teams" : `All ${n} of your saved teams`) : `${n} of your saved teams`;
  return `${who} from Team rankings ${n === 1 ? "was" : "were"} read before ${when}.`;
}

/** What a Sync does, in one sentence. */
export const NOTICE_SYNC_TEXT = "A sync reads them again and can be undone.";

type Area = Pick<Storage, "getItem" | "setItem">;

function local(): Area | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The engine commit at which the notice was last closed or a Sync ran; null when never. */
export function readHandled(storage: Area | null = local()): string | null {
  try {
    return storage?.getItem(SYNC_NOTICE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** The notice is handled at this engine: closed, or a Sync ran. Never throws (a full browser just shows it again). */
export function markHandled(commit: string = WUWA_CALC_COMMIT, storage: Area | null = local()): void {
  try {
    storage?.setItem(SYNC_NOTICE_KEY, commit);
  } catch {
    /* refused: the notice shows again next visit */
  }
}

/** The stamp a team read off today's engine carries. */
export const engineStamp = (): { wuwaCalcCommit: string } => ({ wuwaCalcCommit: WUWA_CALC_COMMIT });

/** The address of the existing Sync my teams flow: /rankings?sync=1 opens its question once Riley's modules are in
 *  (RankingsAccountBar.vue, `takeSyncRequest`), at the account's own state as /account's link has it
 *  (accountState.ts `rankingsMineHash()`, not imported: it pulls the ranking code onto /teams). */
export const SYNC_QUERY = "sync";
export const SYNC_HASH = "#tc=mine";

/** Was the existing Sync asked for by this address? Then the query to go on with, without it (so a reload or Back does
 *  not ask again). Null when not asked. */
export function takeSyncRequest<T>(query: Record<string, T>): Record<string, T> | null {
  if ((query?.[SYNC_QUERY] as unknown) !== "1") return null;
  const { [SYNC_QUERY]: _asked, ...rest } = query;
  return rest;
}
