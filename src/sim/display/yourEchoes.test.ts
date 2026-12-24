// @vitest-environment node
// Wuthering Tools+ — "on your echoes" is one figure for one team (batch 36): the same made-up account (the AI fixture,
// no player's) through the pages that say so — Energy check and the line on Teams (`measureComposition`), Rotation
// (`useRotationRun`), Build my team's today (`plansForTeam`), Tower of Adversity (`runToaCheck`) and the assistant's
// cue card — on Riley's real engine. The figure is the gear worn: changing one worn main stat moves all of them.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { effectScope, ref } from "vue";
import fixture from "../ai/__fixtures__/aiAccount.json";
import { parseExport } from "../cli/exportShape";
import { plansForTeam } from "../buildTeam/plans";
import { runToaCheck, type ToaRunner } from "../endgame/toaRun";
import { loadSeason, toaIndex } from "../endgame/toaData";
import { floorCurves } from "../endgame/effects";
import { measureComposition } from "../energy/energyCheck";
import { engineOfHeadless } from "../energy/energyCli";
import type { RileyClient } from "../engine/rileyClient";
import { rileyHeadless, type HeadlessRiley } from "../engine/rileyNode";
import { wornBestOf } from "../engine/rileyRun";
import { useRotationRun } from "../rotation/useRotationRun";

/* eslint-disable @typescript-eslint/no-explicit-any */

const exp = parseExport(fixture, "aiAccount.json");
const team = exp.teams[0];
const ids = team.characterIds as string[];

async function figures(riley: HeadlessRiley): Promise<Record<string, number | null>> {
  const energy = await measureComposition(engineOfHeadless(riley), ids);
  const client = {
    commit: riley.engine.commit,
    teams: async () => riley.teams,
    blocked: async () => riley.blocked,
    teamKeysFor: async (x: string[]) => riley.teamKeysFor(x),
    solveMine: async (keys: string[]) => riley.solveMine(keys),
    wornOf: async (solves: any[]) => riley.wornOf(solves),
    tracedRun: async (key: string, picks: any) => riley.tracedRun(key, picks),
  } as unknown as RileyClient;
  const page = effectScope();
  const run = page.run(() => useRotationRun(ref({ kind: "chars", chars: ids } as const), ref("mine" as const), ref(riley.account!), client))!;
  await vi.waitFor(() => expect([run.phase.value, run.problem.value?.message]).toEqual(["ready", undefined]), { timeout: 20_000 });
  const rotation = run.run.value!.total;
  const listed = Math.max(...run.variants.value.filter((v) => v.teamKey === run.teamKey.value).map((v) => v.total ?? 0));
  page.stop();
  const plan = await plansForTeam(ids, { teamKeysFor: async (x) => riley.teamKeysFor(x), solveMine: async (keys, subs) => riley.solveMine(keys, { subs: subs ?? "mine" }), wornOf: async (s) => riley.wornOf(s), tracedRun: async (k, p) => riley.tracedRun(k, p) }, { high: false });
  const season = await loadSeason(toaIndex.seasons[toaIndex.seasons.length - 1]!);
  const runner: ToaRunner = {
    commit: riley.engine.commit,
    // the saved team only: the figure is per team, and a whole check is minutes of work here
    teams: async () => riley.teams.filter((t) => riley.teamKeysFor(ids).includes(t.key)),
    solveMine: async (keys) => riley.solveMine(keys),
    wornOf: async (s) => riley.wornOf(s),
    curves: async (k, picks, profiles) => floorCurves(riley.engine, k, picks, profiles, { account: riley.account, blocked: riley.blocked }),
  };
  const tower = await runToaCheck(runner, season, { account: riley.account, savedTeams: [{ name: team.name, characterIds: ids }] });
  return {
    one: wornBestOf(riley.wornOf(riley.solveMine(riley.teamKeysFor(ids))))!.worn.total,
    energy: energy.status === "ok" ? energy.energy.total : null,
    rotation,
    listed,
    build: plan.dpsMine,
    tower: tower.candidates[0]!.dps,
  };
}

describe("one team on your echoes reads one figure on every page", () => {
  let riley: HeadlessRiley;
  beforeAll(async () => {
    riley = await rileyHeadless(exp);
  }, 60_000);

  it("Energy check, Teams, Rotation, Build my team and Tower of Adversity agree", async () => {
    const f = await figures(riley);
    for (const [page, value] of Object.entries(f)) expect(value, page).toBeCloseTo(f.one!, 1);
  }, 120_000);

  it("and they follow the gear: another main stat on one worn echo moves every one of them", async () => {
    const before = await figures(riley);
    const gear = structuredClone(riley.account!.gear!);
    const main = Object.entries(gear).find(([name]) => name === "Aemeath")![1];
    main.stats = main.stats.map(([cost, stat], i) => (i === 1 ? [cost, stat === "EnergyRegen" ? "ATK" : "EnergyRegen"] : [cost, stat]));
    const after = await figures(await rileyHeadless({ ...riley.account!, gear, gearKey: "moved" }));
    for (const [page, value] of Object.entries(after)) {
      expect(value, page).toBeCloseTo(after.one!, 1);
      expect(value, page).toBeLessThan(before[page]! * 0.999);
    }
  }, 120_000);
});
