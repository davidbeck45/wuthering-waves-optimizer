// @vitest-environment node
// The Matrix plan's engine pass on a runner that answers from a table: which keys it asks for, what it keeps, what it
// is keyed on. The real engine is matrixSeam.test.ts.
import { describe, expect, it } from "vitest";
import type { MineSolve, RileyAccount, RileyTeamInfo } from "../engine/rileyRun";
import { CHECK_CONTENT, fieldableKeys, isMatrixCheck, matrixKey, poolsOf, rosterOf, runMatrixCheck, type MatrixProgress, type MatrixRunner } from "./matrixRun";

type Member = RileyTeamInfo["members"][number];
const m = (name: string, extra: Partial<Member> = {}): Member => ({ name, appKey: name.replace(/\s+/g, ""), mainDps: false, ...extra });
const TEAMS: RileyTeamInfo[] = [
  { key: "t1", members: [m("Shorekeeper", { vigor: 2 }), m("Lynae"), m("Iuno", { mainDps: true })] },
  { key: "t2", members: [m("Shorekeeper", { vigor: 2 }), m("Sanhua", { free: true }), m("Camellya", { mainDps: true, matrix: true })] },
  { key: "t3", members: [m("Verina", { vigor: 2 }), m("Lynae"), m("Iuno", { mainDps: true })] },
  { key: "t4", members: [m("Aero Rover", { free: true, appKey: "RoverAeroFemale" }), m("Sanhua", { free: true }), m("Iuno", { mainDps: true })] },
  { key: "t5", members: [m("Havoc Rover", { free: true, appKey: "RoverHavocFemale" }), m("Sanhua", { free: true }), m("Unreleased", { mainDps: true })] },
  { key: "t6", members: [m("Lynae"), m("Iuno", { mainDps: true })] },
  { key: "t7", members: [m("Iuno"), m("Shorekeeper", { vigor: 2 }), m("Lynae", { mainDps: true })] },
];
const own = (sequence = 0) => ({ sequence, weapon: null, refine: 1, owned: true });
const ACCOUNT: RileyAccount = { key: "acc", entries: { Shorekeeper: own(2), Lynae: own(), Iuno: own(), Camellya: own(), Unreleased: own(), Verina: { ...own(), owned: false } }, builds: [], buildsKey: "b0" };

function solveOf(key: string, dpr: number, over: Partial<MineSolve> = {}): MineSolve {
  const members = TEAMS.find((t) => t.key === key)!.members;
  return {
    teamKey: key,
    names: members.map((x) => x.name),
    appKeys: members.map((x) => x.appKey),
    status: "ok",
    fieldable: true,
    best: { rowKey: `${key}-row`, picks: [], total: dpr / 30, bySlot: {}, seconds: 120, dpr, members: members.map((x) => ({ name: x.name, appKey: x.appKey, mainDps: x.mainDps, owned: true, sequence: 0, weapon: "W", refinement: 1, weaponApproximated: false, matrix: !!x.matrix, subs: "mine", share: 1 / 3 })) as never },
    ...over,
  };
}

function runner(answers: Record<string, MineSolve>, blocked: string[] = []) {
  const asked: Array<{ keys: string[]; matrix: boolean | undefined; account: RileyAccount | null | undefined }> = [];
  const r: MatrixRunner = {
    commit: "abc1234",
    teams: async () => TEAMS,
    blocked: async () => blocked,
    solveMine: async (keys, opts) => {
      asked.push({ keys: [...keys], matrix: opts?.matrix, account: opts?.account });
      keys.forEach((_, i) => opts?.onProgress?.(i + 1, keys.length));
      return keys.map((k) => answers[k] ?? { teamKey: k, names: [], appKeys: [], status: "skipped", reason: "unknownTeam", fieldable: false, best: null });
    },
  };
  return { r, asked };
}

describe("the keys it asks for", () => {
  it("his teams of three whose every member the account owns, a free one always", () => {
    expect(fieldableKeys(TEAMS, ACCOUNT)).toEqual(["t1", "t2", "t4", "t5", "t7"]);
    expect(fieldableKeys(TEAMS, null)).toEqual([]);
    // nobody owned: only a team of free members alone would stand, and his list here has none
    expect(fieldableKeys(TEAMS, { ...ACCOUNT, entries: {} })).toEqual([]);
    expect(fieldableKeys(TEAMS, { ...ACCOUNT, entries: { Iuno: own() } })).toEqual(["t4"]);
  });
});

describe("the roster", () => {
  it("everyone owned or free in his teams, by name, 2 Vigor where his list says so; nobody the app has not released", () => {
    const roster = rosterOf(TEAMS, ACCOUNT, ["Unreleased"]);
    expect(roster.map((r) => [r.name, r.appKey, r.vigor])).toEqual([
      ["Aero Rover", "RoverAeroFemale", 1],
      ["Camellya", "Camellya", 1],
      ["Havoc Rover", "RoverHavocFemale", 1],
      ["Iuno", "Iuno", 1],
      ["Lynae", "Lynae", 1],
      ["Sanhua", "Sanhua", 1],
      ["Shorekeeper", "Shorekeeper", 2],
    ]);
    expect(rosterOf(TEAMS, ACCOUNT).map((r) => r.name)).toContain("Unreleased");
    expect(rosterOf(TEAMS, null)).toEqual([]);
  });

  it("one row a Vigor pool: the Rover once", () => {
    expect(poolsOf(rosterOf(TEAMS, ACCOUNT, ["Unreleased"])).map((r) => r.name)).toEqual(["Aero Rover", "Camellya", "Iuno", "Lynae", "Sanhua", "Shorekeeper"]);
  });
});

