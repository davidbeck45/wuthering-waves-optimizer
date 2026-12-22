// Wuthering Tools+ — "Sync my teams" without a browser (`npm run cli -- sync-teams`). Loads the fork's
// engine (vendor/wuwa_calc, the `mine` Team Cost) straight from its TypeScript under tsx, registers the
// export's Account State, solves each saved wuwa_calc team's composition at that state, runs the best row
// traced and hands it to the same `prepareTeamImport` the page uses; the result is a new teams array
// (and, with `rotations`, characters) for `writeSyncedExport` — the export on disk is never touched.
// Node-only: nothing under src/ that Vite bundles may import this module.
import { randomString } from "../../utils/strings";
import { accountKeyOf, accountStateOf, rileyAccountEntries } from "../account/accountState";
import type { ExportFile } from "../cli/exportFile";
import {
  enemyConfigForTeam,
  isGeneratedTeamName,
  prepareTeamImport,
  preparedForTeam,
  reslotActions,
  syncedContent,
  syncMoved,
  teamIdsForAccount,
  toCharacterRotation,
  toImportedActions,
  type ImportResult,
  type PreparedTeam,
} from "./importFromRankings";
import { runTeamOrRefuse } from "../engine/rileyRun";
import { buildRollsOf } from "./myBuilds";
import { accountKeyOf as rileyAccountKeyOf } from "./rileyNames";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { runSync, type SolvedBest, type SyncReport, type TeamLike } from "./syncTeams";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type SubsMode = "standard" | "high" | "mine";

export interface HeadlessSyncOptions {
  /** the substat spread every row runs — the account bar's Substats box (default ChemX32) */
  subs?: SubsMode;
  /** also append each member's loop to that character's saved rotations */
  rotations?: boolean;
}

export interface HeadlessSyncResult {
  report: SyncReport;
  /** the export's teams with every synced team updated in place */
  teams: any[];
  /** the export's characters, with the loops appended when `rotations` was asked for */
  characters: Record<string, any>;
  account: string;
  subs: SubsMode;
  seconds: number;
}

// the fork's engine from its sources: tsx resolves the `.js`-suffixed imports Riley writes to his `.ts` files, and
// the URL keeps vue-tsc from type-checking his tree (the page reaches the same modules through the `@skittle` alias)
const VENDOR = new URL("../../../vendor/wuwa_calc/src/", import.meta.url).href;
async function loadEngine(): Promise<{ S: any; T: any; R: any; St: any; SUB: any }> {
  const load = (file: string): Promise<any> => import(/* @vite-ignore */ VENDOR + file);
  // stats.ts lives in engine/def/ since Riley's c37c7f4 (engine/stats.ts before)
  const [S, T, R, St, SUB] = await Promise.all([load("solve/solver.ts"), load("resonators/teams.ts"), load("solve/teamrun.ts"), load("engine/def/stats.ts"), load("echoes/substats.ts")]);
  return { S, T, R, St, SUB };
}

export async function syncTeamsHeadless(exp: ExportFile, options: HeadlessSyncOptions = {}): Promise<HeadlessSyncResult> {
  const t0 = Date.now();
  const { S, T, R, St, SUB } = await loadEngine();
  if (typeof S.setAccountState !== "function") throw new Error("this engine has no `mine` Team Cost — vendor/wuwa_calc must be the fork's plus branch");

  const state = accountStateOf(exp.characters, exp.inventory, exp.teams);
  const entries = rileyAccountEntries(state);
  const account = accountKeyOf(entries);
  S.setAccountState(entries, account);
  const subs: SubsMode = options.subs ?? "standard";
  if (subs === "mine") for (const b of buildRollsOf(exp.characters, exp.inventory.echoes)) S.setMySubstat(b.name, SUB.customSubstats("My build", b.rolls), b.key);
  const filters = { ...S.defaultFilters(), cost: "mine", scope: "all", subs };

  // Riley's teams by key, as page/model.ts builds TEAMS
  const rileyTeams: Record<string, any[]> = Object.fromEntries(
    (T.ALL_TEAMS as any[]).map((team, i) => [T.teamKey(i), team.loadouts.map((l: any, j: number) => S.member(l, team.mdps[j]))]),
  );

  const teams: any[] = JSON.parse(JSON.stringify(exp.teams));
  const characters: Record<string, any> = JSON.parse(JSON.stringify(exp.characters));
  const engine = { teamrun: R, solver: S, stats: St, subs };

  const solveBest = async (keys: string[]): Promise<Map<string, SolvedBest | null>> => {
    const out = new Map<string, SolvedBest | null>();
    for (const key of keys) {
      const members = rileyTeams[key];
      if (!members.every((m: any) => S.hasBuild(m, filters))) { out.set(key, null); continue; }
      const solved = S.solveTeam(key, members, filters, null);
      // the table's row, not the bare best picks: the best build settled in the spread mode (solve_mine.mjs does the same)
      const row = solved.rows?.[0] ?? solved.picks;
      if (!row) { out.set(key, null); continue; }
      const combos = row.map((p: any, j: number) => S.comboOf(members[j].loadout, p));
      out.set(key, runBestRow(R, key, members, combos));
    }
    return out;
  };

  const importInto = async (team: TeamLike, best: SolvedBest): Promise<ImportResult> => {
    // a composition his engine stopped: that saved team fails with the words, the others still sync
    if (best.ref instanceof Error) throw best.ref;
    return writePreparedTeam(teams, characters, team.id, await prepareTeamImport(engine, best.ref), { rotations: options.rotations });
  };

  const report = await runSync({ teams: exp.teams as TeamLike[], rileyTeams, solveBest, importInto });
  return { report, teams, characters, account, subs, seconds: (Date.now() - t0) / 1000 };
}

