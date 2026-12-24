// Wuthering Tools+ — "Sync my teams" without a browser (`npm run cli -- sync-teams`). Loads the fork's
// engine (vendor/wuwa_calc, the `mine` Team Cost) straight from its TypeScript under tsx, registers the
// export's Account State, solves each saved wuwa_calc team's composition at that state (a team pinned to another build at
// that build, as the site's sync does since batch 36), runs the best row
// traced and hands it to the same `prepareTeamImport` the page uses; the result is a new teams array
// (and, with `rotations`, characters) for `writeSyncedExport` — the export on disk is never touched.
// Node-only: nothing under src/ that Vite bundles may import this module.
import type { ExportFile } from "../cli/exportFile";
import { byAccount, rileyAccountForTeam, rileyAccountOf } from "../engine/rileyAccount";
import { prepareTeamImport, type ImportResult } from "./importFromRankings";
import { registerAccount, runTeamOrRefuse, type RileyEngine } from "../engine/rileyRun";
import { joinReports, runSync, type SolvedBest, type SyncReport, type TeamLike } from "./syncTeams";
import { writePreparedTeam } from "./writePrepared";
export { writePreparedTeam };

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

  const base = rileyAccountOf(exp.characters, exp.inventory, exp.teams);
  const subs: SubsMode = options.subs ?? "standard";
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

  const saved = exp.teams as TeamLike[];
  const reports: SyncReport[] = [];
  for (const group of byAccount(saved, (team) => rileyAccountForTeam(team, exp.characters, exp.inventory, exp.teams, { base }))) {
    registerAccount({ solver: S, substats: SUB } as RileyEngine, group.account);
    reports.push(await runSync({ teams: group.teams, rileyTeams, solveBest, importInto }));
  }
  return { report: joinReports(reports, saved), teams, characters, account: base.key, subs, seconds: (Date.now() - t0) / 1000 };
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
