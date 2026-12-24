// @vitest-environment node
// Wuthering Tools+ AI: the tools on Riley31415's engine (energy_check, team_rotation, build_team_plan, toa_check) on the
// fixture account (Aemeath / Mornye / Lynae, src/sim/ai/__fixtures__/aiAccount.json) through the headless seam the CLI
// uses (src/sim/cli/aiRiley.ts — the browser hands in rileyClient() instead), plus fakes for the refusals.
import { wornAsSolved } from "../../engine/__fixtures__/wornAsSolved";
import { warningLine } from "../../engine/rileyRun";
import { describe, expect, it, vi } from "vitest";
import fixture from "../__fixtures__/aiAccount.json";
import { parseExport, type ExportFile } from "../../cli/exportShape";
import { headlessRiley } from "../../cli/aiRiley";
import { readOnlyStorage, runTool } from "./index";
import { MAX_RESULT_CHARS, type ToolContext } from "./shared";
import { teamTarget, type RileyToolEngine } from "./riley";
import { floorIdOf, hpNotPublished, seasonCheck, TOA_CHECK_KEY } from "./endgame";
import { memberPlanSummary } from "./teamRun";
import { emptyPlan, parseMainStats } from "../../buildTeam/rileyPlan";
import { rileyAccountForTeam } from "../../engine/rileyAccount";
import { teamSignature } from "../../endgame/crests";
import { checkKey } from "../../endgame/toaRun";

// `season.noHp`: the season file as the generator ships it before the HP sheet has its block
const season = vi.hoisted(() => ({ noHp: false }));
vi.mock("../../endgame/toaData", async (original) => {
  const real = await original<typeof import("../../endgame/toaData")>();
  const bare = (s: Awaited<ReturnType<typeof real.loadSeason>>): typeof s => ({
    ...s,
    towers: s.towers.map((t) => ({ ...t, floors: t.floors.map((f) => ({ ...f, hp: null, hpRaw: null, hpType: null, enemies: f.enemies.map((e) => ({ ...e, hp: null })) })) })),
  });
  return { ...real, loadSeason: async (entry: Parameters<typeof real.loadSeason>[0]) => (season.noHp ? bare(await real.loadSeason(entry)) : real.loadSeason(entry)) };
});

const exp: ExportFile = parseExport(fixture, "aiAccount.json");
/** inside ToA season 41 (2026-10-12 → 11-09) */
const ctx: ToolContext = { exp, now: new Date("2026-10-31T06:00:00Z"), riley: headlessRiley };

async function call(name: string, input: unknown, c: ToolContext = ctx): Promise<any> {
  const r = await runTool(name, input, c);
  expect(r.content.length).toBeLessThanOrEqual(MAX_RESULT_CHARS);
  if (!r.ok) throw new Error(`${name} failed: ${r.content}`);
  return JSON.parse(r.content);
}

/** The fixture with the saved team pinned to a second build of its main DPS ("Account plan": the weapon at another
 *  refinement) while the active build stays, and the same build made the active one with nothing pinned: what the pinned
 *  team must read like, wherever it is asked. */
function pinnedAndActive(): { pinned: ExportFile; active: ExportFile } {
  const dps = "Aemeath";
  const weapon: string = exp.characters[dps].weapon;
  const liveRank = Number(exp.characters[dps].weapons?.[weapon]?.refinement ?? 1);
  const planRank = liveRank > 3 ? liveRank - 4 : liveRank + 4;
  const atRank = (data: any) => ({ ...data, weapons: { ...data.weapons, [weapon]: { ...data.weapons?.[weapon], refinement: String(planRank) } } });
  const { builds: _b, activeBuildId: _a, ...fields } = JSON.parse(JSON.stringify(exp.characters[dps]));
  const data = exp.characters[dps];
  const pinned: ExportFile = {
    ...exp,
    characters: { ...exp.characters, [dps]: { ...data, activeBuildId: data.activeBuildId ?? "live", builds: [...(data.builds ?? []), { ...atRank(fields), id: "plan", name: "Account plan" }] } },
    teams: exp.teams.map((t: any, i: number) => (i === 0 ? { ...t, buildIds: ["plan", null, null] } : t)),
  };
  return { pinned, active: { ...exp, characters: { ...exp.characters, [dps]: atRank(data) } } };
}

