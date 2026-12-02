// @vitest-environment node
// Wuthering Tools+: a run Riley's engine stops (since his f63d70a a press cast where its own condition reads false
// throws: "<member>: <press> is cast where it isn't valid — it needs …") reaches the Rankings importer and Sync my
// teams as the seam's words, naming the team: one saved team fails, the others still sync.
import { describe, expect, it } from "vitest";
import { ENGINE_REFUSED } from "../engine/rileyRun";
import { importTeamFromRankings } from "./importFromRankings";
import { runBestRow } from "./syncTeamsHeadless";
import { runSync, type SolvedBest, type SyncDeps, type TeamLike } from "./syncTeams";

const HIS = "Shorekeeper: Skill - Chaos Theory is cast where it isn't valid — it needs Sequence 2";
const MEMBERS = [{ name: "Shorekeeper" }, { name: "Lynae" }, { name: "Iuno" }];
const WORDS = `${ENGINE_REFUSED} (Shorekeeper · Lynae · Iuno): ${HIS}`;
const stopping = { runTeam: () => { throw new Error(HIS); } };

describe("the Rankings importer on a run his engine stops", () => {
  it("rejects with the seam's words and the team's names, not his bare text", async () => {
    const mods: any = {
      teamrun: stopping,
      model: { results: new Map(), rowFromKey: () => ({ teamKey: "t1", members: MEMBERS, combo: [] }) },
    };
    await expect(importTeamFromRankings(mods, "t1-a-b-c")).rejects.toThrow(WORDS);
    // a row the page ran untraced is re-run traced: the same words
    mods.model.results.set("t1-a-b-c", { teamKey: "t1", members: MEMBERS, combo: [] });
    await expect(importTeamFromRankings(mods, "t1-a-b-c")).rejects.toThrow(WORDS);
  });
});

describe("Sync my teams (headless) on a composition his engine stops", () => {
  it("runBestRow keeps the words as the row's ref at 0 DPS; a variant that runs wins", () => {
    const refused = runBestRow(stopping, "t1", MEMBERS, []);
    expect(refused.total).toBe(0);
    expect((refused.ref as Error).message).toBe(WORDS);
    const runs = runBestRow({ runTeam: () => ({ total: 5000 }) }, "t2", MEMBERS, []);
    expect(runs).toEqual({ total: 5000, ref: { total: 5000 } });
  });

  it("that saved team is filed as failed with the words, the other saved team still syncs", async () => {
    const team = (id: string, name: string, characterIds: string[]): TeamLike => ({ id, name, characterIds, actions: [{ slot: 0, key: "Basic", count: 1 }] }) as TeamLike;
    const stopped = team("a", "Shorekeeper + Lynae + Iuno · S6R5 (wuwa_calc t1)", ["Shorekeeper", "Lynae", "Iuno"]);
    const fine = team("b", "Aemeath + Mornye + Lynae · S6R5 (wuwa_calc t3)", ["Aemeath", "Mornye", "Lynae"]);
    const rileyTeams = { t1: MEMBERS, t3: [{ name: "Aemeath" }, { name: "Mornye" }, { name: "Lynae" }] };
    const solveBest = async (keys: string[]) =>
      new Map<string, SolvedBest | null>(keys.map((k) => [k, k === "t1" ? runBestRow(stopping, k, MEMBERS, []) : { total: 9000, ref: "row" }]));
    // syncTeamsHeadless's importInto
    const importInto: SyncDeps["importInto"] = async (_t, best) => {
      if (best.ref instanceof Error) throw best.ref;
      return { teamName: fine.name, actionList: [{ slot: 0, key: "Basic", count: 2 }], enemyConfig: {}, enemySeen: {}, duration: 25, memberDetails: [] } as any;
    };
    const report = await runSync({ teams: [stopped, fine], rileyTeams, solveBest, importInto });
    const byId = Object.fromEntries(report.teams.map((t) => [t.id, t]));
    expect(byId.a).toMatchObject({ status: "failed", reason: WORDS, total: 0 });
    expect(byId.b.status).toBe("updated");
  });
});
