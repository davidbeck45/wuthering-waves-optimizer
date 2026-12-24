// Wuthering Tools+ — the ToA clear check, end to end over a Riley runner (the browser's rileyClient, or the headless
// seam): find the teams the account can field, solve each at the account's own state (`mine`, unprofiled), then run
// every candidate's best row against each timed floor's enemy profile and read its kill time and crests.
//
// Pure orchestration: no Vue, no stores. The release guard rides on the runner (`solveMine` skips a team with a
// member the app hasn't released (Lily until 3.8, nobody today) and `curves` refuses one), and `fieldableKeys` only offers teams whose
// every member the account owns.
import { ENGINE_REFUSED, type EnergyFloor, type FightCurve, type MineSolve, type RileyAccount, type RileyPick, type RileyTeamInfo, type RunMember, type SolvedRow, wornAccountKey, wornBestOf } from "../engine/rileyRun";
import { rampAt, type FloorProfileSpec } from "./effects";
import { crestsFor, teamSignature } from "./crests";
import { killTime, type TimeFactor } from "./killTime";
import { killOdds, type KillOdds } from "../critLuck/killOdds";
import { hpExpected, hpSegments, segmentProfiles, timedFloors, type ToaFloor, type ToaSeason } from "./toaData";
import { profileSignature } from "./effects";
import { inPortions } from "../perf/backgroundRun";
import { vigorPool, type PlanInput, type PlanOption, type PlanStage } from "./vigorPlan";

/** What the check needs of the engine — `rileyClient()` fits it as is. */
export interface ToaRunner {
  readonly commit: string;
  teams(signal?: AbortSignal): Promise<RileyTeamInfo[]>;
  solveMine(teamKeys: string[], opts?: { account?: RileyAccount | null; signal?: AbortSignal; onProgress?: (done: number, total: number) => void }): Promise<MineSolve[]>;
  /** the solves with their `worn` rows: the teams on the gear the account wears (`rileyClient().wornOf`) */
  wornOf(solves: MineSolve[], opts?: { account?: RileyAccount | null; signal?: AbortSignal }): Promise<MineSolve[]>;
  /** `spread`: each hit's crit rides along on the curves (the clear odds, src/sim/critLuck/killOdds.ts) */
  curves(teamKey: string, picks: RileyPick[], profiles: Array<FloorProfileSpec | null>, opts?: { account?: RileyAccount | null; signal?: AbortSignal; spread?: boolean }): Promise<FightCurve[]>;
}

/** One team the check times: a composition the account can field, on the gear its members wear. */
export interface CandidateTeam {
  /** the composition, whoever sits where (`teamSignature`) */
  id: string;
  teamKey: string;
  rowKey: string;
  /** Riley's names and this app's keys, his slot order (supports first, main DPS last as he lists them) */
  names: string[];
  appKeys: string[];
  /** the main DPS's app key */
  mainDps: string | null;
  /** team DPS against his standard target (level 100, 20 % RES) */
  dps: number;
  /** the player's own saved team of these three, by name */
  saved: string | null;
  picks: RileyPick[];
  members: Array<Pick<RunMember, "name" | "appKey" | "mainDps" | "sequence" | "weapon" | "refinement">>;
  /** his warning on the solved row (`MineSolve.best.warning`, his 20c7af0): the DPS and the kill times stand, but a
   *  member cannot fund the rotation as listed. Absent when the row has none */
  warning?: string;
  /** beside `warning`, where only the kit's own Energy Regen floor was missed (`EnergyFloor`, engine/rileyRun.ts) */
  warningFloor?: EnergyFloor;
  /** the engine cannot run the team on the gear worn, in the seam's words: it is listed, not timed, and has no DPS (0):
   *  the solver's own pick is not what the player wears */
  refused?: string;
}

/** Who of these teams wears no echo, first come first: the kill time counted a standard build for them (`wornPicks.ts`),
 *  so a page that promises crests on it says so. `accountOf`: the builds that team was timed at. */