describe("the pass", () => {
  it("solves the fieldable keys once, Matrix Buffs on, and keeps the best variant per trio", async () => {
    const { r, asked } = runner({ t1: solveOf("t1", 900), t2: solveOf("t2", 700), t4: solveOf("t4", 300), t7: solveOf("t7", 1100), t5: { ...solveOf("t5", 0), status: "skipped", reason: "notInApp", best: null } }, ["Unreleased"]);
    const progress: MatrixProgress[] = [];
    const check = await runMatrixCheck(r, { account: ACCOUNT, onProgress: (p) => progress.push({ ...p }), now: () => 42 });
    expect(asked).toEqual([{ keys: ["t1", "t2", "t4", "t5", "t7"], matrix: true, account: ACCOUNT }]);
    expect(check.key).toBe(`abc1234|acc|b0|${CHECK_CONTENT}`);
    expect(check.computedAt).toBe(42);
    expect(check.scanned).toBe(5);
    expect(check.skipped).toEqual({ notInApp: 1 });
    expect(check.teams.map((t) => [t.id, t.teamKey, t.dpr])).toEqual([
      ["Iuno+Lynae+Shorekeeper", "t7", 1100],
      ["Camellya+Sanhua+Shorekeeper", "t2", 700],
      ["Iuno+RoverAeroFemale+Sanhua", "t4", 300],
    ]);
    expect(check.teams[1]!.members.map((x) => x.matrix)).toEqual([false, false, true]);
    expect(check.roster.map((x) => x.name)).not.toContain("Unreleased");
    expect(progress[0]).toMatchObject({ phase: "teams" });
    expect(progress.filter((p) => p.phase === "solve").map((p) => [p.done, p.total])).toEqual([[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5]]);
    expect(isMatrixCheck(check)).toBe(true);
    expect(isMatrixCheck(JSON.parse(JSON.stringify(check)))).toBe(true);
  });

  it("keeps the words of a team his engine stopped (a few), and counts the rest by reason", async () => {
    const stopped = (key: string): MineSolve => ({ ...solveOf(key, 0), status: "skipped", reason: "error", message: `stopped ${key}`, best: null });
    const { r } = runner({ t1: stopped("t1"), t2: { ...solveOf("t2", 0), status: "skipped", reason: "noBuild", best: null }, t4: solveOf("t4", 300), t7: stopped("t7") });
    const check = await runMatrixCheck(r, { account: ACCOUNT });
    expect(check.skipped).toEqual({ error: 2, noBuild: 1, unknownTeam: 1 });
    expect(check.stopped).toEqual([
      { names: ["Shorekeeper", "Lynae", "Iuno"], message: "stopped t1" },
      { names: ["Iuno", "Shorekeeper", "Lynae"], message: "stopped t7" },
    ]);
    expect(check.teams).toHaveLength(1);
  });

  it("no account: nothing asked, nothing fielded", async () => {
    const { r, asked } = runner({});
    const check = await runMatrixCheck(r, { account: null });
    expect(asked).toEqual([]);
    expect(check).toMatchObject({ teams: [], roster: [], scanned: 0, key: `abc1234|-|-|${CHECK_CONTENT}` });
  });

  it("a cancel reaches the runner and the pass rejects with it", async () => {
    const abort = new AbortController();
    const r: MatrixRunner = {
      commit: "abc1234",
      teams: async () => TEAMS,
      blocked: async () => [],
      solveMine: (_keys, opts) =>
        new Promise((_resolve, reject) => {
          const stop = (): void => reject(new DOMException("cancelled", "AbortError"));
          if (opts?.signal?.aborted) stop();
          else opts?.signal?.addEventListener("abort", stop);
        }),
    };
    const pending = runMatrixCheck(r, { account: ACCOUNT, signal: abort.signal });
    abort.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("what a saved check is valid for", () => {
  it("the engine commit, the account, its builds and the check's content", () => {
    const k = matrixKey("abc1234", ACCOUNT);
    expect(matrixKey("abc1234", { ...ACCOUNT })).toBe(k);
    expect(matrixKey("def5678", ACCOUNT)).not.toBe(k);
    expect(matrixKey("abc1234", { ...ACCOUNT, key: "other" })).not.toBe(k);
    expect(matrixKey("abc1234", { ...ACCOUNT, buildsKey: "b1" })).not.toBe(k);
    expect(matrixKey("abc1234", null)).not.toBe(k);
  });

  it("refuses a stored value of another shape", () => {
    for (const bad of [null, 3, "x", {}, { key: "k", teams: "no", roster: [] }, { key: "k", teams: [{ id: "a", appKeys: ["a", "b"], dpr: 1, members: [] }], roster: [] }, { key: "k", teams: [], roster: [{ appKey: 1 }] }]) expect(isMatrixCheck(bad)).toBe(false);
    expect(isMatrixCheck({ key: "k", teams: [], roster: [] })).toBe(true);
  });
});
