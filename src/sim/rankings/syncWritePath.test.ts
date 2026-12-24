// Wuthering Tools+: the write half of "Sync my teams" — what decides the actions, enemy settings, name and rotation time
// that land in a saved team. `runSync` with the engine stubbed (solveBest / importInto), and `prepareTeamImport` on a
// traced run rebuilt from the fixture's recorded loops (the castMapper replay test checks the same loops cast by cast).
// Then both write paths end to end on small synthetic accounts (2026-11-02): the page's (`importTeamFromRankings` into
// the team store, the report, Undo back to the exact teams) and the CLI's (`writePreparedTeam` + `writeSyncedExport`:
// only the synced team and its members' loops change in the new export).
import { resolveTeamEnemyConfig } from "../../calculator/buildCharacterContext";
import { afterAll, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPinia, setActivePinia } from "pinia";
import loops from "./__fixtures__/wuwaCalcLoops.json";
import { ENEMY, importTeamFromRankings, prepareTeamImport, reslotActions, savedCopyOf, withLoop, type EngineMods, type ImportResult } from "./importFromRankings";
import { runSync, type SolvedBest, type SyncDeps, type TeamLike } from "./syncTeams";
import { applySyncUndo, makeSyncUndo } from "./syncUndo";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { useCharacterStore } from "../../stores/character";
import { writePreparedTeam } from "./syncTeamsHeadless";
import { readExport, writeSyncedExport } from "../cli/exportFile";
import { enemyConfigOf, type Cast } from "./castMapper";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { teamStateOf } from "../syncNotice/teamState";

vi.setConfig({ testTimeout: 30_000 });

/* ------------------------------------------------------------------------------------------------ runSync */

const team = (id: string, name: string, characterIds: Array<string | null>, extra: Partial<TeamLike> = {}): TeamLike => ({
  id,
  name,
  characterIds,
  actions: [],
  enemyConfig: { ...ENEMY },
  duration: null,
  ...extra,
});

const result = (partial: Partial<ImportResult>): ImportResult => ({
  teamId: "x",
  teamName: "x",
  actions: 0,
  actionList: [],
  replaced: true,
  members: [],
  memberDetails: [],
  enemyConfig: { ...ENEMY },
  enemySeen: {},
  characterRotationsSaved: [],
  characterRotationsSkipped: [],
  notPorted: [],
  statuses: [],
  duration: null,
  ...partial,
});

const rileyTeams = {
  t1: [{ name: "Aemeath" }, { name: "Mornye" }, { name: "Lynae" }],
  t2: [{ name: "Lynae" }, { name: "Aemeath" }, { name: "Mornye" }], // another loadout variant of the same three
  t3: [{ name: "Chisa" }, { name: "Denia" }, { name: "Aemeath" }],
  t4: [{ name: "Cartethyia" }, { name: "Ciaccona" }, { name: "Chisa" }],
  t5: [{ name: "Shorekeeper" }, { name: "Iuno" }, { name: "Augusta" }],
};

describe("runSync", () => {
  it("re-imports each wuwa_calc team from its best variant and reports exactly what moved", async () => {
    const updated = team("a", "wuwa_calc Aemeath S6R5 · Mornye + Lynae", ["Aemeath", "Mornye", "Lynae"], {
      actions: [
        { slot: 0, key: "Finale", count: 2 },
        { slot: 1, key: "Particle", count: 1 },
      ],
      duration: 25,
    });
    const sameThree = team("g", "Lynae + Aemeath + Mornye · S6R5 (wuwa_calc t2)", ["Lynae", "Aemeath", "Mornye"], {
      actions: [{ slot: 1, key: "Finale", count: 3 }],
      duration: "24.5",
    });
    const mine = team("b", "My Aemeath team", ["Aemeath", "Mornye", "Lynae"]);
    const unknown = team("d", "wuwa_calc Zani S6R1 · Phoebe + Shorekeeper", ["Zani", "Phoebe", "Shorekeeper"]);
    const noBuild = team("e", "wuwa_calc Cartethyia S0R1 · Ciaccona + Chisa", ["Cartethyia", "Ciaccona", "Chisa"]);
    const broken = team("f", "Shorekeeper + Iuno + Augusta · S6R5 (wuwa_calc t413)", ["Shorekeeper", "Iuno", "Augusta"]);

    const solveBest = vi.fn(async (keys: string[]) => {
      const out = new Map<string, SolvedBest | null>([
        ["t1", { total: 100, ref: "row-t1" }],
        ["t2", { total: 120, ref: "row-t2" }],
        ["t3", { total: 90, ref: "row-t3" }],
        ["t4", null],
        ["t5", { total: 80, ref: "row-t5" }],
      ]);
      return new Map(keys.map((k) => [k, out.get(k) ?? null]));
    });
    const importInto = vi.fn<SyncDeps["importInto"]>(async (t) => {
      if (t.id === "f") throw new Error("Iuno is not set up");
      if (t.id === "g") {
        // nothing moved: same actions (merged differently), same enemy, same rotation time
        return result({ teamName: "Lynae + Aemeath + Mornye · S6R5 (wuwa_calc t2)", actionList: [{ slot: 1, key: "Finale", count: 3 }], duration: 24.5 });
      }
      return result({
        teamName: "wuwa_calc Aemeath S6R1 · Mornye + Lynae",
        actionList: [
          { slot: 0, key: "Finale", count: 3 },
          { slot: 2, key: "Spectral", count: 1 },
        ],
        enemyConfig: { ...ENEMY, havocBaneStacks: 6 },
        enemySeen: { havocBaneStacks: 6 },
        duration: 24.75,
        memberDetails: [
          { name: "Mornye", key: "Mornye", slot: 1, sequence: 0, refinement: 1, weapon: "W", loopChangesAt: [], nextLoopChange: null },
          { name: "Aemeath", key: "Aemeath", slot: 0, sequence: 1, refinement: 1, weapon: "W", loopChangesAt: [2], nextLoopChange: 2 },
          { name: "Lynae", key: "Lynae", slot: 2, sequence: 6, refinement: 1, weapon: "W", loopChangesAt: [], nextLoopChange: null },
        ],
      });
    });

    const report = await runSync({ teams: [updated, mine, sameThree, unknown, noBuild, broken], rileyTeams, solveBest, importInto } as SyncDeps);

    // one solve for every composition, each key once
    expect(solveBest).toHaveBeenCalledTimes(1);
    expect(solveBest.mock.calls[0][0].slice().sort()).toEqual(["t1", "t2", "t4", "t5"]);
    // the best variant (t2, 120 > 100) is what gets imported, its ref passed through untouched
    expect(importInto.mock.calls[0][0]).toBe(updated);
    expect(importInto.mock.calls[0][1]).toMatchObject({ key: "t2", total: 120, ref: "row-t2" });
    expect(importInto).toHaveBeenCalledTimes(3); // a, g, f — never a skipped or unsolvable team

    const byId = Object.fromEntries(report.teams.map((t) => [t.id, t]));
    expect(byId.a).toMatchObject({
      status: "updated",
      rileyKey: "t2",
      total: 120,
      newName: "wuwa_calc Aemeath S6R1 · Mornye + Lynae",
      enemy: { havocBaneStacks: 6 },
      durationDelta: { from: 25, to: 24.75 },
    });
    expect(byId.a.deltas).toEqual([
      { slot: 0, characterId: "Aemeath", key: "Finale", mainEcho: null, stacks: null, from: 2, to: 3 },
      { slot: 1, characterId: "Mornye", key: "Particle", mainEcho: null, stacks: null, from: 1, to: 0 },
      { slot: 2, characterId: "Lynae", key: "Spectral", mainEcho: null, stacks: null, from: 0, to: 1 },
    ]);
    expect(byId.a.enemyDeltas).toEqual([{ key: "havocBaneStacks", label: "Havoc Bane", from: 0, to: 6 }]);
    expect(byId.a.members).toEqual([
      { name: "Aemeath", sequence: 1, nextLoopChange: 2 },
      { name: "Mornye", sequence: 0, nextLoopChange: null },
      { name: "Lynae", sequence: 6, nextLoopChange: null },
    ]);

    expect(byId.g).toMatchObject({ status: "unchanged", rileyKey: "t2", deltas: [], enemyDeltas: [], durationDelta: null, newName: null });
    expect(byId.b).toMatchObject({ status: "skipped", reason: "your own team — only wuwa_calc imports and presets are synced" });
    expect(byId.d).toMatchObject({ status: "skipped", reason: "wuwa_calc has no team with these three" });
    expect(byId.e).toMatchObject({ status: "failed", reason: "no build at your state (a member's rotation needs a higher sequence)", rileyKey: null });
    expect(byId.f).toMatchObject({ status: "failed", reason: "Iuno is not set up", rileyKey: "t5", total: 80 });
    expect(report).toMatchObject({ cost: "mine", updated: 1, unchanged: 1, skipped: 2, failed: 2 });
    expect(report.teams).toHaveLength(6);
  });

  it("solves nothing when no saved team came from wuwa_calc", async () => {
    const solveBest = vi.fn();
    const importInto = vi.fn();
    const report = await runSync({ teams: [team("b", "Mine", ["Aemeath", "Mornye", "Lynae"])], rileyTeams, solveBest, importInto });
    expect(solveBest).not.toHaveBeenCalled();
    expect(importInto).not.toHaveBeenCalled();
    expect(report).toMatchObject({ updated: 0, unchanged: 0, skipped: 1, failed: 0 });
  });
});

