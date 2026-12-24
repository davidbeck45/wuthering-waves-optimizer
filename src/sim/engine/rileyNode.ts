// Wuthering Tools+ — the Riley run seam without a browser (CLI, vitest, capture scripts). Loads the fork's engine
// (vendor/wuwa_calc) straight from its TypeScript the way syncTeamsHeadless.ts does — a `file:` URL, so tsx /
// vite-node resolve his `.js` imports to `.ts` and vue-tsc never type-checks his tree — and runs the same
// rileyRun.ts functions the solver worker runs, so the same input gives the same RunLite.
// Node-only: nothing under src/ that Vite bundles for the browser may import this module.
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { ExportFile } from "../cli/exportFile";
import { notInApp } from "../rankings/importFromRankings";
import { rileyTeamKeysFor } from "../rankings/syncTeams";
import { WUWA_CALC_COMMIT } from "./engineCommit";
import { rileyAccountOf } from "./rileyAccount";
import {
  bestOf,
  blockedKeysOf,
  listTeams,
  solveMine as solveMineOn,
  tracedRun as tracedRunOn,
  wornOf as wornOfOn,
  type MineSolve,
  type RileyAccount,
  type RileyEngine,
  type RileyPick,
  type RileyTeamInfo,
  type RunLite,
  type SubsMode,
} from "./rileyRun";

/* eslint-disable @typescript-eslint/no-explicit-any */
const VENDOR = new URL("../../../vendor/wuwa_calc/src/", import.meta.url).href;

/** The submodule's commit the way scripts/skittle-sync.mjs reads it (seven characters, cut here: git's own short form
 *  grows with the clone); the generated constant where git can't say. */
export function engineCommitFromGit(): string {
  try {
    return execSync("git rev-parse HEAD", { cwd: fileURLToPath(new URL("../../../vendor/wuwa_calc/", import.meta.url)), stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim()
      .slice(0, 7);
  } catch {
    return WUWA_CALC_COMMIT;
  }
}

let engine: Promise<RileyEngine> | null = null;
/** The fork's engine modules, loaded once per process. */
export function loadRileyEngine(): Promise<RileyEngine> {
  engine ??= (async () => {
    const load = (file: string): Promise<any> => import(/* @vite-ignore */ VENDOR + file);
    const [solver, teamrun, stats, model, substats, gear, context, status, unison, profile] = await Promise.all([
      load("solve/solver.ts"),
      load("solve/teamrun.ts"),
      load("engine/def/stats.ts"),
      load("page/model.ts"),
      load("echoes/substats.ts"),
      // the enemy profile's modules (the ToA clear check, src/sim/endgame/effects.ts)
      // Gear / Buff / Debuff (engine/gear.ts before Riley's c37c7f4 rebuild)
      load("engine/def/gear.ts"),
      // his kit-facing hook API: one barrel over hooks/reads, statwrite, stacks and queue (engine/context.ts was
      // taken apart in c37c7f4; every hook effects.ts calls is re-exported here)
      load("engine/hooks/context.ts"),
      load("resonators/status.ts"),
      load("resonators/unison.ts"),
      load("shared/profile.ts").catch(() => null),
    ]);
    if (typeof solver.setAccountState !== "function") throw new Error("this engine has no `mine` Team Cost — vendor/wuwa_calc must be the fork's plus branch");
    const floor = profile ? { gear, context, status, unison, profile } : undefined;
    return { solver, teamrun, stats, model, substats, commit: engineCommitFromGit(), ...(floor ? { floor } : {}) };
  })();
  return engine;
}

export interface HeadlessRiley {
  engine: RileyEngine;
  account: RileyAccount | null;
  /** app keys the app has not released (Lily until Ryan's 3.8; Anna and Lucielle since Riley's c37c7f4) — every
   *  request carries them */
  blocked: string[];
  teams: RileyTeamInfo[];
  solveMine(teamKeys: string[], opts?: { subs?: SubsMode; onProgress?: (done: number, total: number) => void; matrix?: boolean }): MineSolve[];
  /** the solves with their `worn` rows: each team on the gear the account wears (`rileyClient().wornOf`) */
  wornOf(solves: readonly MineSolve[], opts?: { subs?: SubsMode }): MineSolve[];
  tracedRun(teamKey: string, picks?: RileyPick[] | null, opts?: { subs?: SubsMode }): RunLite;
  /** his keys for a composition (app character keys, any order): every loadout variant of those three */
  teamKeysFor(characterIds: Array<string | null>): string[];
  /** the best `mine` row across a composition's variants, null when none solves */
  bestFor(characterIds: Array<string | null>, opts?: { subs?: SubsMode }): MineSolve | null;
}

/** The seam over an export's account (or a hand-made one; null = nobody registered, everyone `s0r1`). `guard` is the
 *  release guard, the app's own list by default; a test hands in one that holds a kit back (since Ryan's 3.8 the app
 *  listed every kit of Riley's until his c37c7f4 added Anna and Lucielle, which the app has no character for). */
export async function rileyHeadless(source: ExportFile | RileyAccount | null = null, guard: (keys: string[]) => string[] = notInApp): Promise<HeadlessRiley> {
  const E = await loadRileyEngine();
  const account = !source ? null : "entries" in source ? source : rileyAccountOf(source.characters, source.inventory, source.teams);
  const teams = listTeams(E);
  const blocked = blockedKeysOf(teams, guard);
  const byKey = Object.fromEntries(teams.map((t) => [t.key, t.members]));
  const teamKeysFor = (ids: Array<string | null>): string[] => rileyTeamKeysFor(ids, byKey);
  const solveMine: HeadlessRiley["solveMine"] = (keys, opts = {}) => solveMineOn(E, keys, { account, blocked, subs: opts.subs, onProgress: opts.onProgress, matrix: opts.matrix });
  return {
    engine: E,
    account,
    blocked,
    teams,
    solveMine,
    wornOf: (solves, opts = {}) => wornOfOn(E, solves, { account, blocked, subs: opts.subs }),
    tracedRun: (teamKey, picks = null, opts = {}) => tracedRunOn(E, teamKey, picks, { account, blocked, subs: opts.subs }),
    teamKeysFor,
    bestFor: (ids, opts = {}) => bestOf(solveMine(teamKeysFor(ids), opts)),
  };
}