/** The traced run of one solved row, as Sync's `solveBest` hands it on. A run his engine stops (since his f63d70a: a
 *  press not valid at this state) is that composition at 0 DPS with the seam's words as its `ref` (an Error): another
 *  loadout variant that runs wins over it, and `importInto` throws the words, so `runSync` files that one saved team as
 *  failed with them and the other saved teams still sync. */
export function runBestRow(R: { runTeam: (...a: any[]) => any }, key: string, members: any[], combos: any[]): SolvedBest {
  try {
    const run = runTeamOrRefuse(R, key, members, combos, true);
    return { total: Number(run.total), ref: run };
  } catch (e) {
    return { total: 0, ref: e };
  }
}

/** One prepared import written into the CLI's copy of the export, in place — what `importTeamFromRankings` does to the
 *  stores on the page: the team's actions re-pointed at the slots it holds the three in (fresh ids), the run's enemy
 *  settings merged over its own (a per-attribute resistance table it had is cleared), the loop's rotation time, a generated name renamed (a typed one stays), the
 *  description and handoffs; with `rotations`, each member's loop saved on that character, replacing a rotation of the
 *  same name (a second sync never appends it twice). Nothing else in `teams` or `characters` is touched. */
export function writePreparedTeam(teams: any[], characters: Record<string, any>, teamId: string, run: PreparedTeam, options: { rotations?: boolean } = {}): ImportResult {
  const target = teams.find((t) => t.id === teamId);
  if (!target) throw new Error("The team to update no longer exists.");
  // under the keys the saved team holds its three by: a male Rover's team names him, the run names the female form
  const ids = teamIdsForAccount(target.characterIds as Array<string | null>, characters);
  const forTeam = preparedForTeam(run, ids);
  const written = forTeam && reslotActions(forTeam, ids);
  if (!forTeam || !written) throw new Error(`${target.name} does not hold the same three resonators as the rankings row.`);
  const prepared = forTeam;
  const before = syncedContent(target);
  target.characterIds = ids;
  target.actions = written.map((a) => ({ ...a, id: randomString(12) }));
  // as the page writes it: a resistance table per attribute the team had (Ryan's enemy panel, #775) goes with the old
  // enemy; it wins over `enemyResist`, so left in the file the synced team read the old enemy's resistances. So does
  // that enemy's Defense Level
  target.enemyConfig = { ...(target.enemyConfig ?? {}), ...enemyConfigForTeam(prepared.enemyConfig, target.enemyConfig) };
  if (prepared.duration != null) target.duration = prepared.duration;
  if (isGeneratedTeamName(target.name)) target.name = prepared.teamName;
  target.description = prepared.description;
  target.handoffs = prepared.handoffs;
  // the engine it was read from, as the page stamps it: without it the synced export, once imported, still read as behind
  if (syncMoved(before, target)) target.syncedAt = Date.now();
  target.wuwaCalcCommit = WUWA_CALC_COMMIT;
  const saved: string[] = [];
  const skipped: string[] = [];
  if (options.rotations) {
    for (const r of prepared.rotations) {
      // the record the account has for that kit, whichever key the team holds
      const c = characters[rileyAccountKeyOf(r.key, characters)];
      if (!c || !r.actions.length) { skipped.push(r.name); continue; }
      // a re-run must not append the same loop again: replace a rotation already saved under this name
      const existing = (c.rotations ?? []).findIndex((x: any) => x?.name === r.rotationName);
      if (existing >= 0) c.rotations[existing] = { ...toCharacterRotation(r, existing), id: c.rotations[existing].id };
      else c.rotations = [...(c.rotations ?? []), toCharacterRotation(r, (c.rotations ?? []).length)];
      saved.push(r.name);
    }
  }
  return {
    teamId: target.id,
    teamName: prepared.teamName,
    actions: prepared.actions.length,
    actionList: toImportedActions(written),
    replaced: true,
    members: prepared.members.slice().sort((a, b) => a.slot - b.slot).map((m) => m.name),
    memberDetails: prepared.members,
    enemyConfig: prepared.enemyConfig,
    enemySeen: prepared.enemySeen,
    characterRotationsSaved: saved,
    characterRotationsSkipped: skipped,
    notPorted: prepared.notPorted,
    statuses: prepared.statuses,
    duration: prepared.duration,
  };
}