/* ------------------------------------------------------------------------------------- prepareTeamImport */

type Loop = (typeof loops)[number];
const loopOf = (resonator: string, nth = 0): Loop => loops.filter((l) => l.resonator === resonator)[nth];

/** The engine's enum tables, rebuilt from the names the fixture recorded. */
const names = [...new Set(loops.flatMap((l) => l.casts.flatMap((c: any) => [c.cast, c.node])).filter(Boolean))] as string[];
const NAME_ID = Object.fromEntries(names.map((n, i) => [n, i]));
const ID_NAME = Object.fromEntries(names.map((n, i) => [i, n]));
const MV_UNIT = 100;
const HELD_NAME: Record<string, string> = { havocBane: "Havoc Bane", strain: "Tune Strain - Interfered", aeroErosion: "Aero Erosion", electroFlare: "Electro Flare", glacioChafe: "Glacio Chafe", spectroFrazzle: "Spectro Frazzle", fusionBurst: "Fusion Burst", electroRage: "Electro Rage" };

/** A recorded loop as the traced hits Riley's engine returns: one hit per tick (a recorded count unfolds), the cast and
 *  node as enum numbers, motion values in hundredths of a percent, the enemy debuffs as his held roster names. */
function hitsFor(member: string, loop: Loop, slot = member): any[] {
  return loop.casts.flatMap((c: any) =>
    Array.from({ length: c.count || 1 }, () => ({
      member,
      slot,
      action: { name: c.name, mv: Math.round((c.mv ?? 0) * MV_UNIT), cast: c.cast ? NAME_ID[c.cast] : undefined, node: c.node ? NAME_ID[c.node] : undefined, cancelOf: null },
      mv: Math.round((c.mv ?? 0) * MV_UNIT),
      queued: Boolean(c.queued),
      triggered: false,
      source: c.by ? { name: c.by } : null,
      heldEnemy: Object.entries(c.held ?? {}).map(([k, v]) => ({ name: `${HELD_NAME[k]} x${v}`, source: "", left: 0 })),
    })),
  );
}

const mods: EngineMods = {
  teamrun: { hitsOf: (line: any) => [line] },
  solver: { echoLabel: () => "5pc" },
  stats: { CAST_NAME: ID_NAME, NODE_NAME: ID_NAME, MV_UNIT },
};

/** loops at the given sequence change at the given levels (Riley's `rotationAt`) */
const loadout = (changesAt: number[]) => {
  const at = (n: number) => ({ intro: { body: [{ name: `loop${changesAt.filter((c) => n >= c).length}` }] } });
  const cache = new Map<number, unknown>();
  return { rotationAt: (n: number) => (cache.has(n) ? cache.get(n) : cache.set(n, at(n)).get(n)) };
};

/** Cartethyia (main DPS) + Chisa + Shorekeeper: a warm-up section, then the loop, each member's block in turn */
function traced(final: { carte: Loop; chisa: Loop; sk: Loop }, extraHits: any[] = []) {
  const warmup = [...hitsFor("Cartethyia", loopOf("Cartethyia", 1)), ...hitsFor("Chisa", loopOf("Chisa", 1)), ...hitsFor("Shorekeeper", loopOf("Shorekeeper", 1))];
  const loop = [...hitsFor("Cartethyia", final.carte), ...hitsFor("Chisa", final.chisa), ...extraHits, ...hitsFor("Shorekeeper", final.sk)];
  return {
    // Riley's member order is not the slot order: the main DPS goes to slot 0
    members: [
      { name: "Chisa", mainDps: false, loadout: loadout([2]) },
      { name: "Cartethyia", mainDps: true, loadout: loadout([]) },
      { name: "Shorekeeper", mainDps: false, loadout: loadout([]) },
    ],
    combo: [
      { sequence: 0, weapon: { refinement: 1, name: "Kumokiri" }, echo: {}, mainstat: { name: "CD CD" } },
      { sequence: 6, weapon: { refinement: 1, name: "Defier's Thorn" }, echo: {}, mainstat: { name: "CR HP" } },
      { sequence: 0, weapon: { refinement: 1, name: "Stellar Symphony" }, echo: {}, mainstat: { name: "HB ER" } },
    ],
    rotationLines: [warmup, loop],
    sectionSeconds: [26.4, 25.083333],
    total: 1_234_567,
  };
}