export function standInMembers(teams: ReadonlyArray<Pick<CandidateTeam, "id" | "members">>, accountOf: (teamId: string) => Pick<RileyAccount, "gear"> | null): string[] {
  const out = new Set<string>();
  for (const t of teams) {
    const gear = accountOf(t.id)?.gear;
    if (gear) for (const m of t.members) if (!gear[m.name]?.echoes) out.add(m.appKey);
  }
  return [...out];
}

export interface FloorResult {
  floorId: string;
  teamId: string;
  /** seconds of the 300 s clock, null = the floor outlasts it */
  seconds: number | null;
  extrapolated: boolean;
  crests: number;
  /** each HP segment's end */
  splits: Array<number | null>;
  /** the floor's HP over the kill time */
  dps: number | null;
  /** where Riley's run ends (the first segment's fight), s — the time bar's extrapolated part starts there */
  fightSeconds?: number;
  /** crit luck: the kill time's distribution (src/sim/critLuck/killOdds.ts) — read with `chanceBy` for "clears in N % of
   *  runs" and each crest's chance; absent on a check from before it was kept, or where the curve carried no crits */
  odds?: KillOdds;
  /** an engine failure: shown as "—" with this */
  error?: string;
}

export interface ToaCheck {
  /** what the result was computed for — a stored one is reused only while this matches */
  key: string;
  season: number;
  computedAt: number;
  candidates: CandidateTeam[];
  results: FloorResult[];
  /** fieldable teams solved, and why the rest were skipped */
  scanned: number;
  skipped: Record<string, number>;
  /** the saved teams' first pass, painted while the rest solves (never stored, never adopted as the check) */
  partial?: boolean;
}

export interface Progress {
  phase: "teams" | "solve" | "floors";
  done: number;
  total: number;
  label: string;
}

/** What a check holds beyond kill times — bump it when a stored check must run again to show something new
 *  ("odds1": each result's crit-luck kill-time distribution; "worn1": the teams are timed on the gear worn, not on the
 *  sets and main stats the solver would pick). */
export const CHECK_CONTENT = "worn1";

/** A saved team for the check: three app keys, a name, and the account it runs at when its pins run other builds than
 *  the active ones (`rileyAccountForTeam`; absent or the check's own account: the active builds). */
export interface SavedToaTeam {
  name: string;
  characterIds: Array<string | null>;
  account?: RileyAccount | null;
}

const accountSig = wornAccountKey;

/** The saved teams that run at an account of their own, by team signature: the first saved team of a composition
 *  speaks for it, as its name does. */
export function pinnedAccounts(savedTeams: readonly SavedToaTeam[] | undefined, account: RileyAccount | null): Map<string, RileyAccount> {
  const seen = new Set<string>();
  const out = new Map<string, RileyAccount>();
  for (const t of savedTeams ?? []) {
    const ids = t.characterIds.filter((x): x is string => !!x);
    if (ids.length !== 3 || seen.has(teamSignature(ids))) continue;
    seen.add(teamSignature(ids));
    if (t.account && accountSig(t.account) !== accountSig(account)) out.set(teamSignature(ids), t.account);
  }
  return out;
}

/** The key a stored check is valid for: engine commit, account, its builds, season data, candidate breadth, content —
 *  and each saved team's own account where its pins run other builds (`pins`, from `pinnedAccounts`), so a check made
 *  before a pin moved is not served after it. */
export const checkKey = (commit: string, account: RileyAccount | null, season: ToaSeason, saved: string[], limit: number, pins: ReadonlyMap<string, RileyAccount> = new Map()): string =>
  [
    commit,
    account?.key ?? "-",
    account?.buildsKey ?? "-",
    account?.gearKey ?? "-",
    `s${season.season}`,
    season.generatedAt,
    [...saved].sort().join(","),
    limit,
    CHECK_CONTENT,
    ...(pins.size ? [[...pins].map(([sig, a]) => `${sig}@${accountSig(a)}`).sort().join(",")] : []),
  ].join("|");

