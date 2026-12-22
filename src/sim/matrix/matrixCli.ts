// Wuthering Tools+ — `npm run cli -- matrix`: the Endstate Matrix plan headless (the /matrix page's numbers) on an
// export's account. Node-only (the CLI imports it lazily).
import type { ExportFile } from "../cli/exportFile";
import { table } from "../cli/format";
import { rileyHeadless, type HeadlessRiley } from "../engine/rileyNode";
import { solveMine } from "../engine/rileyRun";
import { packerOf } from "./matrixPacker";
import { costOfChoices, hasChoices, planMatrix, teamIdOf, type MatrixPlan, type MatrixTeam, type Packer, type PlanOptions, type RosterEntry } from "./matrixPlan";
import { runMatrixCheck, type MatrixCheck, type MatrixRunner } from "./matrixRun";
import { MATRIX_CIRCUIT, MATRIX_ROTATIONS, roundEnds } from "./matrixScore";

/** Riley's packing, straight from the submodule (tsx has no `@skittle` alias). */
export async function nodePacker(): Promise<Packer> {
  return packerOf(await import(/* @vite-ignore */ new URL("../../../vendor/wuwa_calc/src/solve/packing.ts", import.meta.url).href));
}

export interface MatrixCliOptions {
  /** names as typed: a resonator's name or app key, any case, spaces optional */
  emergency?: string;
  exclude?: string[];
  /** teams as "A+B+C" (or "A,B,C" inside one --pin) */
  pin?: string[];
  ban?: string[];
  maxTeams?: number | null;
}

export interface MatrixCliResult {
  check: MatrixCheck;
  options: PlanOptions;
  plan: MatrixPlan;
  /** the plan without the pins, bans and left-out resonators (the same Emergency Agent and team limit); null when there are none */
  best: MatrixPlan | null;
  ms: number;
}

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** A typed name → the roster's app key: exact name or key first, then a unique prefix or part. */
export function resolveResonator(typed: string, roster: readonly RosterEntry[]): string {
  const want = norm(typed);
  if (!want) throw new Error("an empty resonator name");
  const exact = roster.filter((r) => norm(r.name) === want || norm(r.appKey) === want);
  const loose = exact.length ? exact : roster.filter((r) => norm(r.name).includes(want) || norm(r.appKey).includes(want));
  if (loose.length === 1) return loose[0]!.appKey;
  if (!loose.length) throw new Error(`"${typed}" is not a resonator this account owns (owned: ${roster.map((r) => r.name).join(", ")})`);
  throw new Error(`"${typed}" fits more than one resonator: ${loose.map((r) => r.name).join(", ")}`);
}

/** A typed team ("Lupa+Lynae+Aemeath") → a candidate's id. */
export function resolveTeam(typed: string, teams: readonly MatrixTeam[], roster: readonly RosterEntry[]): string {
  const parts = typed.split(/[+,]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length !== 3) throw new Error(`a team is three resonators joined with "+": "${typed}"`);
  const id = teamIdOf(parts.map((p) => resolveResonator(p, roster)));
  if (!teams.some((t) => t.id === id)) throw new Error(`"${typed}" is not a team wuwa_calc lists for this account`);
  return id;
}

/** The headless seam as the pass's runner. */
export function headlessRunner(riley: HeadlessRiley): MatrixRunner {
  const E = riley.engine;
  return {
    commit: E.commit,
    teams: async () => riley.teams,
    blocked: async () => riley.blocked,
    solveMine: async (keys, o = {}) => solveMine(E, keys, { account: o.account ?? riley.account, blocked: riley.blocked, onProgress: o.onProgress, matrix: o.matrix }),
  };
}

export async function matrixPlanOf(exp: ExportFile, cli: MatrixCliOptions = {}): Promise<MatrixCliResult> {
  const riley = await rileyHeadless(exp);
  const t0 = performance.now();
  const check = await runMatrixCheck(headlessRunner(riley), { account: riley.account });
  const pack = await nodePacker();
  const options: PlanOptions = {
    emergency: cli.emergency ? resolveResonator(cli.emergency, check.roster) : null,
    exclude: (cli.exclude ?? []).map((n) => resolveResonator(n, check.roster)),
    pinned: (cli.pin ?? []).map((t) => resolveTeam(t, check.teams, check.roster)),
    banned: (cli.ban ?? []).map((t) => resolveTeam(t, check.teams, check.roster)),
    maxTeams: cli.maxTeams ?? null,
  };
  const plan = planMatrix(check.teams, check.roster, pack, options);
  const best = hasChoices(options) ? planMatrix(check.teams, check.roster, pack, { emergency: options.emergency, maxTeams: options.maxTeams }) : null;
  return { check, options, plan, best, ms: Math.round(performance.now() - t0) };
}

const n = (x: number): string => Math.round(x).toLocaleString("en-US");