const tuple = (a: any) => [a.key, a.type, a.count, a.mainEcho ?? null, a.negativeStatusStacks ?? null];
/** per (slot, key, type, main echo, stacks) how many casts — the merge order aside, what a team rotation presses */
const tally = (actions: any[]) => {
  const out: Record<string, number> = {};
  for (const a of actions) {
    const k = JSON.stringify([a.slot ?? 0, a.key, a.type, a.mainEcho ?? null, a.negativeStatusStacks ?? null]);
    out[k] = (out[k] ?? 0) + a.count;
  }
  return out;
};

describe("prepareTeamImport on a traced run", () => {
  const final = { carte: loopOf("Cartethyia"), chisa: loopOf("Chisa"), sk: loopOf("Shorekeeper") };

  it("maps the last section into slot-ordered team actions that match the per-member mapping", async () => {
    const prepared = await prepareTeamImport(mods, traced(final));
    expect(prepared.keys).toEqual(["Cartethyia", "Chisa", "Shorekeeper"]);
    expect(prepared.actions.map((a) => a.order)).toEqual(prepared.actions.map((_, i) => i + 1));
    // the slots interleave as the engine ran them: Cartethyia's block, then Chisa's, then Shorekeeper's
    const firstOf = (slot: number) => prepared.actions.findIndex((a) => a.slot === slot);
    expect(firstOf(0)).toBe(0);
    expect(firstOf(0) < firstOf(1) && firstOf(1) < firstOf(2)).toBe(true);
    // no two neighbouring rows are the same action: those merge into one with the counts summed
    for (let i = 1; i < prepared.actions.length; i++) {
      const [a, b] = [prepared.actions[i - 1], prepared.actions[i]];
      expect(a.slot === b.slot && a.key === b.key && (a.negativeStatusStacks ?? null) === (b.negativeStatusStacks ?? null) && (a.mainEcho ?? null) === (b.mainEcho ?? null)).toBe(false);
    }
    // every member's rows add up to what the cast mapper makes of that loop (fixture `expected`, Python-verified)
    const expected = [final.carte, final.chisa, final.sk].flatMap((loop, slot) => loop.expected.map((e: any[]) => ({ slot, key: e[0], type: e[1], count: e[2], mainEcho: e[3], negativeStatusStacks: e[4] })));
    expect(tally(prepared.actions)).toEqual(tally(expected));
    // and each member's own loop, saved as a character rotation, is that mapping row for row
    expect(prepared.rotations.map((r) => r.key)).toEqual(["Chisa", "Cartethyia", "Shorekeeper"]);
    expect(prepared.rotations[1].actions.map(tuple)).toEqual(final.carte.expected.map((e: any[]) => e.slice(0, 5)));
    expect(prepared.rotations[0].actions.map(tuple)).toEqual(final.chisa.expected.map((e: any[]) => e.slice(0, 5)));
    expect(prepared.rotations[2].actions.map(tuple)).toEqual(final.sk.expected.map((e: any[]) => e.slice(0, 5)));
    expect(prepared.notPorted).toEqual([]);
    // the loop's status ticks, each name once in the order they ran (only Cartethyia lays one here: Aero Erosion,
    // mostly at 9 stacks) — read off the fixture, which is regenerated whenever Riley's engine moves
    const ticks = [final.carte, final.chisa, final.sk].flatMap((loop) => (loop.casts as any[]).filter((c) => c.type === "Status").map((c) => c.name));
    expect(prepared.statuses).toEqual([...new Set(ticks)]);
    expect(prepared.statuses).toContain("Aero Erosion - 9 Stacks");
  });

  it("reads the enemy settings, the Outro handoffs and the rotation time off the loop", async () => {
    const prepared = await prepareTeamImport(mods, traced(final));
    const casts = (loop: Loop) => loop.casts as unknown as Cast[];
    expect(prepared.enemyConfig).toEqual({ ...ENEMY, ...enemyConfigOf([...casts(final.carte), ...casts(final.chisa), ...casts(final.sk)]) });
    // Cartethyia's Aero Erosion ticks at 9 stacks; Havoc Bane 6 is held on most of the loop's damage casts
    expect(prepared.enemySeen).toEqual({ aeroErosionStacks: 9, havocBaneStacks: 6 });
    expect(prepared.enemyConfig).toMatchObject({ enemyLevel: 100, enemyResist: 0.2 });
    // each Outro hands off to the next member who acts on their own (queued/triggered hits don't count), cyclically
    expect(prepared.handoffs).toEqual({ Cartethyia: ["Chisa"], Chisa: ["Shorekeeper"], Shorekeeper: ["Cartethyia"] });
    expect(prepared.duration).toBe(25.08);
    expect(prepared.rotations.every((r) => r.duration === 25.08)).toBe(true);
  });

  it("names the team by investment and records each member's next loop change", async () => {
    const prepared = await prepareTeamImport(mods, traced(final));
    expect(prepared.teamName).toBe("Cartethyia · Chisa + Shorekeeper · S6R1 DPS · S0R1 team (wuwa_calc)"); // wuwaCalcTeamName, 2026-11-02
    expect(prepared.total).toBe(1_234_567);
    // Riley's team total is DPS since his 7bcbb24 (it was "adjusted DPR", DPS × 26)
    expect(prepared.description).toContain("1,234,567 team DPS on ChemX32 substats"); // the spread, named (no subs: his default)
    expect((await prepareTeamImport({ ...mods, subs: "mine" }, traced(final))).description).toContain("team DPS on your substats, best set");
    const chisa = prepared.members.find((m) => m.key === "Chisa")!;
    expect(chisa).toMatchObject({ slot: 1, sequence: 0, refinement: 1, weapon: "Kumokiri", loopChangesAt: [2], nextLoopChange: 2 });
    expect(prepared.members.find((m) => m.key === "Cartethyia")).toMatchObject({ slot: 0, sequence: 6, loopChangesAt: [], nextLoopChange: null });
  });

  it("leaves out hits calculated on another member's slot", async () => {
    const plain = await prepareTeamImport(mods, traced(final));
    // a Shorekeeper hit evaluated as Chisa's (slot ≠ member): not one of Shorekeeper's presses
    const stray = hitsFor("Shorekeeper", { ...final.sk, casts: final.sk.casts.slice(0, 1) } as Loop, "Chisa");
    const withStray = await prepareTeamImport(mods, traced(final, stray));
    expect(withStray.actions).toEqual(plain.actions);
    expect(withStray.handoffs).toEqual(plain.handoffs);
  });

  it("refuses a team with a character the app has not released", async () => {
    // a name no registry will ever list, so this keeps testing the guard after Ryan releases whoever is hidden today
    const run = traced(final);
    run.members[2] = { name: "Hidden Resonator", mainDps: false, loadout: loadout([]) };
    await expect(prepareTeamImport(mods, run)).rejects.toThrow("This team has a resonator the game has not released yet, so it can't be imported.");
    // and it names nobody
    await expect(prepareTeamImport(mods, run)).rejects.not.toThrow(/Hidden Resonator/);
  });

  it("re-points the actions at the slots an existing team holds the three in, and refuses other characters", async () => {
    const prepared = await prepareTeamImport(mods, traced(final));
    const reslotted = reslotActions(prepared, ["Shorekeeper", "Cartethyia", "Chisa"])!;
    expect(reslotted).toHaveLength(prepared.actions.length);
    const map = [1, 2, 0]; // prepared slot → existing slot
    reslotted.forEach((a, i) => expect(a).toEqual({ ...prepared.actions[i], slot: map[prepared.actions[i].slot] }));
    expect(reslotActions(prepared, ["Shorekeeper", "Cartethyia", "Ciaccona"])).toBeNull();
  });

  it("knows a saved team that presses the same rotation, in any slot order and under any name, and no other", async () => {
    const prepared = await prepareTeamImport(mods, traced(final));
    const order = ["Shorekeeper", "Cartethyia", "Chisa"];
    // the player's own marks on it (a name, ids, a buff) do not make it another team
    const saved = { id: "a", name: "My team", characterIds: order, actions: reslotActions(prepared, order)!.map((a, i) => ({ ...a, id: `x${i}`, buffs: ["b"] })) };
    const older = { id: "b", characterIds: prepared.keys, actions: (await prepareTeamImport(mods, traced({ carte: loopOf("Cartethyia", 1), chisa: loopOf("Chisa", 1), sk: loopOf("Shorekeeper", 1) }))).actions };
    const others = { id: "c", characterIds: ["Shorekeeper", "Cartethyia", "Ciaccona"], actions: saved.actions };
    expect(savedCopyOf(prepared, [others, older, saved])?.id).toBe("a");
    expect(savedCopyOf(prepared, [others, older, { characterIds: null }])).toBeNull();
    // a press taken out or counted otherwise is another rotation
    expect(savedCopyOf(prepared, [{ ...saved, actions: saved.actions.slice(1) }])).toBeNull();
    expect(savedCopyOf(prepared, [{ ...saved, actions: saved.actions.map((a, i) => (i ? a : { ...a, count: a.count + 1 })) }])).toBeNull();
  });

  it("puts a member's loop over the one of the same name, its id and place kept, and leaves the others", async () => {
    const [r] = (await prepareTeamImport(mods, traced(final))).rotations;
    const mine = { id: "m", name: "Mine", order: 0, actions: [] };
    const once = withLoop([mine], r);
    expect(once.map((x) => x.name)).toEqual(["Mine", r.rotationName]);
    const cut = once.map((x, i) => (i ? { ...x, actions: [] } : x));
    const twice = withLoop([...cut, { ...mine, id: "n", name: "Other", order: 2 }], r);
    expect(twice.map((x) => x.id)).toEqual(["m", once[1].id, "n"]);
    expect(twice.map((x) => x.order)).toEqual([0, 1, 2]);
    expect(twice[1].actions).toHaveLength(r.actions.length);
    expect(twice[0]).toBe(mine);
  });
});