/** His team keys whose every member the account owns (a 4-star / Rover form always counts, as his `mine` reads it). */
export function fieldableKeys(teams: RileyTeamInfo[], account: RileyAccount | null): string[] {
  if (!account) return [];
  return teams.filter((t) => t.members.length === 3 && t.members.every((m) => m.free || account.entries[m.name]?.owned)).map((t) => t.key);
}

/** The candidates to time: the best variant of every composition solved, the player's saved teams always, then by
 *  DPS — the best team of every main DPS first (so a floor's element can still pick an odd one), up to `limit`. */
export function pickCandidates(solves: MineSolve[], saved: Map<string, string>, limit = 30): CandidateTeam[] {
  const best = new Map<string, MineSolve>();
  for (const s of solves) {
    if (s.status !== "ok" || !s.best || !s.fieldable) continue;
    const id = teamSignature(s.appKeys);
    const was = best.get(id);
    if (!was || s.best.total > was.best!.total || (s.best.total === was.best!.total && s.teamKey < was.teamKey)) best.set(id, s);
  }
  const ranked = [...best.entries()].sort((a, b) => b[1].best!.total - a[1].best!.total || (a[0] < b[0] ? -1 : 1));
  const chosen = new Set<string>();
  for (const [id] of ranked) if (saved.has(id)) chosen.add(id);
  const mainOf = (s: MineSolve): string => s.best!.members.find((m) => m.mainDps)?.appKey ?? s.appKeys[s.appKeys.length - 1]!;
  const mains = new Set<string>();
  for (const [id, s] of ranked) {
    if (chosen.size >= limit) break;
    if (mains.has(mainOf(s))) continue;
    mains.add(mainOf(s));
    chosen.add(id);
  }
  for (const [id] of ranked) {
    if (chosen.size >= limit) break;
    chosen.add(id);
  }
  return ranked
    .filter(([id]) => chosen.has(id))
    .map(([id, s]) => candidateOf(id, s, s.best!, saved.get(id) ?? null));
}

const candidateOf = (id: string, s: MineSolve, row: SolvedRow, saved: string | null): CandidateTeam => ({
  id,
  teamKey: s.teamKey,
  rowKey: row.rowKey,
  names: s.names,
  appKeys: s.appKeys,
  mainDps: row.members.find((m) => m.mainDps)?.appKey ?? null,
  dps: row.total,
  saved,
  picks: row.picks,
  members: row.members.map((m) => ({ name: m.name, appKey: m.appKey, mainDps: m.mainDps, sequence: m.sequence, weapon: m.weapon, refinement: m.refinement })),
  ...(row.warning ? { warning: row.warning } : {}),
  ...(row.warning && row.warningFloor ? { warningFloor: row.warningFloor } : {}),
});

/** The same teams on the gear worn: each composition's variants run once more on it (`wornOf`), the one the player
 *  plays kept (`wornBestOf`, as on Energy check, Rotation and Teams), strongest first. A team the engine refuses on that
 *  gear stays in the list with the reason. */
export async function wornCandidates(candidates: CandidateTeam[], solves: MineSolve[], wornOf: (variants: MineSolve[], teamId: string) => Promise<MineSolve[]>): Promise<CandidateTeam[]> {
  const variants = new Map<string, MineSolve[]>();
  for (const s of solves) if (s.status === "ok" && s.best && s.fieldable) variants.set(teamSignature(s.appKeys), [...(variants.get(teamSignature(s.appKeys)) ?? []), s]);
  const out: CandidateTeam[] = [];
  for (const c of candidates) {
    const worn = await wornOf(variants.get(c.id) ?? [], c.id);
    const best = wornBestOf(worn);
    out.push(best ? candidateOf(c.id, best, best.worn, c.saved) : { ...c, dps: 0, refused: worn.find((s) => s.message)?.message ?? "wuwa_calc could not run this team on the echoes it wears" });
  }
  return out.sort((a, b) => b.dps - a.dps || (a.id < b.id ? -1 : 1));
}

