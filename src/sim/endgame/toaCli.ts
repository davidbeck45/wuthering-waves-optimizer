// Wuthering Tools+ — `npm run cli -- toa`: the ToA clear check headless (the /endgame page's numbers) on an export's
// account: every timed floor's best teams with kill time and crests, then the Vigor plan for all 12 stages.
// Node-only (the CLI imports it lazily).
import type { ExportFile } from "../cli/exportFile";
import { table } from "../cli/format";
import { rileyAccountForTeam } from "../engine/rileyAccount";
import { rileyHeadless } from "../engine/rileyNode";
import { solveMine, warningLine, wornOf } from "../engine/rileyRun";
import { appKeyOf } from "../rankings/castMapper";
import { floorCurves } from "./effects";
import { clockText } from "./crests";
import { hpPending, loadSeason, seasonStatus, timedFloors, toaIndex, floorLabel, type ToaSeason } from "./toaData";
import { planInputOf, rankFloor, runToaCheck, type ToaCheck, type ToaRunner } from "./toaRun";
import { planOwnFirst, type Plan } from "./vigorPlan";
import { floorOdds } from "../critLuck/floorOdds";

export interface ToaCliResult {
  season: number;
  current: boolean;
  check: ToaCheck;
  /** the floors still waiting for their HP (a season synced before the HP sheet has its block): never timed */
  hpPending: string[];
  /** null while a floor's HP is unpublished: no team can be seated on it */
  plan: Plan | null;
  ms: number;
}

export async function toaCheck(exp: ExportFile, opts: { limit?: number; now?: number } = {}): Promise<{ season: ToaSeason; result: ToaCliResult }> {
  const now = opts.now ?? Date.now();
  const status = seasonStatus(toaIndex, now);
  if (!status.entry) throw new Error("no Tower of Adversity season has started yet in this build's data");
  const season = await loadSeason(status.entry);
  const riley = await rileyHeadless(exp);
  const E = riley.engine;
  const runner: ToaRunner = {
    commit: E.commit,
    teams: async () => riley.teams,
    // the check names the account per team: a saved team's own (its pinned builds), else the export's active builds
    solveMine: async (keys, o = {}) => solveMine(E, keys, { account: o.account ?? riley.account, blocked: riley.blocked, onProgress: o.onProgress }),
    wornOf: async (solves, o = {}) => wornOf(E, solves, { account: o.account ?? riley.account, blocked: riley.blocked }),
    curves: async (teamKey, picks, profiles, o = {}) => floorCurves(E, teamKey, picks, profiles, { account: o.account ?? riley.account, blocked: riley.blocked }, !!o.spread),
  };
  const t0 = performance.now();
  const check = await runToaCheck(runner, season, {
    account: riley.account,
    savedTeams: (exp.teams ?? []).map((t: Record<string, unknown>) => ({
      name: String(t.name ?? ""),
      characterIds: (t.characterIds as Array<string | null>) ?? [],
      account: rileyAccountForTeam(t, exp.characters, exp.inventory, exp.teams, { base: riley.account }),
    })),
    limit: opts.limit,
  });
  const owned = Object.entries(riley.account?.entries ?? {}).filter(([, e]) => e.owned).map(([name]) => appKeyOf(name));
  const waiting = hpPending(season).map((f) => f.id);
  const plan = waiting.length ? null : planOwnFirst(planInputOf(season, check, { owned }), (id) => check.candidates.some((c) => c.id === id && c.saved !== null));
  return { season, result: { season: season.season, current: status.current, check, hpPending: waiting, plan, ms: Math.round(performance.now() - t0) } };
}

export function printToa(season: ToaSeason, r: ToaCliResult): void {
  const { check, plan } = r;
  console.log(`Tower of Adversity · Season ${season.season} (${season.start} → ${season.end})${r.current ? "" : " — ended, newer data not in this build"}`);
  console.log(`${check.scanned} fieldable teams solved, ${check.candidates.length} timed on ${timedFloors(season).length} floors in ${r.ms} ms (sim, perfect execution)\n`);
  // a season in this build before the HP sheet has its block: the floors are shown as they are, nobody is timed on them
  const waiting = hpPending(season);
  if (waiting.length) {
    console.log(`Floor HP not published yet: ${waiting.map((f) => floorLabel(f.id)).join(", ")}. No team is timed there and no plan is made until it is.`);
    for (const f of waiting) console.log(`  ${floorLabel(f.id)} · ${f.enemies.map((e) => e.name).join(", ")} · Lv${f.level} · goals ${f.goals.map((g) => `${g}s`).join(" / ")} left · ${f.effects.flatMap((e) => e.model.map((m) => m.label)).join("; ")}`);
    console.log("");
  }
  for (const f of timedFloors(season)) {
    const rows = rankFloor(check, f.id).slice(0, 5);
    console.log(`${floorLabel(f.id)} · ${f.enemies.map((e) => (e.count > 1 ? `${e.name} ×${e.count}` : e.name)).join(", ")} · ${(f.hp ?? 0).toLocaleString("en-US")} HP · Lv${f.level} · goals ${f.goals.map((g) => `${g}s`).join(" / ")} left`);
    console.log(
      table([
        ["  Team", "DPS", "Kill", "Crests", "Clear / ★ / ★★ / ★★★ (crit luck)"],
        ...rows.map(({ result, team }) => {
          const odds = floorOdds(f.goals, result.odds);
          return [
            `  ${team.names.join(" · ")}${team.saved ? " (saved)" : ""}${team.warning ? " !" : ""}`,
            team.refused ? "-" : Math.round(team.dps).toLocaleString("en-US"),
            `${clockText(result.seconds)}${result.extrapolated ? " *" : ""}`,
            "★".repeat(result.crests) || "-",
            odds ? [odds.clearText, ...odds.crests.map((c) => c.text)].join(" / ") : "-",
          ];
        }),
      ]),
    );
    for (const { team } of rows) if (team.warning) console.log(`  ! ${team.names.join(" · ")}: ${warningLine(team.warning, team.warningFloor)}`);
    console.log("");
  }
  if (waiting.length || !plan) return;
  console.log(`Plan: ${plan.crests} / ${plan.maxCrests} crests${plan.exhausted ? " (search budget hit: best found)" : ""} · * = past the end of Riley's run (opener + 3 loops), extrapolated`);
  const teams = new Map(check.candidates.map((c) => [c.id, c]));
  const resultOf = (stageId: string, teamId: string) => check.results.find((x) => x.floorId === stageId && x.teamId === teamId);
  console.log(
    table([
      ["  Stage", "Vigor", "Team", "Kill", "Crests"],
      ...plan.assignments.map((a) => {
        const team = a.option ? teams.get(a.option.id) : undefined;
        const kill = a.option ? `${clockText(a.option.seconds)}${resultOf(a.stageId, a.option.id)?.extrapolated ? " *" : ""}` : a.timed ? "—" : "spare";
        return [`  ${floorLabel(a.stageId)}`, String(a.cost), (team?.names ?? a.members).join(" · ") || "—", kill, "★".repeat(a.crests) || "-"];
      }),
    ]),
  );
}
