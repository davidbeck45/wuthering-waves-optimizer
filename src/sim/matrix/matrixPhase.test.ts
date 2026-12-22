// Wuthering Tools+ — the Matrix phase out of the game-data feed: the decoder on two real answers (phases 8 and 9,
// cut down in __fixtures__) and on broken forms, the release guard's table, and the Emergency Agent's fill-in.
// No test reaches the network.
import { describe, expect, it } from "vitest";
import { MATRIX_PHASES } from "../gameData/seasons";
import { loadGameResource, type GameDataStorage } from "../gameData/cache";
import matrixList from "../gameData/__fixtures__/matrixPhases.json";
import phase8 from "./__fixtures__/matrixPhase8.json";
import phase9 from "./__fixtures__/matrixPhase9.json";
import { decodeMatrixPhase, emergencyFor, emergencyNoteOf, grantsVigor, phaseVersion, statedEndMs, versionFromRules, matrixPhaseResource, releasedVersion, reviveMatrixPhase, runningMatrixPhase, type MatrixPhaseDetail } from "./matrixPhase";

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const RULE = { cycle: "Adversity Vanguard", fromVersion: "3.5", toVersion: "3.8" };
const PHASES = MATRIX_PHASES.decode(matrixList)!;

describe("decodeMatrixPhase", () => {
  const p9 = decodeMatrixPhase(phase9)!;
  const p8 = decodeMatrixPhase(phase8)!;

  it("reads phase 9: names, the Emergency Agent by what the text says, the twelve Matrix Buffs as plain text", () => {
    expect(p9).toMatchObject({ id: 9, name: "S2 Phase 4", cycle: "Adversity Vanguard", cycleId: 2, endVersion: "3.8" });
    expect(p9.emergency).toMatchObject({ name: "Lucilla", appKey: "Lucilla", text: "Resonators gain additional Vigor (S2 Phase 4 only)." });
    expect(p9.buffs).toHaveLength(12);
    expect(p9.buffs.map((b) => b.name)).toContain("Xiangli Yao");
    expect(p9.buffs.find((b) => b.name === "Xiangli Yao")!.appKey).toBe("XiangliYao");
    expect(p9.buffs.find((b) => b.name === "Jinhsi")!.text).toBe("Resonators deal 25% more total DMG.");
    for (const b of p9.buffs) expect(b.text).not.toMatch(/[<>]/);
  });

  it("reads each mode: team limit, Power Circuits, ranks with the letters the icons name, bosses by round", () => {
    const [stab, sing] = p9.modes;
    expect(stab).toMatchObject({ name: "Stability Accords", teamLimit: 3, circuitPicks: 1 });
    expect(sing).toMatchObject({ name: "Singularity Expansion", teamLimit: 0, circuitPicks: 1 });
    expect(stab!.circuits.map((c) => c.name)).toEqual(["General Enhancement", "Enhancement: Negative Status", "Basic DMG Enhancement", "Enhancement: Tune Break"]);
    for (const c of stab!.circuits) expect(c.text).not.toMatch(/<br>|<span/);
    expect(stab!.ranks).toEqual([
      { rank: 1, letter: "B", score: 4800 },
      { rank: 2, letter: "A", score: 7200 },
      { rank: 3, letter: "S", score: 10000 },
    ]);
    expect(sing!.ranks.map((r) => [r.letter, r.score])).toEqual([
      ["B", 12000],
      ["A", 16000],
      ["S", 21000],
      ["SS", 29000],
      ["SSS", 37000],
      [null, 45000],
      [null, 58000],
    ]);
    expect(stab!.waves.map((w) => [w.round, w.name, w.level, w.element])).toEqual([
      [1, "Feilian Beringal", 90, "Aero"],
      [1, "Denia", 90, "Fusion"],
      [1, "Crownless", 90, "Havoc"],
      [1, "Sigillum", 90, "Spectro"],
    ]);
    expect(sing!.waves).toHaveLength(15);
    expect(sing!.waves[4]).toMatchObject({ round: 1, name: "Matrix Mimic", level: 100, killScore: 1000, damageRate: 918 });
    expect(sing!.waves[0]!.hp).toBe(5612519);
    // round 3's waves carry no stats in the feed: no HP, not a guess
    expect(sing!.waves[14]!.hp).toBeNull();
  });

  it("phase 8's agent has no text: the Emergency Agent is not known, never the first role", () => {
    expect(p8.name).toBe("S2 Phase 3");
    expect(p8.emergency).toBeNull();
    expect(p8.buffs).toHaveLength(12);
    expect(p8.buffs.map((b) => b.name)).not.toContain("Lynae");
  });

  it("two roles granting Vigor: not known", () => {
    const raw = clone(phase9) as { Roles: Array<{ EnhanceSkillDesc: Array<{ Value: string }> }> };
    raw.Roles[1]!.EnhanceSkillDesc = [{ Key: 6, Value: "Resonators gain additional Vigor." } as never];
    expect(decodeMatrixPhase(raw)!.emergency).toBeNull();
    expect(grantsVigor("Resonators gain additional Vigor (S2 Phase 4 only).")).toBe(true);
    expect(grantsVigor("Resonators deal 25% more total DMG.")).toBe(false);
  });

  it("broken forms: not a phase, or the field lost and not the page", () => {
    expect(decodeMatrixPhase(null)).toBeNull();
    expect(decodeMatrixPhase([])).toBeNull();
    expect(decodeMatrixPhase({ error: true, statusCode: 404, message: "x" })).toBeNull();
    expect(decodeMatrixPhase({ ...clone(phase9), Levels: [] })).toBeNull();
    expect(decodeMatrixPhase({ ...clone(phase9), SeasonName: 7 })).toBeNull();
    expect(decodeMatrixPhase({ ...clone(phase9), Season: "9" })).toBeNull();
    // roles gone: no agent, no buffs, the modes still there
    const noRoles = decodeMatrixPhase({ ...clone(phase9), Roles: "x" })!;
    expect(noRoles.emergency).toBeNull();
    expect(noRoles.buffs).toEqual([]);
    expect(noRoles.modes).toHaveLength(2);
    // a wave without a level is left out; a long string is cut; markup is text
    const raw = clone(phase9) as { Levels: Array<{ Waves: Array<Record<string, unknown>>; NewTowerBuffs: Array<Record<string, unknown>> }> };
    raw.Levels[0]!.Waves[0]!.MonsterLevel = "90";
    raw.Levels[0]!.NewTowerBuffs[0]!.Desc = `<script>alert(1)</script>${"x".repeat(5000)}`;
    const d = decodeMatrixPhase(raw)!;
    expect(d.modes[0]!.waves).toHaveLength(3);
    expect(d.modes[0]!.circuits[0]!.text.length).toBeLessThanOrEqual(400);
    expect(d.modes[0]!.circuits[0]!.text).not.toContain("<");
    // a list a thousand long is bounded
    const many = clone(phase9) as { Roles: unknown[] };
    many.Roles = Array.from({ length: 1000 }, () => (phase9 as { Roles: unknown[] }).Roles[3]);
    expect(decodeMatrixPhase(many)!.buffs.length).toBeLessThanOrEqual(40);
  });

  it("the stored form reads back, a tampered one is dropped", () => {
    expect(reviveMatrixPhase(clone(p9))).toEqual(p9);
    expect(reviveMatrixPhase({ ...clone(p9), modes: [] })).toBeNull();
    expect(reviveMatrixPhase({ ...clone(p9), emergency: { name: "x" } })).toBeNull();
    expect(JSON.stringify(p9).length).toBeLessThan(20_000);
  });

  it("the resource: matrix:<n>, a day, family matrix keeping two; an answer for another phase is no answer", async () => {
    const res = matrixPhaseResource(9);
    expect(res).toMatchObject({ name: "matrix:9", path: "dpmatrix/9", family: "matrix", keep: 2, ttlMs: 86_400_000 });
    expect(res.decode(phase8)).toBeNull();
    expect(() => matrixPhaseResource(0)).toThrow();
    const map = new Map<string, string>();
    const storage: GameDataStorage = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => void map.set(k, v),
      removeItem: (k) => void map.delete(k),
      key: (i) => [...map.keys()][i] ?? null,
      get length() {
        return map.size;
      },
    };
    const fetchImpl = (async () => new Response(JSON.stringify(phase9), { status: 200 })) as typeof fetch;
    const { held, refreshed } = loadGameResource(res, { storage, fetchImpl, now: 1_000 });
    expect(held.data).toBeNull();
    const got = await refreshed!;
    expect(got.data?.emergency?.name).toBe("Lucilla");
    expect([...map.keys()]).toEqual(["wtplus:gameData:v1:matrix:9"]);
    // down: the held copy stays, with a message
    const down = (async () => new Response("", { status: 503 })) as typeof fetch;
    const again = loadGameResource(res, { storage, fetchImpl: down, now: 1_000 + 2 * 86_400_000, timeoutMs: 50 });
    expect(again.held.data?.id).toBe(9);
    const after = await again.refreshed!;
    expect(after.data?.id).toBe(9);
    expect(after.error).toBeTruthy();
  });
});