/** A floor's time-dependent damage factor (its DMG-taken ramps), 1 where it has none. */
export function floorFactor(floor: ToaFloor): TimeFactor {
  const ramps = floor.effects.flatMap((e) => e.model).filter((m): m is Extract<typeof m, { kind: "ramp" }> => m.kind === "ramp");
  if (!ramps.length) return () => 1;
  return (t) => 1 + ramps.reduce((s, r) => s + rampAt(r, t), 0) / 100;
}

/** Every distinct engine profile the season's timed floors need, and where each floor's segments find theirs. */
export function seasonProfiles(season: ToaSeason): { profiles: FloorProfileSpec[]; byFloor: Map<string, number[]> } {
  const profiles: FloorProfileSpec[] = [];
  const index = new Map<string, number>();
  const byFloor = new Map<string, number[]>();
  for (const f of timedFloors(season)) {
    byFloor.set(
      f.id,
      segmentProfiles(f).map((p) => {
        const sig = profileSignature(p);
        let i = index.get(sig);
        if (i === undefined) {
          i = profiles.push(p) - 1;
          index.set(sig, i);
        }
        return i;
      }),
    );
  }
  return { profiles, byFloor };
}

/** One candidate's kill time on each timed floor, off its curves (index-aligned with `seasonProfiles`). */
export function floorResults(season: ToaSeason, team: CandidateTeam, curves: FightCurve[], byFloor: Map<string, number[]>): FloorResult[] {
  return timedFloors(season).map((f) => {
    const segs = hpSegments(f);
    const at = byFloor.get(f.id) ?? [];
    const fight = segs.map((s, i) => ({ hp: s.hp, curve: curves[at[i]!]! }));
    const factor = floorFactor(f);
    const kill = killTime(fight, factor);
    const odds = killOdds(fight, factor, { seed: `${team.rowKey}|${f.id}` });
    return {
      floorId: f.id,
      teamId: team.id,
      seconds: kill.seconds === null ? null : Math.round(kill.seconds * 10) / 10,
      extrapolated: kill.extrapolated,
      crests: crestsFor(f.goals, kill.seconds),
      splits: kill.splits.map((s) => (s === null ? null : Math.round(s * 10) / 10)),
      dps: kill.seconds ? Math.round((f.hp ?? 0) / kill.seconds) : null,
      fightSeconds: curves[at[0]!]?.seconds,
      ...(odds ? { odds: { q: odds.q.map((x) => (x === null ? null : Math.round(x * 20) / 20)), method: odds.method } } : {}),
    };
  });
}

const failed = (season: ToaSeason, team: CandidateTeam, error: string): FloorResult[] =>
  timedFloors(season).map((f) => ({ floorId: f.id, teamId: team.id, seconds: null, extrapolated: false, crests: 0, splits: [], dps: null, error }));

/** The candidates a check could not time (the engine failed on them, its worker crashed under them): they drop to the
 *  bottom of every floor and out of the plan, so the page says so and such a check is never kept (2026-11-08 hunt F4:
 *  a worker that ran out of memory left David's first saved team out of every visit's plan). */
export function failedTeams(check: Pick<ToaCheck, "results" | "candidates">): string[] {
  const ids = new Set(check.candidates.map((c) => c.id));
  return [...new Set(check.results.filter((r) => r.error && !isStopped(r.error) && ids.has(r.teamId)).map((r) => r.teamId))];
}

/** A run Riley's engine stopped (since his f63d70a a press not valid at the account's state throws; the seam words it
 *  `ENGINE_REFUSED`, naming the team): the same on every try, so it is neither retried nor a reason to drop the check. */