/* --------------------------------------------- the browser path end to end: the team store, the report, Undo */

describe("Sync my teams in the browser: the saved teams, the report and Undo", () => {
  const final = { carte: loopOf("Cartethyia"), chisa: loopOf("Chisa"), sk: loopOf("Shorekeeper") };
  const older = { carte: loopOf("Cartethyia", 1), chisa: loopOf("Chisa", 1), sk: loopOf("Shorekeeper", 1) };
  /** the rankings page's model as importTeamFromRankings reads it: the rows it has run, by row key */
  const runs = new Map<string, any>();
  const page = { ...mods, model: { results: runs, rowFromKey: () => null } };
  const rileyTeamsHere = {
    t1: [{ name: "Cartethyia" }, { name: "Chisa" }, { name: "Shorekeeper" }],
    t9: [{ name: "Cartethyia" }, { name: "Chisa" }, { name: "Hidden Resonator" }],
  };
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  /** a team as plain JSON without its actions' ids (a re-import gives every action a fresh one) */
  // the first sync of a team read at another tier gives it its account stamp (batch 36), which moves nothing
  const content = ({ accountStamp: _stamp, ...t }: any) => ({ ...t, actions: (t.actions ?? []).map(({ id: _id, ...a }: any) => a) });

  /** David's kinds of saved team, built the way the app builds them, then synced the way the account bar syncs */
  async function setUp() {
    setActivePinia(createPinia());
    const store = useTeamRotationsStore();
    runs.clear();
    runs.set("final", traced(final));
    // an older run of the same three: other loops, another rotation time
    runs.set("older", { ...traced(older), sectionSeconds: [26.4, 26.0] });
    const hidden = traced(final);
    hidden.members[2] = { name: "Hidden Resonator", mainDps: false, loadout: loadout([]) };
    runs.set("hidden", hidden);

    // (a) imported long ago from an older loop, kept in its own slot order, with the name the import gave it then
    const old = await prepareTeamImport(mods, runs.get("older"));
    const changed = store.importTeam({
      name: "wuwa_calc Cartethyia S5R1 DPS · S0R1 team · Chisa + Shorekeeper",
      characterIds: ["Shorekeeper", "Cartethyia", "Chisa"],
      actions: reslotActions(old, ["Shorekeeper", "Cartethyia", "Chisa"]),
      duration: old.duration,
      enemyConfig: { ...old.enemyConfig },
      description: old.description,
      handoffs: old.handoffs,
    });
    // (b) imported from the very row the sync finds again: nothing moves
    const same = await importTeamFromRankings(page as any, "final");
    // (c) the player's own team of the same three: never touched
    const mine = store.importTeam({ name: "My Cartethyia team", characterIds: ["Cartethyia", "Chisa", "Shorekeeper"], actions: [{ slot: 0, key: "BasicAttack1", type: "basic", count: 3 }] });
    // (d) a wuwa_calc team with a character the app has not released
    const lacks = store.importTeam({ name: "wuwa_calc Cartethyia S6R1 DPS · S0R1 team · Chisa + Hidden Resonator", characterIds: ["Cartethyia", "Chisa", "Hidden Resonator"], actions: [{ slot: 0, key: "BasicAttack1", type: "basic", count: 1 }] });
    // (e) the same row's import, its enemy set to Lv 90 / 10 % RES by hand: the loop is the same, the enemy is not
    const levelled = await importTeamFromRankings(page as any, "final");
    store.setTeamEnemyConfig(levelled.teamId, { enemyLevel: 90, enemyResist: 0.1, enemyResistByElement: { Aero: 0.4, Havoc: 0.1 } });
    const ids = { changed: changed.id, same: same.teamId, mine: mine.id, lacks: lacks.id, levelled: levelled.teamId };

    // the account bar's sync(): a snapshot, runSync over it, the teams as the sync left them
    const snapshot: TeamLike[] = clone(store.teams);
    const solveBest = async (keys: string[]) =>
      new Map<string, SolvedBest | null>(keys.map((k) => [k, k === "t1" ? { total: 1_234_567, ref: "final" } : k === "t9" ? { total: 1, ref: "hidden" } : null]));
    const report = await runSync({
      teams: snapshot,
      rileyTeams: rileyTeamsHere,
      solveBest,
      importInto: (team, best) => importTeamFromRankings(page as any, best.ref as string, { replaceTeamId: team.id }),
    });
    const after: TeamLike[] = clone(store.teams);
    const byId = (list: TeamLike[]) => Object.fromEntries(list.map((t) => [t.id, t]));
    return { store, ids, snapshot, report, after, before: byId(snapshot), now: byId(after), final: await prepareTeamImport(mods, runs.get("final")) };
  }

  it("rewrites a team whose loop moved, in its own slot order, and says what moved", async () => {
    const { ids, report, before, now, final: prepared } = await setUp();
    const row = report.teams.find((t) => t.id === ids.changed)!;
    expect(row).toMatchObject({ status: "updated", rileyKey: "t1", total: 1_234_567, newName: prepared.teamName, durationDelta: { from: 26, to: 25.08 } });
    expect(row.deltas.length).toBeGreaterThan(0);
    const team = now[ids.changed] as any;
    expect(team.characterIds).toEqual(["Shorekeeper", "Cartethyia", "Chisa"]); // the saved slot order stays
    expect(team.actions.map(({ id: _id, ...a }: any) => a)).toEqual(reslotActions(prepared, ["Shorekeeper", "Cartethyia", "Chisa"]));
    expect(new Set(team.actions.map((a: any) => a.id)).size).toBe(team.actions.length);
    expect(team).toMatchObject({ name: prepared.teamName, duration: 25.08, description: prepared.description, handoffs: prepared.handoffs });
    expect(team.enemyConfig).toEqual({ ...before[ids.changed]!.enemyConfig, ...prepared.enemyConfig });
    // what the report counts is what moved in the store
    expect(content(team).actions).not.toEqual(content(before[ids.changed]).actions);
  });

  it("reports a team re-imported from the same row as unchanged, and leaves the player's own team byte for byte", async () => {
    const { ids, report, before, now } = await setUp();
    expect(report.teams.find((t) => t.id === ids.same)).toMatchObject({ status: "unchanged", deltas: [], enemyDeltas: [], durationDelta: null, newName: null });
    expect(content(now[ids.same])).toEqual(content(before[ids.same])); // only the actions' ids are new
    expect(report.teams.find((t) => t.id === ids.mine)).toMatchObject({ status: "skipped" });
    expect(JSON.stringify(now[ids.mine])).toBe(JSON.stringify(before[ids.mine]));
    expect(report).toMatchObject({ updated: 1, unchanged: 2, skipped: 1, failed: 1 });
  });

  it("fails a team with a character the app lacks, says why, and writes nothing to it", async () => {
    const { ids, report, before, now } = await setUp();
    expect(report.teams.find((t) => t.id === ids.lacks)).toMatchObject({
      status: "failed",
      reason: "This team has a resonator the game has not released yet, so it can't be imported.",
      rileyKey: "t9",
    });
    expect(JSON.stringify(now[ids.lacks])).toBe(JSON.stringify(before[ids.lacks]));
  });

  it("Undo puts back exactly the teams as they were before the sync, an enemy set by hand included", async () => {
    const { ids, snapshot, report, after, before, now } = await setUp();
    // the sync set the hand-set enemy back to wuwa_calc's Lv 100 / 20 % RES, though the loop (and so the report) did not move
    expect(report.teams.find((t) => t.id === ids.levelled)!.status).toBe("unchanged");
    expect(now[ids.levelled]!.enemyConfig).toMatchObject({ enemyLevel: 100, enemyResist: 0.2, enemyResistByElement: null }); // the old enemy's table goes with it (#775)
    expect(before[ids.levelled]!.enemyConfig).toMatchObject({ enemyLevel: 90, enemyResist: 0.1 });

    const undo = makeSyncUndo(snapshot, after, report)!;
    expect(undo.before.map((t) => t.id).sort()).toEqual([ids.changed, ids.levelled].sort());
    const out = applySyncUndo(after, undo);
    expect(out.kept).toEqual([]);
    // the teams Undo restores come back to the last byte, their old action ids included
    for (const id of [ids.changed, ids.levelled]) expect(out.teams.find((t) => t.id === id)).toEqual(before[id]);
    // and the whole list reads as before: same teams, same order, same content (a team whose actions only got fresh ids
    // is the same team; Undo leaves it)
    expect(out.teams.map((t) => t.id)).toEqual(snapshot.map((t) => t.id));
    expect(out.teams.map(content)).toEqual(snapshot.map(content));
  });
  it("stamps the engine each team was read from (src/sim/syncNotice): an import and every team the sync re-read; the sync's time only on a team it moved", async () => {
    const { ids, before, now } = await setUp();
    expect((before[ids.changed] as any).wuwaCalcCommit).toBeUndefined(); // saved before stamps
    expect((before[ids.same] as any).wuwaCalcCommit).toBe(WUWA_CALC_COMMIT); // a fresh import
    for (const id of [ids.changed, ids.same, ids.levelled]) expect((now[id] as any).wuwaCalcCommit).toBe(WUWA_CALC_COMMIT);
    expect((now[ids.changed] as any).syncedAt).toBeGreaterThan(0); // its loop moved
    expect((now[ids.levelled] as any).syncedAt).toBeGreaterThan(0); // its enemy moved
    expect((now[ids.same] as any).syncedAt).toBeUndefined(); // nothing it scores moved
    expect((now[ids.mine] as any).wuwaCalcCommit).toBeUndefined(); // the player's own team: untouched
    expect((now[ids.lacks] as any).wuwaCalcCommit).toBeUndefined(); // failed: never written
  });
});