describe("runningMatrixPhase — the release guard", () => {
  const ids = (v: string | null, rule = RULE, list = PHASES) => runningMatrixPhase(list, rule, v)?.phase.id ?? null;

  it.each([
    ["3.5", 6],
    ["3.6", 7],
    ["3.7", 8],
    ["3.8", 9],
  ])("released %s → phase %i of Adversity Vanguard", (v, id) => {
    expect(ids(v)).toBe(id);
  });

  it("numbers the phase within its cycle, as /today counts it", () => {
    expect(runningMatrixPhase(PHASES, RULE, "3.8")).toMatchObject({ number: 4, of: 4, version: "3.8" });
  });

  it("no released version (first visit, the news feed down): no phase", () => {
    expect(ids(null)).toBeNull();
    expect(ids("")).toBeNull();
    expect(runningMatrixPhase(null, RULE, "3.8")).toBeNull();
    expect(runningMatrixPhase([], RULE, "3.8")).toBeNull();
  });

  it("the rules are behind the game (3.9 is out, the rules still name the cycle that ended with 3.8): no phase", () => {
    expect(ids("3.9")).toBeNull();
    expect(ids("4.0")).toBeNull();
  });

  it("released version before the cycle: no phase", () => {
    expect(ids("3.4")).toBeNull();
  });

  it("the feed lists a phase of a new cycle early: it is never chosen, the running one still is", () => {
    const early = [...PHASES, { id: 10, name: "S3 Phase 1", cycleId: 3, cycle: "Next Cycle", endVersion: "4.2", modes: [] }];
    expect(ids("3.8", RULE, early)).toBe(9);
    // and the rules updated to the new cycle before its version is out: nothing
    expect(ids("3.8", { cycle: "Next Cycle", fromVersion: "3.9", toVersion: "4.2" }, early)).toBeNull();
  });

  it("a phase ahead of the released version is not shown: 3.7 out, the feed already has phase 4", () => {
    expect(ids("3.7")).toBe(8);
  });

  it("the feed lacks the k-th phase (not listed yet): no phase, not the last one", () => {
    expect(ids("3.8", RULE, PHASES.filter((p) => p.id !== 9))).toBeNull();
  });

  it("more phases of the cycle than versions, or another end version: the two disagree, nothing shown", () => {
    const extra = [...PHASES, { ...PHASES[8]!, id: 12, name: "S2 Phase 5" }];
    expect(ids("3.8", RULE, extra)).toBeNull();
    const otherEnd = PHASES.map((p) => (p.id === 9 ? { ...p, endVersion: "3.9" } : p));
    expect(ids("3.8", RULE, otherEnd)).toBeNull();
  });

  it("a cycle the rules do not name: nothing", () => {
    expect(ids("3.8", { ...RULE, cycle: "Doomsday Cycle" })).toBeNull();
  });
});