const isStopped = (error: string): boolean => error.startsWith(ENGINE_REFUSED);

/** The candidates the engine stopped, each once, with the seam's words (which team, which press, what it needs). They
 *  drop out of the floors and the plan like a failed team, but the check is kept: another try gives the same. */
export function stoppedTeams(check: Pick<ToaCheck, "results" | "candidates">): Array<{ teamId: string; message: string }> {
  const ids = new Set(check.candidates.map((c) => c.id));
  const out = new Map<string, string>();
  for (const r of check.results) if (r.error && isStopped(r.error) && ids.has(r.teamId) && !out.has(r.teamId)) out.set(r.teamId, r.error);
  return [...out].map(([teamId, message]) => ({ teamId, message }));
}

/** What a check has worked out so far, so a run that was stopped or failed goes on from there: the solves (by the
 *  account's builds and team key) and each timed team's results (by composition and row). */
export interface ToaMemory {
  solves: Map<string, MineSolve>;
  timed: Map<string, FloorResult[]>;
}
export const newToaMemory = (): ToaMemory => ({ solves: new Map(), timed: new Map() });
/** Teams solved per request, as the Matrix plan does (matrix/matrixRun.ts `PORTION`). */
const PORTION = 48;

/** Tries per team: a worker that crashed starts afresh on the next ask (rileyClient), so a second try usually works. */
const TRIES = 2;

/** The whole check: scan → solve → time every candidate on every timed floor. With `onPartial`, the player's saved
 *  teams go first — solved and timed on their own (about a second), handed over as a `partial` check so the page can
 *  paint them — then the rest of the fieldable teams; the final check is the same as without it (the saved teams'
 *  curves are reused only where the full pass picks the same row). */
