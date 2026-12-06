// @vitest-environment node
// Wuthering Tools+: the Rankings importer on a traced run of Riley's real engine (the fork, loaded as the CLI does).
// Since his 87afee7 a run is 4 rotations (the opener and loops 1 to 3) that ends on the last one's handoff: nothing is
// cut at 2:00 any more, `rotationLines` and `sectionSeconds` count the same 4 rotations. The loop the importer presses
// is the fight's last rotation (loop 3), never the opener (src/sim/README.md, "The loop"). A press the NEXT press cut
// before all its hits landed (an animation cancel, not the fight's end) is read at the share that landed
// (rotation-port/export_rotations.mjs `cutOf()` reads it the same way).
import { beforeAll, describe, expect, it } from "vitest";
import { loadRileyEngine } from "../engine/rileyNode";
import type { RileyEngine } from "../engine/rileyRun";
import { completeRotations, cutOfHit, loopSecondsOf, prepareTeamImport } from "./importFromRankings";

const VENDOR = new URL("../../../vendor/wuwa_calc/src/", import.meta.url).href;
let E: RileyEngine;
let run: any;
let cancelRun: any;

beforeAll(async () => {
  E = await loadRileyEngine();
  const T = await import(/* @vite-ignore */ VENDOR + "resonators/teams.ts");
  // a team by its three members, never by key (his keys move with every list update)
  const traced = (names: string[]): any => {
    const i = (T.ALL_TEAMS as any[]).findIndex((t) => t.loadouts.map((l: any) => l.resonator.name).join() === names.join());
    expect(i, names.join(" · ")).toBeGreaterThanOrEqual(0);
    const team = T.ALL_TEAMS[i];
    const members = team.loadouts.map((l: any, j: number) => E.solver.member(l, team.mdps[j]));
    // each member's first gear options at S6 R5
    const combos = members.map((m: any) => E.solver.comboOf(m.loadout, { weapon: 0, echo: 0, mainstat: 0, sequence: 6, refine: 4, matrix: false, highSubs: false }));
    return E.teamrun.runTeam(T.teamKey(i), members, combos, true);
  };
  run = traced(["Chisa", "Lupa", "Aemeath"]);
  // on 87afee7 Chisa · Lupa · Aemeath's fight has no press cut by the next one; Verina · Jinhsi · Suoming's has 8
  cancelRun = traced(["Verina", "Jinhsi", "Suoming"]);
}, 120_000);

const engineOf = () => ({ teamrun: E.teamrun, solver: E.solver, stats: E.stats, subs: "standard" });
const pressesOf = (p: Awaited<ReturnType<typeof prepareTeamImport>>) => p.actions.map((a: any) => `${a.slot}|${a.key}|${a.count}|${JSON.stringify(a.buffs ?? [])}`);

describe("importing a traced run of Riley's 4-rotation fight", () => {
  it("the run is the opener and three loops, every one complete, with no tail past the last handoff", () => {
    expect(run.sectionSeconds).toHaveLength(4);
    expect(run.rotationLines).toHaveLength(4);
    expect(completeRotations(run)).toHaveLength(4);
    expect(completeRotations(run).at(-1)).toBe(run.rotationLines[3]);
    // the fight's seconds are its 4 rotations' (first cast to the last handoff), not 120
    expect(run.seconds).toBeCloseTo(run.sectionSeconds.reduce((a: number, b: number) => a + b, 0), 1);
    expect(run.seconds).toBeLessThan(120);
  });

  it("presses the fight's last rotation (loop 3), press for press, never the opener", async () => {
    const prepared = await prepareTeamImport(engineOf(), run);
    // loop 3 alone: what the loop must be
    const last = await prepareTeamImport(engineOf(), { ...run, rotationLines: run.rotationLines.slice(3), sectionSeconds: run.sectionSeconds.slice(3) });
    expect(pressesOf(prepared)).toEqual(pressesOf(last));
    // the opener read as a loop would be another list (it opens neutral, with the first press skipped)
    const opener = await prepareTeamImport(engineOf(), { ...run, rotationLines: run.rotationLines.slice(0, 1), sectionSeconds: run.sectionSeconds.slice(0, 1) });
    expect(pressesOf(opener)).not.toEqual(pressesOf(prepared));
    expect(prepared.duration).toBe(loopSecondsOf(run));
    expect(prepared.duration).toBe(Math.round(run.sectionSeconds[3] * 100) / 100);
  }, 60_000);

  it("reads a press the next press cut before all its hits landed at the share that landed", () => {
    const CAST = Object.fromEntries(Object.entries(E.stats.CAST_NAME as Record<number, string>).map(([k, v]) => [k, v.replace(/ /g, "")]));
    const INPUT = E.stats.INPUT_NAME as Record<number, string>;
    const hits = completeRotations<any[]>(cancelRun).flatMap((lines) => lines.flatMap((l: any) => E.teamrun.hitsOf(l)));
    const cut = hits.filter((h: any) => cutOfHit(h, CAST, INPUT));
    expect(cut.length, "a cut press in Verina · Jinhsi · Suoming's fight").toBeGreaterThan(0);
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
