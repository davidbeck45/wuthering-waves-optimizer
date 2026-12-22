// Wuthering Tools+ — the Endstate Matrix plan's engine pass, over a Riley runner (the browser's rileyClient, or the
// headless seam): every team of his list the account can field, solved at the account's own state (`mine`: its
// sequences, weapons and worn echoes) with every Matrix Buff on, the way his Value page scores an account. One solve
// per team key in the app's one solver worker; the packing after it is a few milliseconds (matrixPlan.ts).
//
// Pure orchestration: no Vue, no stores. The release guard rides on the runner (`solveMine` skips a team with a member
// the app has not released, `blocked` keeps such a member off the roster).
import type { MineSolve, RileyAccount, RileyTeamInfo } from "../engine/rileyRun";
import { inPortions } from "../perf/backgroundRun";
import { matrixTeamsOf, vigorPool, type MatrixTeam, type RosterEntry } from "./matrixPlan";

/* eslint-disable no-unused-vars -- the parameters of interface methods and function types */
/** What the pass needs of the engine — `rileyClient()` fits it as is. */
export interface MatrixRunner {
  readonly commit: string;
  teams(signal?: AbortSignal): Promise<RileyTeamInfo[]>;
  blocked(signal?: AbortSignal): Promise<string[]>;
  solveMine(teamKeys: string[], opts?: { account?: RileyAccount | null; signal?: AbortSignal; onProgress?: (done: number, total: number) => void; matrix?: boolean }): Promise<MineSolve[]>;
}
type OnProgress = (p: MatrixProgress) => void;
/** the teams known so far, strongest first: not final, a stronger one may still come */
type OnPartial = (teams: MatrixTeam[]) => void;
/* eslint-enable no-unused-vars */

export interface MatrixCheck {
  /** what the result was computed for — a saved one is reused only while this matches */
  key: string;
  computedAt: number;
  /** every trio the account can field, strongest first */
  teams: MatrixTeam[];
  /** everyone the account owns among his resonators */
  roster: RosterEntry[];
  /** team keys solved, and why the others gave no team */
  scanned: number;
  skipped: Record<string, number>;
  /** teams his engine stopped at this account's state, with its words (at most a few are kept) */
  stopped: Array<{ names: string[]; message: string }>;
}

export interface MatrixProgress {
  phase: "teams" | "solve";
  done: number;
  total: number;
  label: string;
}

/** What a check holds — bump it when a saved check must run again to show something new. */
export const CHECK_CONTENT = "matrix1";

/** The key a saved check is valid for: engine commit, account, its builds, content. */
export const matrixKey = (commit: string, account: RileyAccount | null): string => [commit, account?.key ?? "-", account?.buildsKey ?? "-", CHECK_CONTENT].join("|");

/** His team keys whose every member the account owns (a 4-star / Rover form always counts, as his `mine` reads it). */
export function fieldableKeys(teams: readonly RileyTeamInfo[], account: RileyAccount | null): string[] {
  if (!account) return [];
  return teams.filter((t) => t.members.length === 3 && t.members.every((m) => m.free || account.entries[m.name]?.owned)).map((t) => t.key);
}

/** Everyone the account owns among his resonators, released ones only, by name: 2 Vigor where his roster pages say
 *  so. The Rover's forms all stay (one Vigor pool, `vigorPool`), so a team of any form finds its entry. */
export function rosterOf(teams: readonly RileyTeamInfo[], account: RileyAccount | null, blocked: readonly string[] = []): RosterEntry[] {
  if (!account) return [];
  const hidden = new Set(blocked);
  const out = new Map<string, RosterEntry>();
  for (const t of teams) {
    for (const m of t.members) {
      if (out.has(m.appKey) || hidden.has(m.appKey)) continue;
      if (!(m.free || account.entries[m.name]?.owned)) continue;
      out.set(m.appKey, { name: m.name, appKey: m.appKey, vigor: m.vigor === 2 ? 2 : 1 });
    }
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The roster as one row per Vigor pool (the Rover once, as the form listed first). */
export function poolsOf(roster: readonly RosterEntry[]): RosterEntry[] {
  const seen = new Set<string>();
  return roster.filter((r) => !seen.has(vigorPool(r.appKey)) && !!seen.add(vigorPool(r.appKey)));
}

const STOPPED_KEPT = 6;
/** Teams asked for at once. The solvers share them in parts of four, and a page opened meanwhile waits for one part;
 *  twelve at once kept three of the four solvers busy and all of them waiting at each end (472 teams on a phone-speed
 *  CPU: 15 s, with 48 11 s). What a stop throws away is one portion, and the rileyClient remembers 200 answers. */
export const PORTION = 48;
/** The first portion: "Strongest teams so far" is drawn between portions, so with 48 alone an account of 48 teams or
 *  fewer looked at grey rows until its plan was done, and everyone else waited four times as long for the first ones. */
export const FIRST_PORTION = 12;

/** The whole pass: his teams → the fieldable keys → one solve each with Matrix Buffs on → the candidates. `known` holds
 *  the solves an earlier run of the same key had finished (they are not asked for again) and takes the new ones. */
export async function runMatrixCheck(
  runner: MatrixRunner,
  opts: { account: RileyAccount | null; signal?: AbortSignal; onProgress?: OnProgress; now?: () => number; known?: Map<string, MineSolve>; onPartial?: OnPartial },
): Promise<MatrixCheck> {
  const { account, signal } = opts;
  opts.onProgress?.({ phase: "teams", done: 0, total: 1, label: "Reading the list of teams" });
  const [teams, blocked] = await Promise.all([runner.teams(signal), runner.blocked(signal)]);
  const keys = fieldableKeys(teams, account);
  const label = "Working out every team you can field";
  const known = opts.known ?? new Map<string, MineSolve>();
  const solves = await inPortions(keys, known, {
    size: PORTION,
    first: FIRST_PORTION,
    signal,
    ask: (portion, onProgress) => runner.solveMine(portion, { account, signal, matrix: true, onProgress }),
    onProgress: (done) => opts.onProgress?.({ phase: "solve", done, total: keys.length, label }),
    onPortion: () => opts.onPartial?.(matrixTeamsOf([...known.values()])),
  });
  const skipped: Record<string, number> = {};
  const stopped: MatrixCheck["stopped"] = [];
  for (const s of solves) {
    if (s.status === "ok") continue;
    const why = s.reason ?? "error";
    skipped[why] = (skipped[why] ?? 0) + 1;
    if (why === "error" && stopped.length < STOPPED_KEPT) stopped.push({ names: [...s.names], message: String(s.message ?? "") });
  }
  return {
    key: matrixKey(runner.commit, account),
    computedAt: (opts.now ?? Date.now)(),
    teams: matrixTeamsOf(solves),
    roster: rosterOf(teams, account, blocked),
    scanned: solves.length,
    skipped,
    stopped,
  };
}

/** A saved check's shape, as far as the page reads it. */
export function isMatrixCheck(value: unknown): value is MatrixCheck {
  const c = value as MatrixCheck | null;
  return (
    !!c &&
    typeof c === "object" &&
    typeof c.key === "string" &&
    Array.isArray(c.teams) &&
    Array.isArray(c.roster) &&
    c.teams.every((t) => t && typeof t.id === "string" && Array.isArray(t.appKeys) && t.appKeys.length === 3 && typeof t.dpr === "number" && Array.isArray(t.members)) &&
    c.roster.every((r) => r && typeof r.appKey === "string" && typeof r.name === "string")
  );
}