/* ------------------------------------------- the CLI path: one team written into the export, the file written */

describe("Sync my teams on the CLI: what lands in the new export", () => {
  const final = { carte: loopOf("Cartethyia"), chisa: loopOf("Chisa"), sk: loopOf("Shorekeeper") };
  const dir = mkdtempSync(join(tmpdir(), "wtplus-sync-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** a v9 export as Settings › Backup writes it (each store a JSON string), with a key no writer knows at both levels */
  function sourceFile(name: string): string {
    const character = {
      characters: {
        Cartethyia: { weapon: "Defier's Thorn", rotations: [{ id: "own-1", name: "My own loop", order: 0, actions: [] }] },
        Chisa: { weapon: "Kumokiri" },
        Zani: { weapon: "Blazing Justice", rotations: [{ id: "z-1", name: "Zani loop", order: 0, actions: [] }] },
      },
      activeCharacter: "Zani",
      favoriteCharacters: ["Cartethyia", "Zani"],
    };
    const inventory = { echoes: [{ id: "e1", echo: "Reminiscence: Fleurdelys" }], equipped: { e1: { Cartethyia: 0 } }, echoPresets: [], equippedPresets: {} };
    const teamRotations = {
      teams: [
        // a typo'd action key (migration 010 renames it) on a team the sync never touches
        { id: "own", name: "My Zani team", characterIds: ["Zani", "Chisa", "Cartethyia"], actions: [{ id: "a1", slot: 0, key: "Undaunted ayfarerDMG", type: "skill", count: 1 }], duration: 20 },
        { id: "synced", name: "wuwa_calc Cartethyia S5R1 DPS · S0R1 team · Chisa + Shorekeeper", characterIds: ["Chisa", "Shorekeeper", "Cartethyia"], actions: [{ id: "a2", slot: 2, key: "BasicAttack1", type: "basic", count: 2 }], enemyConfig: { enemyLevel: 90, enemyResist: 0.1, enemyType: "Overlord", laterEnemyField: "kept" }, duration: 26 },
      ],
      favoriteTeamIds: ["own"],
      favoritePresetNames: ["wuwa_calc Aemeath"],
    };
    const path = join(dir, name);
    writeFileSync(path, JSON.stringify({ meta: { version: "9", source: "WutheringTools" }, data: { character: JSON.stringify(character), inventory: JSON.stringify(inventory), teamRotations: JSON.stringify(teamRotations), laterStore: '{"kept":true}' }, exportedBy: "a newer app" }));
    return path;
  }

  it("rewrites only the synced team (and, asked to, its members' loops); every other key reads back as it was", async () => {
    const prepared = await prepareTeamImport(mods, traced(final));
    const source = sourceFile("character_data_2026-11-2.json");
    const sourceText = readFileSync(source, "utf8");
    const exp = readExport(source);
    const teams = JSON.parse(JSON.stringify(exp.teams));
    const characters = JSON.parse(JSON.stringify(exp.characters));
    const result = writePreparedTeam(teams, characters, "synced", prepared, { rotations: true });
    const out = join(dir, "character_data_2026-11-2_synced.json");
    writeSyncedExport(source, out, teams, characters);

    expect(readFileSync(source, "utf8")).toBe(sourceText); // the source never moves
    const raw = JSON.parse(readFileSync(out, "utf8"));
    const src = JSON.parse(sourceText);
    // keys outside the two stores it was handed: the very same values, strings byte for byte
    expect(Object.keys(raw)).toEqual(Object.keys(src));
    expect(Object.keys(raw.data)).toEqual(Object.keys(src.data));
    expect(raw.meta).toEqual(src.meta);
    expect(raw.exportedBy).toBe(src.exportedBy);
    expect(raw.data.inventory).toBe(src.data.inventory);
    expect(raw.data.laterStore).toBe(src.data.laterStore);
    // inside the two stores: only `teams` and `characters` were handed over; their other fields stay
    const rot = JSON.parse(raw.data.teamRotations);
    const srcRot = JSON.parse(src.data.teamRotations);
    expect(Object.keys(rot)).toEqual(Object.keys(srcRot));
    expect(rot.favoriteTeamIds).toEqual(srcRot.favoriteTeamIds);
    expect(rot.favoritePresetNames).toEqual(srcRot.favoritePresetNames);
    const chr = JSON.parse(raw.data.character);
    const srcChr = JSON.parse(src.data.character);
    expect(chr.activeCharacter).toBe("Zani");
    expect(chr.favoriteCharacters).toEqual(srcChr.favoriteCharacters);

    // the account the app imports from the new file: the source's, but for the one synced team and the loops saved
    const back = readExport(out);
    expect(back.inventory).toEqual(exp.inventory);
    expect(back.teams[0]).toEqual(exp.teams[0]); // the player's team, as the app reads it (its typo'd key renamed either way)
    expect(back.characters.Zani).toEqual(exp.characters.Zani);
    expect(back.characters.Chisa).toEqual({ ...exp.characters.Chisa, rotations: [expect.objectContaining({ name: prepared.rotations.find((r) => r.key === "Chisa")!.rotationName })] });
    const synced = back.teams[1];
    expect(synced.characterIds).toEqual(["Chisa", "Shorekeeper", "Cartethyia"]);
    expect(synced.actions.map(({ id: _id, ...a }: any) => a)).toEqual(reslotActions(prepared, ["Chisa", "Shorekeeper", "Cartethyia"]));
    expect(new Set(synced.actions.map((a: any) => a.id)).size).toBe(synced.actions.length); // fresh ids, one each
    // the run's enemy settings over the team's own: wuwa_calc's Lv 100 / 20 %, and a field the run doesn't set stays
    expect(synced.enemyConfig).toEqual({ ...exp.teams[1].enemyConfig, ...prepared.enemyConfig });
    expect(synced.enemyConfig).toMatchObject({ enemyLevel: 100, enemyResist: 0.2, laterEnemyField: "kept" });
    expect(synced).toMatchObject({ name: prepared.teamName, duration: 25.08, description: prepared.description, handoffs: prepared.handoffs });
    // a member the export has no character for gets no rotation, and says so
    expect(result.characterRotationsSkipped).toEqual(["Shorekeeper"]);
    expect(back.characters.Cartethyia.rotations.map((r: any) => r.name)).toEqual(["My own loop", prepared.rotations.find((r) => r.key === "Cartethyia")!.rotationName]);
  });

  it("a second sync of the synced file replaces its loops rather than adding them again", async () => {
    const prepared = await prepareTeamImport(mods, traced(final));
    const first = sourceFile("character_data_2026-11-3.json");
    const out = join(dir, "character_data_2026-11-3_synced.json");
    const exp1 = readExport(first);
    writePreparedTeam(exp1.teams, exp1.characters, "synced", prepared, { rotations: true });
    writeSyncedExport(first, out, exp1.teams, exp1.characters);
    const once = readExport(out);
    writePreparedTeam(once.teams, once.characters, "synced", prepared, { rotations: true });
    writeSyncedExport(out, out, once.teams, once.characters, { allowSelf: true });
    const twice = readExport(out);
    expect(twice.characters.Cartethyia.rotations).toHaveLength(2);
    expect(twice.characters.Cartethyia.rotations[1].id).toBe(once.characters.Cartethyia.rotations[1].id); // the same rotation, rewritten
    expect(twice.teams.map((t: any) => t.id)).toEqual(["own", "synced"]);
    // a name the player typed stays: runSync only sends generated names here, and the writer holds to it by itself too
    const typed = [{ id: "typed", name: "My Cartethyia team", characterIds: ["Chisa", "Shorekeeper", "Cartethyia"], actions: [] }];
    writePreparedTeam(typed, {}, "typed", prepared);
    expect(typed[0]!.name).toBe("My Cartethyia team");
    expect(() => writePreparedTeam(twice.teams, twice.characters, "gone", prepared)).toThrow("The team to update no longer exists.");
    // a resistance table per attribute (Ryan's enemy panel, #775) belongs to the enemy the team had: it wins over
    // `enemyResist`, so the CLI clears it as the page does, and writes no such key on a team that never had one
    const mixed = [{ id: "mixed", name: "wuwa_calc X", characterIds: ["Chisa", "Shorekeeper", "Cartethyia"], actions: [], enemyConfig: { enemyLevel: 90, enemyResist: 0.1, enemyResistByElement: { Aero: 0.4, Havoc: 0.1 }, laterEnemyField: "kept" } }];
    writePreparedTeam(mixed, {}, "mixed", prepared);
    expect(mixed[0]!.enemyConfig).toEqual({ ...prepared.enemyConfig, enemyResistByElement: null, laterEnemyField: "kept" });
    expect(mixed[0]!.enemyConfig).toMatchObject({ enemyLevel: 100, enemyResist: 0.2 });
    expect("enemyResistByElement" in twice.teams[1].enemyConfig).toBe(false);
    // the CLI's run is read at the open builds: a team pinned to another one is stamped as behind, not as current
    const at = (n: number): any => ({ weapon: "W", weapons: { W: { refinement: 1 } }, resonanceChains: Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`SequenceNode${i}`, { isEnabled: i <= n }])) });
    const two: any = { Cartethyia: { ...at(1), activeBuildId: "s1", builds: [{ id: "s6", name: "Main", ...at(6) }, { id: "s1", name: "S1" }] } };
    const stateAt = (buildIds: Array<string | null>): string | null => {
      const pinned: any[] = [{ id: "p", name: "wuwa_calc X", characterIds: ["Chisa", "Shorekeeper", "Cartethyia"], buildIds, actions: [] }];
      writePreparedTeam(pinned, two, "p", prepared, { atOpenBuilds: true });
      return teamStateOf(pinned[0], two);
    };
    expect([stateAt([null, null, null]), stateAt([null, null, "s6"])]).toEqual(["current", "behind-account"]);
    // the base DEF of a picked 4.0 enemy goes the same way: 1600 and 0 are written back to 800, a team without one gets none
    for (const [had, wrote] of [[1600, 800], [0, 800], [800, 800], [undefined, undefined]]) {
      const picked = [{ id: "picked", name: "wuwa_calc X", characterIds: ["Chisa", "Shorekeeper", "Cartethyia"], actions: [], enemyConfig: { enemyLevel: 90, ...(had === undefined ? {} : { enemyBaseDef: had }) } }] as any[];
      writePreparedTeam(picked, {}, "picked", prepared);
      expect(resolveTeamEnemyConfig(picked[0].enemyConfig).enemyBaseDef, String(had)).toBe(800);
      if (wrote === undefined) expect("enemyBaseDef" in picked[0].enemyConfig).toBe(false);
    }
    expect(() => writePreparedTeam([{ id: "x", name: "wuwa_calc X", characterIds: ["Zani", "Chisa", "Cartethyia"], actions: [] }], {}, "x", prepared)).toThrow(/does not hold the same three resonators/);
  });
});

