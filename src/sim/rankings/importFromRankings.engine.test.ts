// @vitest-environment node
// Wuthering Tools+: the Rankings importer on a traced run of Riley's real engine (the fork, loaded as the CLI does).
// Since his c37c7f4 a run is one 2 minute fight: `rotationLines` ends on the rotation cut at 2:00 and `sectionSeconds`
// counts only the complete ones. The loop the importer presses is the last COMPLETE rotation, never the cut tail, and a
// press the run cut before all its hits landed is read at the share that landed (rotation-port/export_rotations.mjs
// `cutOf()` reads it the same way).
import { beforeAll, describe, expect, it } from "vitest";
import { loadRileyEngine } from "../engine/rileyNode";
import type { RileyEngine } from "../engine/rileyRun";
import { completeRotations, cutOfHit, loopSecondsOf, prepareTeamImport } from "./importFromRankings";

const VENDOR = new URL("../../../vendor/wuwa_calc/src/", import.meta.url).href;
let E: RileyEngine;
let run: any;

beforeAll(async () => {
  E = await loadRileyEngine();
  const T = await import(/* @vite-ignore */ VENDOR + "resonators/teams.ts");
  // the team by its three members, never by key (his keys move with every list update)
  const names = ["Chisa", "Lupa", "Aemeath"];
  const i = (T.ALL_TEAMS as any[]).findIndex((t) => t.loadouts.map((l: any) => l.resonator.name).join() === names.join());
  expect(i, names.join(" · ")).toBeGreaterThanOrEqual(0);
  const team = T.ALL_TEAMS[i];
  const members = team.loadouts.map((l: any, j: number) => E.solver.member(l, team.mdps[j]));
  // each member's first gear options at S6 R5
  const combos = members.map((m: any) => E.solver.comboOf(m.loadout, { weapon: 0, echo: 0, mainstat: 0, sequence: 6, refine: 4, matrix: false, highSubs: false }));
  run = E.teamrun.runTeam(T.teamKey(i), members, combos, true);
}, 120_000);

const engineOf = () => ({ teamrun: E.teamrun, solver: E.solver, stats: E.stats, subs: "standard" });
const pressesOf = (p: Awaited<ReturnType<typeof prepareTeamImport>>) => p.actions.map((a: any) => `${a.slot}|${a.key}|${a.count}|${JSON.stringify(a.buffs ?? [])}`);

describe("importing a traced run of Riley's 2 minute fight", () => {
  it("the run ends on a rotation cut at 2:00, which is not a loop", () => {
    expect(run.sectionSeconds.length).toBeGreaterThan(1);
    expect(run.rotationLines.length).toBe(run.sectionSeconds.length + 1);
    expect(completeRotations(run)).toHaveLength(run.sectionSeconds.length);
    expect(completeRotations(run).at(-1)).toBe(run.rotationLines[run.sectionSeconds.length - 1]);
  });

  it("presses the last complete rotation, press for press, never the cut tail", async () => {
    const prepared = await prepareTeamImport(engineOf(), run);
    // the same run with the tail taken off: what the loop must be
    const complete = await prepareTeamImport(engineOf(), { ...run, rotationLines: run.rotationLines.slice(0, run.sectionSeconds.length) });
    expect(pressesOf(prepared)).toEqual(pressesOf(complete));
    // and the tail read as a loop would be another, shorter list (what Sync my teams wrote until this fix)
    const tail = await prepareTeamImport(engineOf(), { ...run, sectionSeconds: [] });
    expect(pressesOf(tail).length).toBeLessThan(pressesOf(prepared).length);
    expect(prepared.duration).toBe(loopSecondsOf(run));
  }, 60_000);

  it("reads a press the run cut before all its hits landed at the share that landed", () => {
    const CAST = Object.fromEntries(Object.entries(E.stats.CAST_NAME as Record<number, string>).map(([k, v]) => [k, v.replace(/ /g, "")]));
    const INPUT = E.stats.INPUT_NAME as Record<number, string>;
    const hits = completeRotations<any[]>(run).flatMap((lines) => lines.flatMap((l: any) => E.teamrun.hitsOf(l)));
    const cut = hits.filter((h: any) => cutOfHit(h, CAST, INPUT));
    expect(cut.length, "a cut press in Chisa · Lupa · Aemeath's fight").toBeGreaterThan(0);
    for (const h of cut) {
      const { landed } = cutOfHit(h, CAST, INPUT)!;
      const committed = h.action.bullets.filter((b: any) => b.commitFrame <= h.cutAt).reduce((n: number, b: any) => n + b.mv, 0);
      expect(landed).toBe(committed);
      expect(landed).toBeLessThan(h.action.mv);
      // what the run dealt is what landed: his motion value for the press is the committed bullets' (buffs aside)
      if (landed === 0) expect(h.mv).toBe(0);
    }
    // never on a triggered row, an Outro, or a press that handed over on a swap
    const h0 = cut[0];
    expect(cutOfHit({ ...h0, triggered: true }, CAST, INPUT)).toBeNull();
    const swapIn = Number(Object.entries(INPUT).find(([, v]) => v === "Swap In")![0]);
    expect(cutOfHit({ ...h0, nextInput: swapIn }, CAST, INPUT)).toBeNull();
    expect(cutOfHit({ ...h0, cutAt: h0.action.cutFrame }, CAST, INPUT)).toBeNull();
  });
});