export async function runToaCheck(
  runner: ToaRunner,
  season: ToaSeason,
  opts: {
    account: RileyAccount | null;
    /** the player's saved teams: three app keys and a name each, and the account a team runs at when its pins run
     *  other builds than the active ones — that team is solved and timed there, as Teams scores it */
    savedTeams?: SavedToaTeam[];
    limit?: number;
    signal?: AbortSignal;
    onProgress?: (p: Progress) => void;
    /** the saved teams' results first (see above) */
    onPartial?: (check: ToaCheck) => void;
    now?: () => number;
    /** what an earlier run of the same check had worked out: not asked for again, and added to */
    memory?: ToaMemory;
  },
): Promise<ToaCheck> {
  const { account, signal } = opts;
  const limit = opts.limit ?? 30;
  const saved = new Map<string, string>();
  for (const t of opts.savedTeams ?? []) {
    const ids = t.characterIds.filter((x): x is string => !!x);
    if (ids.length === 3 && !saved.has(teamSignature(ids))) saved.set(teamSignature(ids), t.name);
  }
  opts.onProgress?.({ phase: "teams", done: 0, total: 1, label: "Reading the list of teams" });
  const teams = await runner.teams(signal);
  const keys = fieldableKeys(teams, account);
  const { profiles, byFloor } = seasonProfiles(season);
  const pinned = pinnedAccounts(opts.savedTeams, account);
  /** the account a composition runs at: a saved team's own (its pinned builds), else the active builds */
  const accountFor = (teamId: string): RileyAccount | null => pinned.get(teamId) ?? account;
  const key = checkKey(runner.commit, account, season, [...saved.keys()], limit, pinned);
  const now = opts.now ?? Date.now;
  /** each timed candidate's results, by composition and row: the full pass reuses the saved teams' first pass */
  const memory = opts.memory ?? newToaMemory();
  const timed = memory.timed;
  async function time(candidates: CandidateTeam[], label: (team: CandidateTeam) => string): Promise<FloorResult[]> {
    const results: FloorResult[] = [];
    for (let i = 0; i < candidates.length; i++) {
      const team = candidates[i]!;
      if (team.refused) {
        results.push(...failed(season, team, team.refused));
        continue;
      }
      const kept = timed.get(`${team.id}|${team.rowKey}`);
      // a team the first pass could not time is tried again, not carried into the check
      if (kept && !kept.some((r) => r.error)) {
        results.push(...kept);
        continue;
      }
      opts.onProgress?.({ phase: "floors", done: i, total: candidates.length, label: label(team) });
      let mine: FloorResult[] = [];
      for (let attempt = 1; attempt <= TRIES; attempt++) {
        try {
          const curves = await runner.curves(team.teamKey, team.picks, profiles, { account: accountFor(team.id), signal, spread: true });
          mine = floorResults(season, team, curves, byFloor);
          break;
        } catch (e) {
          if (signal?.aborted) throw e;
          mine = failed(season, team, e instanceof Error ? e.message : String(e));
          if (isStopped(mine[0]?.error ?? "")) break;
        }
      }
      timed.set(`${team.id}|${team.rowKey}`, mine);
      results.push(...mine);
    }
    return results;
  }
  const skippedOf = (solves: MineSolve[]): Record<string, number> => {
    const skipped: Record<string, number> = {};
    for (const s of solves) if (s.status !== "ok") skipped[s.reason ?? "error"] = (skipped[s.reason ?? "error"] ?? 0) + 1;
    return skipped;
  };

  // 1. the saved teams on their own, when there are others to solve after them
  const byKey = new Map(teams.map((t) => [t.key, t]));
  const signatureOf = (k: string): string => teamSignature(byKey.get(k)!.members.map((m) => m.appKey));
  /** solve his keys, each at its team's account, in the order asked (one request per account) */
  async function solve(list: string[], label: string): Promise<MineSolve[]> {
    const groups = new Map<RileyAccount | null, string[]>();
    for (const k of list) {
      const a = accountFor(signatureOf(k));
      groups.set(a, [...(groups.get(a) ?? []), k]);
    }
    const out = new Map<string, MineSolve>();
    let before = 0;
    for (const [a, ks] of groups) {
      const start = before;
      const at = (k: string): string => `${a?.key ?? "-"}|${a?.buildsKey ?? "-"}|${k}`;
      const solved = await inPortions(ks.map(at), memory.solves, {
        size: PORTION,
        signal,
        ask: (portion, onProgress) => runner.solveMine(portion.map((x) => x.slice(at("").length)), { account: a, signal, onProgress }),
        onProgress: (done) => opts.onProgress?.({ phase: "solve", done: start + done, total: list.length, label }),
      });
      ks.forEach((k, i) => out.set(k, solved[i]!));
      before += ks.length;
    }
    return list.map((k) => out.get(k)!);
  }
  /** the timed teams on the gear worn, each at its own account */
  const onGearWorn = (picked: CandidateTeam[], from: MineSolve[]): Promise<CandidateTeam[]> =>
    wornCandidates(picked, from, (variants, teamId) => runner.wornOf(variants, { account: accountFor(teamId), signal }));
  const savedKeys = opts.onPartial ? keys.filter((k) => saved.has(signatureOf(k))) : [];
  const solves: MineSolve[] = [];
  if (opts.onPartial && savedKeys.length && savedKeys.length < keys.length) {
    const first = await solve(savedKeys, "Working out your saved teams first");
    solves.push(...first);
    const mine = await onGearWorn(pickCandidates(first, saved, limit).filter((c) => c.saved), first);
    if (mine.length) {
      const results = await time(mine, (team) => `Timing each floor with your ${team.names.join(" · ")}`);
      opts.onPartial({ key: `${key}|partial`, season: season.season, computedAt: now(), candidates: mine, results, scanned: first.length, skipped: skippedOf(first), partial: true });
    }
  }

  // 2. every other team the account can field
  const done = new Set(solves.map((s) => s.teamKey));
  const rest = keys.filter((k) => !done.has(k));
  if (rest.length) solves.push(...(await solve(rest, "Working out the other teams you can field")));
  const candidates = await onGearWorn(pickCandidates(solves, saved, limit), solves);
  const results = await time(candidates, (team) => `Timing each floor with ${team.names.join(" · ")}`);
  opts.onProgress?.({ phase: "floors", done: candidates.length, total: candidates.length, label: "Done" });
  return {
    key,
    season: season.season,
    computedAt: now(),
    candidates,
    results,
    scanned: solves.length,
    skipped: skippedOf(solves),
  };
}