/* ------------------------------------------------- a male Rover: Riley's one Rover per element, the account's own key */

// 2026-11-16, second check of 52cdb575. Everything read off a wuwa_calc run names a Rover by the female key. List Presets
// has saved a male Rover's stock team under his own key since that fix, and Sync my teams then refused that very team:
// "Electro Rover · Mornye + Lynae · S6R5 (wuwa_calc) does not hold the same three characters as the rankings row."
// A fresh import from Team rankings still made a team of the female form the account does not have.
describe("a male Rover's team: synced in place, imported under the key the account plays", () => {
  /** Electro Rover (main DPS) + Chisa + Shorekeeper, each member's recorded loop in turn */
  function tracedRover() {
    const loop = [...hitsFor("Electro Rover", loopOf("Electro Rover")), ...hitsFor("Chisa", loopOf("Chisa")), ...hitsFor("Shorekeeper", loopOf("Shorekeeper"))];
    return {
      members: [
        { name: "Chisa", mainDps: false, loadout: loadout([]) },
        { name: "Electro Rover", mainDps: true, loadout: loadout([]) },
        { name: "Shorekeeper", mainDps: false, loadout: loadout([]) },
      ],
      combo: [
        { sequence: 0, weapon: { refinement: 1, name: "Kumokiri" }, echo: {}, mainstat: { name: "CD CD" } },
        { sequence: 6, weapon: { refinement: 1, name: "Emerald of Genesis" }, echo: {}, mainstat: { name: "CR ATK" } },
        { sequence: 0, weapon: { refinement: 1, name: "Stellar Symphony" }, echo: {}, mainstat: { name: "HB ER" } },
      ],
      rotationLines: [loop, loop],
      sectionSeconds: [26, 25],
      total: 500_000,
    };
  }
  const HIS = ["Chisa", "Roverelectromale", "Shorekeeper"];
  const maleAccount = () => ({ Roverelectromale: { weapon: "EmeraldOfGenesis", rotations: [] as any[] }, Chisa: { weapon: "Kumokiri", rotations: [] as any[] }, Shorekeeper: { weapon: "StellarSymphony", rotations: [] as any[] } });

  it("the run itself names her: the female key, as every generated preset does", async () => {
    const prepared = await prepareTeamImport(mods, tracedRover());
    expect(prepared.keys).toEqual(["Roverelectrofemale", "Chisa", "Shorekeeper"]);
    expect(Object.keys(prepared.handoffs)).toContain("Roverelectrofemale");
  });

  it("re-points the actions at the slot the saved team holds him in, and still refuses another three", async () => {
    const prepared = await prepareTeamImport(mods, tracedRover());
    const reslotted = reslotActions(prepared, HIS);
    expect(reslotted, "his team holds the same three").not.toBeNull();
    const map = [1, 0, 2]; // prepared slot (Rover, Chisa, Shorekeeper) → the slot his team holds each in
    reslotted!.forEach((a, i) => expect(a.slot).toBe(map[prepared.actions[i].slot]));
    // another element's Rover is another kit, and so is anyone else
    expect(reslotActions(prepared, ["Chisa", "RoverAeroMale", "Shorekeeper"])).toBeNull();
    expect(reslotActions(prepared, ["Chisa", "Zani", "Shorekeeper"])).toBeNull();
  });

  it("the CLI's sync updates his team in place: his key in the handoffs, his loop on his own record", async () => {
    const prepared = await prepareTeamImport(mods, tracedRover());
    const teams = [{ id: "his", name: "Electro Rover · Chisa + Shorekeeper · S6R5 (wuwa_calc)", characterIds: [...HIS], actions: [] as any[], duration: 30 }];
    const characters: Record<string, any> = maleAccount();
    const result = writePreparedTeam(teams, characters, "his", prepared, { rotations: true });
    const team = teams[0] as any;
    expect(team.characterIds).toEqual(HIS); // the saved team keeps its members and their order
    expect(team.actions).toHaveLength(prepared.actions.length);
    expect(team.duration).toBe(25);
    const named = [...Object.keys(team.handoffs), ...Object.values(team.handoffs as Record<string, string[]>).flat()];
    expect(named).toContain("Roverelectromale");
    expect(named).not.toContain("Roverelectrofemale");
    expect(result.characterRotationsSkipped).toEqual([]);
    expect(characters.Roverelectromale.rotations.map((r: any) => r.name)).toEqual([prepared.rotations.find((r) => r.name === "Electro Rover")!.rotationName]);
    expect(characters.Roverelectrofemale).toBeUndefined();
  });

  it("the page's sync and a fresh import both write the Rover the account has", async () => {
    setActivePinia(createPinia());
    const store = useTeamRotationsStore();
    const characterStore = useCharacterStore();
    characterStore.hardSetState({ characters: maleAccount(), activeCharacter: "Chisa", favoriteCharacters: [] } as never);
    const runs = new Map<string, any>([["rover", tracedRover()]]);
    const page = { ...mods, model: { results: runs, rowFromKey: () => null } };

    // Team rankings › Import team: the team is made of his Rover, not of the form this account does not have
    const fresh = await importTeamFromRankings(page as any, "rover", { characterRotations: true });
    const made = (store.teams as any[]).find((t) => t.id === fresh.teamId);
    expect(made.characterIds).toEqual(["Roverelectromale", "Chisa", "Shorekeeper"]);
    expect(Object.keys(made.handoffs)).toContain("Roverelectromale");
    expect(JSON.stringify(made.handoffs)).not.toContain("Roverelectrofemale");
    expect(fresh.characterRotationsSkipped).toEqual([]);
    expect((characterStore.characters as Record<string, any>).Roverelectromale.rotations).toHaveLength(1);

    // Sync my teams on the team List Presets saved under his key: updated in place, no "does not hold the same three"
    const saved = store.importTeam({ name: "Electro Rover · Chisa + Shorekeeper · S6R5 (wuwa_calc)", characterIds: [...HIS], actions: [] });
    const report = await runSync({
      teams: JSON.parse(JSON.stringify(store.teams)) as TeamLike[],
      rileyTeams: { t7: [{ name: "Electro Rover" }, { name: "Chisa" }, { name: "Shorekeeper" }] },
      solveBest: async (keys: string[]) => new Map<string, SolvedBest | null>(keys.map((k) => [k, { total: 500_000, ref: "rover" }])),
      importInto: (team, best) => importTeamFromRankings(page as any, best.ref as string, { replaceTeamId: team.id }),
    });
    const row = report.teams.find((t) => t.id === saved.id)!;
    expect(row.reason).toBeNull();
    expect(row.status).toBe("updated");
    const synced = (store.teams as any[]).find((t) => t.id === saved.id);
    expect(synced.characterIds).toEqual(HIS);
    expect(synced.actions).toHaveLength(fresh.actions);
    expect(JSON.stringify(synced.handoffs)).not.toContain("Roverelectrofemale");
  });

  // 2026-12-20: a team saved before 2026-11-16 names the female form on a male Rover's account. Both syncs kept that key,
  // and a member with no record scores without weapon or echoes.
  const HERS = ["Chisa", "Roverelectrofemale", "Shorekeeper"];

  it("the CLI's sync puts an old team's Rover under the form the account plays, and leaves the others alone", async () => {
    const prepared = await prepareTeamImport(mods, tracedRover());
    const old = () => [{ id: "old", name: "Electro Rover · Chisa + Shorekeeper · S6R5 (wuwa_calc)", characterIds: [...HERS], actions: [] as any[] }] as any[];
    const teams = old();
    writePreparedTeam(teams, maleAccount(), "old", prepared);
    expect(teams[0].characterIds).toEqual(HIS);
    // stamped as the page's sync stamps it, so the sync notice does not count a team the CLI just synced
    expect(teams[0].wuwaCalcCommit).toBe(WUWA_CALC_COMMIT);
    expect(teams[0].syncedAt).toBeGreaterThan(0);
    const { syncedAt } = teams[0];
    writePreparedTeam(teams, maleAccount(), "old", prepared);
    expect(teams[0].syncedAt, "a second sync moves nothing").toBe(syncedAt);
    expect(Object.keys(teams[0].handoffs)).toContain("Roverelectromale");
    // an account that has the female form, and one with no Rover at all: the team keeps its key
    for (const account of [{ Roverelectrofemale: { weapon: "EmeraldOfGenesis" } }, {}] as Array<Record<string, any>>) {
      const kept = old();
      writePreparedTeam(kept, account, "old", prepared);
      expect(kept[0].characterIds).toEqual(HERS);
    }
  });

  it("the page's sync does the same, and Undo puts the old team back", async () => {
    setActivePinia(createPinia());
    const store = useTeamRotationsStore();
    useCharacterStore().hardSetState({ characters: maleAccount(), activeCharacter: "Chisa", favoriteCharacters: [] } as never);
    const page = { ...mods, model: { results: new Map<string, any>([["rover", tracedRover()]]), rowFromKey: () => null } };
    const saved = store.importTeam({ name: "Electro Rover · Chisa + Shorekeeper · S6R5 (wuwa_calc)", characterIds: [...HERS], actions: [] });
    const before = JSON.parse(JSON.stringify(store.teams)) as TeamLike[];
    const report = await runSync({
      teams: before,
      rileyTeams: { t7: [{ name: "Electro Rover" }, { name: "Chisa" }, { name: "Shorekeeper" }] },
      solveBest: async (keys: string[]) => new Map<string, SolvedBest | null>(keys.map((k) => [k, { total: 500_000, ref: "rover" }])),
      importInto: (team, best) => importTeamFromRankings(page as any, best.ref as string, { replaceTeamId: team.id }),
    });
    const after = JSON.parse(JSON.stringify(store.teams)) as TeamLike[];
    expect(after.find((t) => t.id === saved.id)!.characterIds).toEqual(HIS);
    const undone = applySyncUndo(after, makeSyncUndo(before, after, report)!);
    expect(undone.restored).toEqual([saved.id]);
    expect(undone.teams.find((t) => t.id === saved.id)!.characterIds).toEqual(HERS);
  });
});