describe("team arguments", () => {
  it("a saved team by name or index, or three characters by name", () => {
    expect(teamTarget("1", exp)).toMatchObject({ characterIds: ["Aemeath", "Mornye", "Lynae"] });
    expect(teamTarget("aemeath", exp).saved).not.toBeNull();
    const three = teamTarget("lynae, aemeath + Mornye", exp);
    expect(three.characterIds).toEqual(["Lynae", "Aemeath", "Mornye"]);
    expect(three.saved?.id).toBe("ay50jixqddo"); // the same three are a saved team: its builds and name
    expect(teamTarget("Shorekeeper, Lynae, Iuno", exp)).toMatchObject({ name: "Shorekeeper · Lynae · Iuno", saved: null });
    expect(() => teamTarget("Aemeath, Mornye", exp)).toThrow(/three characters/);
    expect(() => teamTarget("Aemeath, Aemeath, Mornye", exp)).toThrow(/same character twice/);
    expect(() => teamTarget("Ganymede", exp)).toThrow(/No team "Ganymede"/);
  });
});

describe("tools on Riley's engine", () => {
  it("energy_check: each member's ER need beside the build's, and every saved team's floors", async () => {
    const r = await call("energy_check", { team: "1" });
    expect(r).toMatchObject({ measured: true, saved: true, path: "/energy", label: "Energy check" });
    // the assistant must not tell David what the game's own screen shows for Mornye: nothing on record says
    expect(r.notes.join(" ")).toContain("Do not say which figure the game's own screen shows");
    expect(r.notes.join(" ")).not.toMatch(/character screen/i);
    expect(r.wuwaCalcTeam).toMatch(/^t\d+$/);
    expect(r.teamDps).toBeGreaterThan(100_000);
    expect(r.members.map((m: any) => m.character).sort()).toEqual(["Aemeath", "Lynae", "Mornye"]);
    for (const m of r.members) {
      expect(m.erHavePct).toBeGreaterThan(100);
      expect(m.erNeedPct === null || m.erNeedPct >= 100).toBe(true);
      expect(m.status).toMatch(/^(short|enough|enough, but within 5 points|no energy gate)/);
      if (m.status === "short") expect(m.erRollsShort).toBeGreaterThanOrEqual(1);
    }
    const shares = r.members.reduce((n: number, m: any) => n + m.teamDpsSharePct, 0);
    expect(shares).toBeGreaterThan(90); // the rest is the Tune Break slot
    const all = await call("energy_check", { team: null });
    expect(all).toMatchObject({ savedTeams: 1, measured: 1 });
    expect(all.erFloors.length).toBeGreaterThan(0);
    expect(all.teams[0].members).toHaveLength(3);
  }, 60_000);

  it("a saved team that pins another build is asked at that build: the DPS /energy shows, not the active builds'", async () => {
    // Build my team and Whole account leave a saved team pinned to builds that are not the active ones. /energy has read
    // the pins since 2026-11-09; the tools still asked at the active builds, so "Explain these needs" answered 367,567
    // DPS beside the page's 353,983 and the pinned build's own Energy Regen (2026-11-16, second check of 8802ecc0).
    const { pinned, active } = pinnedAndActive();
    const ask = (account: ExportFile, name: string, input: unknown) => call(name, input, { ...ctx, exp: account });

    const live = await ask(exp, "energy_check", { team: "1" });
    const onPins = await ask(pinned, "energy_check", { team: "1" });
    const onActive = await ask(active, "energy_check", { team: "1" });
    expect(onPins.teamDps).toBe(onActive.teamDps);
    expect(onPins.teamDps).not.toBe(live.teamDps); // it read the active builds' figure
    expect(onPins.members.find((m: any) => m.character === "Aemeath").build).toBe("Account plan");
    // three characters by name are the same saved team, and every saved team's list reads the pins too
    expect((await ask(pinned, "energy_check", { team: "Lynae, Aemeath, Mornye" })).teamDps).toBe(onActive.teamDps);
    const rotation = await ask(pinned, "team_rotation", { team: "1" });
    expect(rotation.teamDps).toBe((await ask(active, "team_rotation", { team: "1" })).teamDps);
    expect(rotation.teamDps).toBe(onPins.teamDps);
    // the plan Build my team would follow is asked at the same builds as its page (buildTeamAccount.ts)
    const plan = await ask(pinned, "build_team_plan", { team: "1" });
    expect(plan.teamDpsToday).toBe((await ask(active, "build_team_plan", { team: "1" })).teamDpsToday);
    expect(plan.teamDpsToday).toBe(onPins.teamDps);
  }, 240_000);

  it("team_rotation: the cue card as swap lines, opener then the loop, and the page link", async () => {
    const r = await call("team_rotation", { team: "Aemeath, Mornye, Lynae" });
    expect(r.blocks[0].block).toBe("Opener");
    expect(r.blocks.length).toBeGreaterThan(1);
    for (const b of r.blocks) for (const line of b.swaps) expect(line).toMatch(/^(Aemeath|Mornye|Lynae): .+ · \d+\.\d s/);
    expect(r.fightSeconds).toBeGreaterThan(60);
    // the members' shares and the Tune Break slot's add up to the team's DPS (98 % without it on this team)
    const shares = [...r.members, ...(r.notMembers ?? [])].reduce((n: number, m: any) => n + m.dpsSharePct, 0);
    expect(shares).toBeCloseTo(100, 0);
    expect(r.path).toBe("/rotation#chars=Aemeath,Mornye,Lynae"); // the page runs the three on the gear worn, as the card
    // who the loop starts over with, also where the fight closes on the last Outro (Riley's 211d7d0)
    expect(r.then).toMatch(/^(Aemeath|Mornye|Lynae) again: the loop starts over$/);
    // a row of wuwa_calc's list by its key: the tools read it as that composition
    const byKey = await call("team_rotation", { team: r.wuwaCalcTeam });
    expect(byKey.wuwaCalcTeam).toBe(r.wuwaCalcTeam);
    expect(byKey.team).toBe(r.team);
    const solo = await runTool("team_rotation", { team: "Aemeath" }, { ...ctx, riley: null });
    expect(JSON.parse(solo.content).error).toMatch(/not available here/);
  }, 60_000);

  it("build_team_plan: sets, main echo, layout and ER need per member, as a dry run", async () => {
    const before = JSON.stringify(exp);
    const r = await call("build_team_plan", { team: "1" });
    expect(r.path).toBe("/build-team?team=ay50jixqddo");
    expect(r.members).toHaveLength(3);
    for (const m of r.members) {
      expect(m.planFrom).toBe("wuwa_calc's best pick at your account");
      expect(m.sets).toMatch(/\dpc/);
      expect(m.layout).toMatch(/^4/);
      expect(m.mainStats).toHaveLength(5);
      expect(m.fittingEchoes).toBeGreaterThanOrEqual(0);
    }
    expect(r.teamDpsToday).toBeGreaterThan(0);
    // a dry run: the account is exactly as it was
    expect(JSON.stringify(exp)).toBe(before);
  }, 60_000);

  it("build_team_plan: a member with no plan sets or main stats gets no fittingEchoes (the whole inventory is not a fit)", () => {
    const echoes = exp.inventory.echoes ?? [];
    expect(echoes.length).toBeGreaterThan(10);
    const bare = memberPlanSummary(emptyPlan("Lynae"), echoes);
    expect(bare.planFrom).toBe("nothing to go on");
    expect(bare).not.toHaveProperty("fittingEchoes");
    // a plan that names a set and a layout counts what fits it, never the whole inventory
    const planned = memberPlanSummary(
      { ...emptyPlan("Aemeath", true), source: "riley", sets: [{ key: "MoonlitClouds", pieces: 5 }], setsLabel: "Moonlit Clouds 5pc", mainStats: parseMainStats("43311 CD ATK Fusion atk atk") },
      echoes,
    );
    expect(planned.fittingEchoes).toBeGreaterThanOrEqual(0);
    expect(planned.fittingEchoes).toBeLessThan(echoes.length);
  });

  it("toa_check: a saved team that pins another build is timed at that build, under the key the /endgame page keeps its check by", async () => {
    const { pinned, active } = pinnedAndActive();
    const savedDps = async (account: ExportFile): Promise<number> => (await seasonCheck({ ...ctx, exp: account }, null))!.check.candidates.find((c) => c.saved)!.dps;
    const onPins = await savedDps(pinned);
    expect(onPins).toBeCloseTo(await savedDps(active), 3);
    expect(Math.abs(onPins - (await savedDps(exp)))).toBeGreaterThan(1); // it timed the active builds
    // the page keys its check with each pinned team's own account (useToa.ts): the same key here, so its check is reused
    const found = (await seasonCheck({ ...ctx, exp: pinned }, null))!;
    const base = (await headlessRiley(pinned)).account;
    const own = rileyAccountForTeam(pinned.teams[0], pinned.characters, pinned.inventory, pinned.teams, { base });
    const signature = teamSignature(pinned.teams[0].characterIds.filter(Boolean));
    expect(found.check.key).toBe(checkKey((await headlessRiley(pinned)).commit, base, found.season, [signature], 30, new Map([[signature, own]])));
  }, 240_000);

  it("toa_check: a season in the build before its floor HP is published says so, times nobody and gives no plan", async () => {
    // Season 41 as the generator ships a season before the HP sheet has its block (Season 42 on its first day)
    const real = await headlessRiley(exp);
    const noSolve: RileyToolEngine = { ...real, solveMine: async () => Promise.reject(new Error("solved")), curves: async () => Promise.reject(new Error("fought")) };
    const firstDay: ToolContext = { ...ctx, riley: async () => noSolve };
    expect(await hpNotPublished(ctx)).toBeNull(); // with its HP there is a check to run
    season.noHp = true;
    try {
      const r = await call("toa_check", { floor: null }, firstDay);
      expect(r).toMatchObject({ season: 41, hpNotPublished: true, path: "/endgame" });
      expect(r.why).toMatch(/Season 41's floor HP is not published yet/);
      expect(r.floors.map((f: any) => f.floor)).toEqual(["Resonant 4", "Hazard 1", "Hazard 2", "Hazard 3", "Hazard 4", "Echoing 4"]);
      expect(r.floors[1]).toMatchObject({ level: 100, enemies: ["Lampylumen Myriad"], effects: expect.arrayContaining(["+30% Electro & Fusion DMG"]) });
      expect(r).not.toHaveProperty("plan");
      expect(JSON.stringify(r)).not.toMatch(/killTime|crests/);
      // a floor asked by name gets the same answer, not "not a timed floor this season: (nothing)"
      expect(await call("toa_check", { floor: "Hazard 4" }, firstDay)).toMatchObject({ season: 41, hpNotPublished: true });
    } finally {
      season.noHp = false;
    }
  }, 60_000);

  it("toa_check: a floor's best teams with kill time and crests, every floor with a Vigor plan, the page's check reused", async () => {
    const found = await seasonCheck(ctx, null);
    expect(found?.season.season).toBe(41);
    expect(found!.reused).toBe(false);
    const stored = { [TOA_CHECK_KEY]: JSON.stringify({ v: 1, check: found!.check }) };
    // an engine that may not solve: the stored check must answer
    const real = await headlessRiley(exp);
    const noSolve: RileyToolEngine = { ...real, solveMine: async () => Promise.reject(new Error("solved again")), curves: async () => Promise.reject(new Error("fought again")) };
    const cached: ToolContext = { ...ctx, riley: async () => noSolve, storage: readOnlyStorage(stored) };
    const one = await call("toa_check", { floor: "Hazard 4" }, cached);
    expect(one.from).toMatch(/last check/);
    expect(one.floor).toBe("Hazard 4");
    expect(one.crestGoalsSecondsLeft).toHaveLength(3);
    expect(one.best.length).toBeGreaterThan(0);
    for (const b of one.best) {
      expect(b.crests).toBeGreaterThanOrEqual(0);
      expect(b.killTime).toMatch(/^\d+:\d\d$|doesn't clear/);
    }
    // the best saved team is named below the list only when the list doesn't already hold it
    if (one.best.some((b: any) => b.saved)) expect(one.yourBestSavedTeam).toBeUndefined();
    else if (one.yourBestSavedTeam) expect(one.yourBestSavedTeam.saved).toBeTruthy();
    const every = await call("toa_check", { floor: null }, cached);
    for (const f of every.floors) if (f.best.some((b: any) => b.saved)) expect(f.yourBestSavedTeam, f.floor).toBeUndefined();
    expect(every.floors.map((f: any) => f.floor)).toContain("Hazard 1");
    expect(every.plan.stages).toHaveLength(12);
    expect(every.plan.crests).toMatch(/^\d+ of \d+$/);
    await expect(runTool("toa_check", { floor: "Hazard 9" }, cached).then((x) => JSON.parse(x.content).error)).resolves.toMatch(/not a timed floor/);
    expect(floorIdOf("hazard-4", found!.season)).toBe("hazard-4");
    expect(floorIdOf("Echoing Tower 4", found!.season)).toBe("echoing-4");
    expect(floorIdOf("Resonant 2", found!.season)).toBeNull(); // not timed
  }, 120_000);
});

describe("refusals, on a fake engine", () => {
  const fake = (over: Partial<RileyToolEngine> = {}): ToolContext => ({
    ...ctx,
    riley: async () => ({
      commit: "fake",
      account: null,
      teams: async () => [],
      teamKeysFor: async () => [],
      solveMine: async () => [],
      wornOf: wornAsSolved,
      tracedRun: async () => Promise.reject(new Error("no run")),
      curves: async () => [],
      ...over,
    }),
  });

  it("a team wuwa_calc doesn't list is 'not measured' / has no rotation, never a guess", async () => {
    const er = await call("energy_check", { team: "1" }, fake());
    expect(er).toMatchObject({ measured: false, why: "not one of wuwa_calc's current compositions" });
    const rot = await call("team_rotation", { team: "1" }, fake());
    expect(rot.rotation).toBeNull();
    expect(rot.why).toMatch(/not one of wuwa_calc's current compositions/);
  });

  it("an unreleased member is not named", async () => {
    const hidden = fake({
      teamKeysFor: async () => ["t1"],
      solveMine: async (keys) => keys.map((teamKey) => ({ teamKey, names: [], appKeys: [], status: "skipped" as const, reason: "notInApp" as const, notInApp: ["Lily"], fieldable: false, best: null })),
    });
    const rot = await call("team_rotation", { team: "1" }, hidden);
    expect(rot.why).toBe("has a resonator the game has not released yet");
    expect(rot.why).not.toContain("Lily");
  });
});

// batch 26 check-engine: a tool that hands the assistant a team's DPS hands it wuwa_calc's warning on that team too
// (his 20c7af0 `withShort`), worded as the pages word it, so a team that cannot cast on time is not recommended on its DPS
describe("wuwa_calc's warning reaches the assistant", () => {
  const said = "Shorekeeper on 43311 HP ER ER hp hp cannot fill their Energy bar using 5 ER rolls.";
  const floor = { member: "Shorekeeper", minEr: 240, bar: 190.6 };
  const warned = (): ToolContext => ({
    ...ctx,
    riley: async (...a: unknown[]) => {
      const r = await (ctx.riley as (...x: unknown[]) => Promise<RileyToolEngine>)(...a);
      return {
        ...r,
        tracedRun: async (k: string, p: Parameters<RileyToolEngine["tracedRun"]>[1]) => ({ ...(await r.tracedRun(k, p)), warning: said, warningFloor: floor }),
        solveMine: async (keys: string[], o?: Parameters<RileyToolEngine["solveMine"]>[1]) =>
          (await r.solveMine(keys, o)).map((s) => (s.best ? { ...s, best: { ...s.best, warning: said, warningFloor: floor } } : s)),
        wornOf: async (solves: Parameters<RileyToolEngine["wornOf"]>[0]) => (await r.wornOf(solves)).map((s) => (s.worn ? { ...s, worn: { ...s.worn, warning: said, warningFloor: floor } } : s)),
      } as RileyToolEngine;
    },
  });

  it("team_rotation and build_team_plan carry it beside the DPS; a team without one carries no field", async () => {
    const line = warningLine(said, floor);
    expect((await call("team_rotation", { team: "Aemeath, Mornye, Lynae" }, warned())).wuwaCalcWarning).toBe(line);
    expect((await call("build_team_plan", { team: "1" }, warned())).wuwaCalcWarning).toBe(line);
    expect("wuwaCalcWarning" in (await call("team_rotation", { team: "Aemeath, Mornye, Lynae" }))).toBe(false);
  }, 120_000);
});