/** A floor's teams, best first: crests, then time, then the stronger team. */
export function rankFloor(check: Pick<ToaCheck, "results" | "candidates">, floorId: string): Array<{ result: FloorResult; team: CandidateTeam }> {
  const teams = new Map(check.candidates.map((c) => [c.id, c]));
  return check.results
    .filter((r) => r.floorId === floorId && teams.has(r.teamId))
    .map((result) => ({ result, team: teams.get(result.teamId)! }))
    .sort(
      (a, b) =>
        b.result.crests - a.result.crests ||
        (a.result.seconds ?? Infinity) - (b.result.seconds ?? Infinity) ||
        b.team.dps - a.team.dps ||
        (a.team.id < b.team.id ? -1 : 1),
    );
}

/* ------------------------------------------------------------------------------------------- the plan */

/** The 12 stages as the planner takes them: the timed floors with every candidate's result as an option (its
 *  seconds scaled by the team's pace where the player asked for it), the low side floors as spare stages. */
export function planInputOf(
  season: ToaSeason,
  check: Pick<ToaCheck, "results" | "candidates">,
  opts: { owned?: string[]; paceOf?: (teamId: string) => number | null; vigor?: number } = {},
): PlanInput {
  const teams = new Map(check.candidates.map((c) => [c.id, c]));
  const stages: PlanStage[] = [];
  for (const tower of season.towers) {
    for (const f of tower.floors) {
      if (f.hp) {
        const options: PlanOption[] = check.results
          .filter((r) => r.floorId === f.id && teams.has(r.teamId))
          .map((r) => {
            const pace = opts.paceOf?.(r.teamId) ?? null;
            const seconds = r.seconds === null ? null : pace ? r.seconds * pace : r.seconds;
            return { id: r.teamId, members: teams.get(r.teamId)!.appKeys, seconds, crests: crestsFor(f.goals, seconds) };
          });
        stages.push({ id: f.id, cost: f.cost, timed: true, options });
      }
      // a Hazard floor or a side tower's 4th whose HP is not published yet is no spare stage: nobody is timed on it,
      // so it earns nothing here (a season synced on its first day counted all 12 stages as 36 assumed crests)
      else if (hpExpected(f)) stages.push({ id: f.id, cost: f.cost, timed: true, options: [] });
      else stages.push({ id: f.id, cost: f.cost, timed: false, options: [], assumedCrests: f.goals.length });
    }
  }
  // spare picks prefer whoever the timed stages need least: never in a candidate, then the weakest team they're in
  const strength = new Map<string, number>();
  for (const c of check.candidates) for (const k of c.appKeys) strength.set(k, Math.max(strength.get(k) ?? 0, c.dps));
  // one entry per Vigor pool (Rover's forms are one resonator), the account's own form where it set one up
  const seen = new Set<string>();
  const roster = [...(opts.owned ?? []), ...check.candidates.flatMap((c) => c.appKeys)]
    .filter((k) => !seen.has(vigorPool(k)) && !!seen.add(vigorPool(k)))
    .sort((a, b) => (strength.get(a) ?? 0) - (strength.get(b) ?? 0) || (a < b ? -1 : 1));
  return { stages, roster, vigor: opts.vigor };
}