export function printMatrix(r: MatrixCliResult): void {
  const { check, plan, best, options } = r;
  const nameOf = (appKey: string): string => check.roster.find((x) => x.appKey === appKey)?.name ?? appKey;
  console.log(`Endstate Matrix plan · wuwa_calc ${check.key.split("|")[0]} at your account, every Matrix Buff on`);
  console.log(`${check.scanned} team variants solved, ${check.teams.length} trios you can field, in ${r.ms} ms (sim, perfect execution)`);
  const facts: string[] = [];
  if (options.emergency) facts.push(`Emergency Agent ${nameOf(options.emergency)} (+1 Vigor)`);
  if (plan.maxTeams !== null) facts.push(`at most ${plan.maxTeams} teams (Stability Accords)`);
  if (options.exclude?.length) facts.push(`left out: ${options.exclude.map(nameOf).join(", ")}`);
  if (facts.length) console.log(facts.join(" · "));
  console.log("");
  console.log(
    table([
      ["  #", "Team", "Avg DPR", "DPS", "Share", ""],
      ...plan.teams.map((t, i) => [
        `  ${i + 1}`,
        t.members.map((m) => `${m.name} S${m.sequence}R${m.refinement}${m.matrix ? "▲" : ""}${m.ownEchoes ? "" : "°"}`).join(" · "),
        n(t.dpr),
        n(t.dps),
        `${plan.total > 0 ? ((t.dpr / plan.total) * 100).toFixed(1) : "0.0"}%`,
        t.pinned ? "pinned" : "",
      ]),
    ]),
  );
  console.log("");
  console.log(`${plan.teams.length} teams · Vigor ${plan.vigor.used} of ${plan.vigor.of} · Account DPR ${n(plan.total)} · Neutral Matrix Score ${n(plan.score)}`);
  const ends = roundEnds();
  console.log(
    `Riley's neutral model: each team's DPR × ${MATRIX_ROTATIONS} rotations × ${MATRIX_CIRCUIT} (the default Power Circuit) = ${n(plan.total * MATRIX_ROTATIONS * MATRIX_CIRCUIT)} damage; ` +
      `that stops in round ${plan.reach.round} at boss ${plan.reach.boss} (${Math.round(plan.reach.into * 100)}% in). Rounds end at ${ends.map(n).join(" / ")} damage. No elements, no resistances: ▲ = Matrix Buff on.`,
  );
  const unbuilt = [...new Set(plan.teams.flatMap((t) => t.members.filter((m) => !m.ownEchoes).map((m) => m.name)))];
  if (unbuilt.length) console.log(`° no echoes of their own in this export, read on Riley's standard build (ChemX32): ${unbuilt.join(", ")}. Leave them out with --exclude to plan on built resonators only.`);
  if (best) {
    const cost = costOfChoices(best, plan);
    console.log(cost.dpr > 0 ? `Your choices cost ${n(cost.dpr)} DPR (${cost.share < 0.001 ? "under 0.1" : (cost.share * 100).toFixed(1)}%): the best plan reaches ${n(best.total)} DPR, score ${n(best.score)}.` : "Your choices cost nothing: this is also the best plan.");
  }
  const PIN_WHY: Record<string, string> = { gone: "not a team this account can field", banned: "also ruled out", excluded: "a member is left out", limit: "the team limit was full with earlier pins", vigor: "an earlier pin uses a member's Vigor" };
  for (const id of plan.droppedPins) console.log(`Pin not honoured: ${id.split("+").map(nameOf).join(" + ")} (${PIN_WHY[plan.droppedWhy[id] ?? "gone"]})`);
  const back = Object.entries(plan.excludedCost);
  if (back.length) console.log(`Left out, and what the plan changes by with them back: ${back.map(([k, v]) => `${nameOf(k)} ${v < 0 ? "−" : "+"}${n(Math.abs(v))}`).join(", ")}${back.some(([, v]) => v < 0) ? " (below zero: a pinned team of theirs returns and takes the place of stronger ones)" : ""}`);
  if (plan.bench.length) {
    const why: Record<string, string> = { excluded: "left out", noTeam: "no team you can field", partnerOut: "every team of theirs needs someone left out", limit: "team limit reached", spent: "no team of theirs fits the Vigor left" };
    console.log("");
    console.log("Vigor left:");
    console.log(table(plan.bench.map((b) => [`  ${b.name}`, `${b.vigor - b.used} of ${b.vigor} left`, why[b.reason] ?? b.reason])));
  }
  // in the page's words (MatrixView `skippedText`)
  const SKIPPED: Record<string, string> = {
    noBuild: "need a higher sequence than you have",
    notInApp: "field a resonator this app has not released",
    unknownTeam: "are no longer on Riley's team list",
    error: "wuwa_calc could not run at your account's state",
  };
  const skipped = Object.entries(check.skipped);
  if (skipped.length) console.log(`\nNot solved, of Riley's team builds: ${skipped.map(([why, count]) => `${count} ${SKIPPED[why] ?? why}`).join("; ")}`);
  for (const s of check.stopped) console.log(`  ${s.names.join(" · ")}: ${s.message}`);
}