describe("releasedVersion", () => {
  const toMs = (wall: string) => Date.parse(wall.replace(" ", "T") + "+08:00");
  const releases = { "3.7": "2026-10-23 10:00:00", "3.8": "2026-12-04 10:00:00", "3.9": "2027-01-15 10:00:00" };
  it("the newest version whose release time has passed", () => {
    expect(releasedVersion(releases, Date.UTC(2026, 11, 7), toMs)).toBe("3.8");
    expect(releasedVersion(releases, Date.UTC(2026, 11, 1), toMs)).toBe("3.7");
    expect(releasedVersion({}, Date.UTC(2026, 11, 7), toMs)).toBeNull();
    expect(releasedVersion({ "3.8": "not a time" }, Date.UTC(2026, 11, 7), toMs)).toBeNull();
  });
});

describe("emergencyFor — the Emergency Agent, filled in", () => {
  const p9 = decodeMatrixPhase(phase9)!;
  const p8 = decodeMatrixPhase(phase8)!;
  const owns = (...keys: string[]) => (k: string) => keys.includes(k);

  it("no choice for this phase and the agent is owned: the game's", () => {
    expect(emergencyFor({ emergency: null }, p9, owns("Lucilla"))).toEqual({ appKey: "Lucilla", source: "game" });
  });

  it("a choice from an earlier phase (or an old pref without a phase) gives way to the game's", () => {
    expect(emergencyFor({ emergency: "Jinhsi", emergencyPhase: 8 }, p9, owns("Lucilla", "Jinhsi"))).toEqual({ appKey: "Lucilla", source: "game" });
    expect(emergencyFor({ emergency: "Jinhsi" }, p9, owns("Lucilla", "Jinhsi"))).toEqual({ appKey: "Lucilla", source: "game" });
  });

  it("the player's choice for THIS phase always wins, and none is a choice", () => {
    expect(emergencyFor({ emergency: "Jinhsi", emergencyPhase: 9 }, p9, owns("Lucilla", "Jinhsi"))).toEqual({ appKey: "Jinhsi", source: "player" });
    expect(emergencyFor({ emergency: null, emergencyPhase: 9 }, p9, owns("Lucilla"))).toEqual({ appKey: null, source: "none" });
  });

  it("the agent is not on the account: nobody, unless the player chose for this phase", () => {
    expect(emergencyFor({ emergency: "Jinhsi", emergencyPhase: 8 }, p9, owns("Jinhsi"))).toEqual({ appKey: null, source: "none" });
  });

  it("the data names nobody for sure, or no phase is known: the stored choice stands, as before", () => {
    expect(emergencyFor({ emergency: "Jinhsi", emergencyPhase: 3 }, p8, owns("Jinhsi"))).toEqual({ appKey: "Jinhsi", source: "player" });
    expect(emergencyFor({ emergency: "Jinhsi" }, null, owns("Jinhsi"))).toEqual({ appKey: "Jinhsi", source: "player" });
    expect(emergencyFor({ emergency: null }, null, owns())).toEqual({ appKey: null, source: "none" });
  });

  it("never touches the prefs it is given", () => {
    const prefs = Object.freeze({ emergency: "Jinhsi", emergencyPhase: 8 });
    emergencyFor(prefs, p9 as MatrixPhaseDetail, owns("Lucilla"));
    expect(prefs).toEqual({ emergency: "Jinhsi", emergencyPhase: 8 });
  });
});

describe("emergencyNoteOf — the line beside the picker says nothing about ownership until the account is known", () => {
  const d = decodeMatrixPhase(phase9)!;
  const base = { phase: d, source: "none" as const, chosenFor: null, agent: null, agentName: "Lucilla" };
  it.each([
    ["before the check ends", false, "The game's data names Lucilla for S2 Phase 4."],
    ["once the account is known and does not field the agent", true, "The game's data names Lucilla for S2 Phase 4, who is not on your account."],
  ])("%s", (_, accountKnown, want) => {
    expect(emergencyNoteOf({ ...base, accountKnown })).toBe(want);
  });
  it("the game's agent filled in, and no phase at all, read the same either way", () => {
    expect(emergencyNoteOf({ ...base, source: "game", agent: "Lucilla", accountKnown: true })).toMatch(/^From the game's data/);
    expect(emergencyNoteOf({ ...base, phase: null, accountKnown: false })).toMatch(/^One resonator a phase/);
  });
});

describe("versionFromRules — the version the build knows to be live, from Kuro's stated ends (UTC+8)", () => {
  const ends = { "3.7": { date: "2026-11-12" }, "3.8": { date: "2026-12-22" } };
  // a moment on Kuro's server clock (UTC+8)
  const at = (y: number, mo: number, d: number, h = 12, mi = 0): number => Date.UTC(y, mo - 1, d, h - 8, mi);
  it.each([
    ["inside 3.8's window", ends, at(2026, 12, 7), "3.8"],
    ["on the day 3.7 ended (maintenance day: not yet 3.8)", ends, at(2026, 11, 12, 23, 59), null],
    ["the first minute of the day after", ends, at(2026, 11, 13, 0, 0), "3.8"],
    ["one minute before 3.8's stated end (03:59)", ends, at(2026, 12, 22, 3, 59), "3.8"],
    ["at 3.8's stated end (04:00)", ends, at(2026, 12, 22, 4, 0), null],
    ["one minute after", ends, at(2026, 12, 22, 4, 1), null],
    ["the day after, the next version not in the table", ends, at(2026, 12, 23), null],
    ["a table with a single row", { "3.8": { date: "2026-12-22" } }, at(2026, 12, 7), null],
    ["the row before is not a date", { "3.7": { date: "soon" }, "3.8": { date: "2026-12-22" } }, at(2026, 12, 7), null],
    ["the version's own row is not a date", { "3.7": { date: "2026-11-12" }, "3.8": { date: "2026-13-40" } }, at(2026, 12, 7), null],
    ["a row with no date at all", { "3.7": {}, "3.8": { date: "2026-12-22" } }, at(2026, 12, 7), null],
    ["an empty table", {}, at(2026, 12, 7), null],
    ["no table", null, at(2026, 12, 7), null],
    ["the next chapter follows the last version before it (3.8 → 4.0)", { ...ends, "4.0": { date: "2027-02-02" } }, at(2026, 12, 23, 0, 0), "4.0"],
    ["not yet on 4.0's own maintenance day", { ...ends, "4.0": { date: "2027-02-02" } }, at(2026, 12, 22, 23, 59), null],
    ["a chapter that starts later than its first version says nothing (3.8 → 4.1)", { ...ends, "4.1": { date: "2027-02-02" } }, at(2026, 12, 23), null],
    ["a gap in the versions (3.6 → 3.8) says nothing", { "3.6": { date: "2026-10-01" }, "3.8": { date: "2026-12-22" } }, at(2026, 12, 7), null],
  ] as const)("%s", (_, table, now, want) => {
    expect(versionFromRules(table as Record<string, { date?: unknown }> | null, now)).toBe(want);
  });

  it("statedEndMs: 04:00 UTC+8 of the stated day, NaN for anything else", () => {
    expect(new Date(statedEndMs("2026-12-22")).toISOString()).toBe("2026-12-21T20:00:00.000Z");
    expect(statedEndMs("2026-02-31")).toBeNaN();
    expect(statedEndMs(20261222)).toBeNaN();
  });
});

describe("phaseVersion — the cache wins, the build fills in, a version past its stated end is over", () => {
  const ends = { "3.7": { date: "2026-11-12" }, "3.8": { date: "2026-12-22" } };
  const at = (y: number, mo: number, d: number, h = 12, mi = 0): number => Date.UTC(y, mo - 1, d, h - 8, mi);
  it("no cache: the build's version", () => expect(phaseVersion(null, ends, at(2026, 12, 7))).toBe("3.8"));
  it("a cache wins over the build (it is newer)", () => expect(phaseVersion("3.9", ends, at(2026, 12, 7))).toBe("3.9"));
  it("a cached 3.8 past 3.8's stated end gives nothing: the cycle is over", () => {
    expect(phaseVersion("3.8", ends, at(2026, 12, 22, 3, 59))).toBe("3.8");
    expect(phaseVersion("3.8", ends, at(2026, 12, 22, 4, 0))).toBeNull();
    expect(phaseVersion("3.8", ends, at(2026, 12, 30))).toBeNull();
    // a build that knows the version after it says so, from the day after; the night of the update stays unsaid
    const withNext = { ...ends, "4.0": { date: "2027-02-02" } };
    expect(phaseVersion("3.8", withNext, at(2026, 12, 22, 4, 0))).toBeNull();
    expect(phaseVersion("3.8", withNext, at(2026, 12, 30))).toBe("4.0");
  });
  it("a cached version without a stated end stands", () => expect(phaseVersion("3.9", ends, at(2027, 2, 1))).toBe("3.9"));
});

describe("the feed breaks (second check)", () => {
  const rule = { cycle: "Adversity Vanguard", fromVersion: "3.5", toVersion: "3.8" };
  const list = MATRIX_PHASES.decode(matrixList)!;
  it("Roles a string: the phase still decodes, with no Emergency Agent and no Matrix Buffs (a missing field loses the field)", () => {
    const d = decodeMatrixPhase({ ...(phase9 as Record<string, unknown>), Roles: "Lucilla" });
    expect(d?.emergency ?? null).toBeNull();
    expect(d?.buffs ?? []).toEqual([]);
  });
  it("a tenth phase of a NEW cycle while the rules still name the old one: phase 9 is still the one for 3.8", () => {
    const raw = [...(matrixList as Record<string, unknown>[]), { Season: 10, Name: "S3 Phase 1", CycleName: "S3 Phase 1", SeasonId: 3, SeasonName: "Next Cycle", EndVersion: "4.2", LevelIds: [19, 20], LevelNames: ["Stability Accords", "Singularity Expansion"] }];
    const withTen = MATRIX_PHASES.decode(raw)!;
    expect(withTen.length).toBe(list.length + 1);
    expect(runningMatrixPhase(withTen, rule, "3.8")?.phase.id).toBe(9);
  });
  it("a tenth phase that the feed files under the OLD cycle: more phases than versions, nothing is guessed", () => {
    const raw = [...(matrixList as Record<string, unknown>[]), { Season: 10, Name: "S2 Phase 5", CycleName: "S2 Phase 5", SeasonId: 2, SeasonName: "Adversity Vanguard", EndVersion: "3.8", LevelIds: [19, 20], LevelNames: ["Stability Accords", "Singularity Expansion"] }];
    expect(runningMatrixPhase(MATRIX_PHASES.decode(raw)!, rule, "3.8")).toBeNull();
  });
});
