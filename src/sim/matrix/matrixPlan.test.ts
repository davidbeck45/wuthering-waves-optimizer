// @vitest-environment node
// The Endstate Matrix plan's rules, on hand-made teams (a brute-force packing: every case small enough to check by
// eye), then Riley's own packing against that brute force on random rosters: the plan is only as exact as he is.
import { beforeAll, describe, expect, it } from "vitest";
import type { MineSolve } from "../engine/rileyRun";
import { nodePacker } from "./matrixCli";
import { brutePack, costOfChoices, hasChoices, matrixTeamsOf, planMatrix, teamIdOf, vigorOf, vigorPool, type MatrixTeam, type Packer, type PlanOptions, type RosterEntry } from "./matrixPlan";
import { scoreOfDpr } from "./matrixScore";

const team = (names: string[], dpr: number, extra: Partial<MatrixTeam> = {}): MatrixTeam => ({
  id: teamIdOf(names),
  teamKey: `t${Math.abs(names.join("").length * 7 + dpr) % 997}`,
  rowKey: "row",
  names,
  appKeys: names,
  dpr,
  dps: dpr / 30,
  members: names.map((name, i) => ({ name, appKey: name, mainDps: i === 2, sequence: 0, weapon: "W", refinement: 1, weaponApproximated: false, matrix: false, ownEchoes: true, share: 1 / 3 })),
  ...extra,
});
const roster = (names: string[], two: string[] = []): RosterEntry[] => names.map((name) => ({ name, appKey: name, vigor: two.includes(name) ? 2 : 1 }));
const ids = (p: { teams: MatrixTeam[] }): string[] => p.teams.map((t) => t.id);

/** every pool within its Vigor, the total the teams' sum */
function expectLegal(plan: ReturnType<typeof planMatrix>, people: RosterEntry[], options: PlanOptions = {}): void {
  const cap = vigorOf(people, options.emergency);
  const used = new Map<string, number>();
  for (const t of plan.teams) for (const k of t.appKeys) used.set(vigorPool(k), (used.get(vigorPool(k)) ?? 0) + 1);
  for (const [pool, n] of used) expect(n, `${pool} fielded ${n} times`).toBeLessThanOrEqual(cap.get(pool) ?? 1);
  expect(plan.total).toBe(plan.teams.reduce((s, t) => s + Math.floor(t.dpr), 0));
  expect(plan.score).toBe(scoreOfDpr(plan.total));
  expect(plan.vigor.used).toBe(plan.teams.length * 3);
  if (options.maxTeams) expect(plan.teams.length).toBeLessThanOrEqual(options.maxTeams);
  for (const t of plan.teams) {
    expect(options.banned ?? []).not.toContain(t.id);
    for (const k of t.appKeys) expect(options.exclude ?? []).not.toContain(k);
  }
  expect(new Set(ids(plan)).size).toBe(plan.teams.length);
}

describe("the candidates", () => {
  const solve = (teamKey: string, names: string[], dpr: number, total = dpr / 30, over: Partial<MineSolve> = {}): MineSolve => ({
    teamKey,
    names,
    appKeys: names,
    status: "ok",
    fieldable: true,
    best: {
      rowKey: `${teamKey}-row`,
      picks: [],
      total,
      bySlot: {},
      seconds: 120,
      dpr,
      members: names.map((name, i) => ({ name, appKey: name, mainDps: i === 2, owned: true, sequence: i, weapon: "W", refinement: 1, weaponApproximated: i === 0, matrix: i === 2, echo: "", sets: [], mainEcho: "", mainStats: "", spread: "", subs: i === 1 ? "standard" : "mine", erRolls: null, maxEnergy: 0, minEr: 0, minCritRate: 0, dps: total / 3, share: 1 / 3, pick: { weapon: 0, echo: 0, mainstat: 0, sequence: 0, refine: 1, matrix: false, highSubs: false, mySubs: true } })),
    },
    ...over,
  });

  it("one team a trio: its best variant by Avg DPR, whoever sits where", () => {
    const teams = matrixTeamsOf([solve("t1", ["A", "B", "C"], 100), solve("t2", ["C", "A", "B"], 140), solve("t3", ["A", "B", "D"], 120)]);
    expect(teams.map((t) => [t.id, t.teamKey, t.dpr])).toEqual([
      ["A+B+C", "t2", 140],
      ["A+B+D", "t3", 120],
    ]);
    expect(teams[0]!.names).toEqual(["C", "A", "B"]);
    expect(teams[0]!.members[2]).toMatchObject({ name: "B", mainDps: true, matrix: true, sequence: 2 });
    expect(teams[0]!.members[0]!.weaponApproximated).toBe(true);
    // a member the account has no build of ran his standard spread: the plan says so
    expect(teams[0]!.members.map((m) => m.ownEchoes)).toEqual([true, false, true]);
  });

  it("equal DPR: the higher DPS, then his earlier key (t9 before t10)", () => {
    expect(matrixTeamsOf([solve("t10", ["A", "B", "C"], 100, 3), solve("t9", ["A", "B", "C"], 100, 3)])[0]!.teamKey).toBe("t9");
    expect(matrixTeamsOf([solve("t9", ["A", "B", "C"], 100, 3), solve("t10", ["A", "B", "C"], 100, 4)])[0]!.teamKey).toBe("t10");
  });

  it("no candidate: a skipped team, one the account cannot field, a figure of 0 or none, a team of two", () => {
    const skipped: MineSolve = { teamKey: "t4", names: ["A", "B", "E"], appKeys: ["A", "B", "E"], status: "skipped", reason: "noBuild", fieldable: true, best: null };
    const noDpr = solve("t7", ["A", "E", "F"], 0);
    delete (noDpr.best as { dpr?: number }).dpr;
    expect(matrixTeamsOf([skipped, solve("t5", ["A", "B", "F"], 90, 3, { fieldable: false }), solve("t6", ["A", "B", "G"], 0), noDpr, solve("t8", ["A", "B"], 50)])).toEqual([]);
  });

  it("a fractional figure is floored: the packing adds whole numbers", () => {
    expect(matrixTeamsOf([solve("t1", ["A", "B", "C"], 100.9)])[0]!.dpr).toBe(100);
  });
});

describe("Vigor", () => {
  it("one each, two where the roster says so, one more for the Emergency Agent", () => {
    const people = roster(["A", "B", "Heal"], ["Heal"]);
    expect([...vigorOf(people, null)]).toEqual([["A", 1], ["B", 1], ["Heal", 2]]);
    expect(vigorOf(people, "A").get("A")).toBe(2);
    expect(vigorOf(people, "Heal").get("Heal")).toBe(3);
    // someone the roster does not list still gets the extra point on top of one
    expect(vigorOf(people, "Z").get("Z")).toBe(2);
  });

  it("the Rover's forms are one resonator", () => {
    expect(vigorPool("RoverAeroFemale")).toBe("Rover");
    expect(vigorPool("RoverHavocMale")).toBe("Rover");
    expect(vigorPool("Aemeath")).toBe("Aemeath");
    const people = roster(["RoverAeroFemale", "RoverHavocFemale", "A"]);
    expect([...vigorOf(people, "RoverHavocFemale")]).toEqual([["Rover", 2], ["A", 1]]);
  });
});

describe("the plan (brute-force packing)", () => {
  const people = roster(["A", "B", "C", "D", "E", "F", "Heal"], ["Heal"]);
  const teams = [team(["A", "B", "C"], 100), team(["A", "D", "E"], 70), team(["B", "C", "F"], 60), team(["Heal", "D", "E"], 50), team(["Heal", "B", "F"], 45), team(["Heal", "A", "F"], 30)];

  it("the most damage, not the strongest team first: two teams beat one", () => {
    const plan = planMatrix(teams, people, brutePack);
    // A+B+C (100) leaves Heal+D+E (50) = 150; A+D+E (70) + B+C+F (60) = 130; with Heal twice: 100 + 50 = 150 is the best
    expect(ids(plan)).toEqual(["A+B+C", "D+E+Heal"]);
    expect(plan.total).toBe(150);
    expectLegal(plan, people);
    const split = planMatrix([team(["A", "B", "C"], 100), team(["A", "D", "E"], 70), team(["B", "C", "F"], 60)], people, brutePack);
    expect(ids(split)).toEqual(["A+D+E", "B+C+F"]);
    expect(split.total).toBe(130);
  });

  it("a two-Vigor resonator stands in two teams, never three", () => {
    const three = [team(["Heal", "A", "B"], 50), team(["Heal", "C", "D"], 40), team(["Heal", "E", "F"], 30)];
    const plan = planMatrix(three, people, brutePack);
    expect(ids(plan)).toEqual(["A+B+Heal", "C+D+Heal"]);
    expect(planMatrix(three, people, brutePack, { emergency: "Heal" }).teams).toHaveLength(3);
  });

  it("the Emergency Agent's extra point opens a second team", () => {
    const two = [team(["A", "B", "C"], 100), team(["A", "D", "E"], 70)];
    expect(ids(planMatrix(two, people, brutePack))).toEqual(["A+B+C"]);
    const plan = planMatrix(two, people, brutePack, { emergency: "A" });
    expect(ids(plan)).toEqual(["A+B+C", "A+D+E"]);
    expect(plan.vigor.of).toBe(people.length + 1 + 1);
    expectLegal(plan, people, { emergency: "A" });
  });

  it("one Rover form at a time, two with the extra point", () => {
    const rovers = roster(["RoverAeroFemale", "RoverHavocFemale", "A", "B", "C", "D"]);
    const two = [team(["RoverAeroFemale", "A", "B"], 50), team(["RoverHavocFemale", "C", "D"], 40)];
    const plan = planMatrix(two, rovers, brutePack);
    expect(ids(plan)).toEqual(["A+B+RoverAeroFemale"]);
    expect(plan.vigor.of).toBe(5);
    expect(planMatrix(two, rovers, brutePack, { emergency: "RoverHavocFemale" }).teams).toHaveLength(2);
  });

  it("a team limit keeps the strongest that fit together (Stability Accords: three)", () => {
    const plan = planMatrix(teams, people, brutePack, { maxTeams: 1 });
    expect(ids(plan)).toEqual(["A+B+C"]);
    expect(plan.maxTeams).toBe(1);
    expect(plan.bench.every((b) => b.reason === "limit")).toBe(true);
    expectLegal(planMatrix(teams, people, brutePack, { maxTeams: 2 }), people, { maxTeams: 2 });
    expect(planMatrix(teams, people, brutePack, { maxTeams: 0 }).maxTeams).toBeNull();
  });

  it("a pinned team is fielded, and the rest is planned around it", () => {
    const plan = planMatrix(teams, people, brutePack, { pinned: ["A+D+E"] });
    expect(ids(plan)).toEqual(["A+D+E", "B+C+F"]);
    expect(plan.teams.map((t) => t.pinned)).toEqual([true, false]);
    expect(plan.droppedPins).toEqual([]);
    expectLegal(plan, people);
    expect(costOfChoices(planMatrix(teams, people, brutePack), plan)).toEqual({ dpr: 20, share: 20 / 150 });
  });

  it("pins that cannot stand together: the earlier one stays, the later is named", () => {
    const plan = planMatrix(teams, people, brutePack, { pinned: ["A+D+E", "A+B+C", "nobody"] });
    expect(ids(plan)).toContain("A+D+E");
    expect(ids(plan)).not.toContain("A+B+C");
    expect(plan.droppedPins).toEqual(["A+B+C", "nobody"]);
  });

  it("a pin is dropped when its team is ruled out, a member is left out, or the limit is full", () => {
    expect(planMatrix(teams, people, brutePack, { pinned: ["A+D+E"], banned: ["A+D+E"] }).droppedPins).toEqual(["A+D+E"]);
    expect(planMatrix(teams, people, brutePack, { pinned: ["A+D+E"], exclude: ["D"] }).droppedPins).toEqual(["A+D+E"]);
    const limited = planMatrix(teams, people, brutePack, { pinned: ["B+C+F", "A+D+E"], maxTeams: 1 });
    expect(ids(limited)).toEqual(["B+C+F"]);
    expect(limited.droppedPins).toEqual(["A+D+E"]);
  });

  it("pins fill the limit: nothing is packed beside them", () => {
    const plan = planMatrix(teams, people, brutePack, { pinned: ["A+D+E"], maxTeams: 1 });
    expect(ids(plan)).toEqual(["A+D+E"]);
  });

  it("a ruled-out team is never fielded", () => {
    const plan = planMatrix(teams, people, brutePack, { banned: ["A+B+C"] });
    expect(ids(plan)).not.toContain("A+B+C");
    expect(plan.total).toBe(130);
    expectLegal(plan, people, { banned: ["A+B+C"] });
  });

  it("someone left out is in no team, and the plan says what having them back would add", () => {
    const plan = planMatrix(teams, people, brutePack, { exclude: ["C"] });
    expect(plan.teams.flatMap((t) => t.appKeys)).not.toContain("C");
    // without C: A+D+E 70 + Heal+B+F 45 = 115; with C the best is 150
    expect(plan.total).toBe(115);
    expect(plan.excludedCost).toEqual({ C: 35 });
    expect(plan.bench.find((b) => b.appKey === "C")).toMatchObject({ reason: "excluded", vigor: 1, used: 0 });
    expectLegal(plan, people, { exclude: ["C"] });
  });

  it("what each fielded resonator is worth: the total lost without them", () => {
    const plan = planMatrix(teams, people, brutePack);
    // without A: B+C+F 60 + Heal+D+E 50 = 110 → A is worth 40; without Heal: A+D+E 70 + B+C+F 60 = 130 → 20
    expect(plan.worth.A).toBe(40);
    expect(plan.worth.Heal).toBe(20);
    expect(plan.worth.F).toBeUndefined();
  });

  it("the bench: Vigor left and why", () => {
    const more = [...people, { name: "Loner", appKey: "Loner", vigor: 1 as const }];
    const plan = planMatrix(teams, more, brutePack);
    expect(plan.bench.map((b) => [b.appKey, b.vigor - b.used, b.reason])).toEqual([
      ["F", 1, "spent"],
      ["Heal", 1, "spent"],
      ["Loner", 1, "noTeam"],
    ]);
    expect(plan.vigor).toEqual({ used: 6, of: 9 });
  });

  it("no teams, no plan", () => {
    const plan = planMatrix([], people, brutePack);
    expect(plan.teams).toEqual([]);
    expect(plan.total).toBe(0);
    expect(plan.score).toBe(0);
    expect(plan.bench).toHaveLength(people.length);
    expect(plan.bench.every((b) => b.reason === "noTeam")).toBe(true);
  });

  it("choices are pins, bans and people left out: not the phase's facts", () => {
    expect(hasChoices({ emergency: "A", maxTeams: 3 })).toBe(false);
    expect(hasChoices({ exclude: ["A"] })).toBe(true);
    expect(hasChoices({ pinned: ["x"] })).toBe(true);
    expect(hasChoices({ banned: ["x"] })).toBe(true);
    expect(costOfChoices({ total: 0 }, { total: 0 })).toEqual({ dpr: 0, share: 0 });
  });
});

describe("Riley's packing is exact (against the brute force)", () => {
  let riley: Packer;
  beforeAll(async () => {
    riley = await nodePacker();
  });

  /** a small deterministic generator, so a failure names its seed */
  const rng = (seed: number) => (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  function world(seed: number): { teams: MatrixTeam[]; people: RosterEntry[] } {
    const r = rng(seed);
    const count = 7 + Math.floor(r() * 6);
    const names = Array.from({ length: count }, (_, i) => (i === 0 ? "RoverAeroFemale" : i === 1 ? "RoverHavocFemale" : `R${i}`));
    const people = names.map((name) => ({ name, appKey: name, vigor: (r() < 0.25 && !/^Rover/.test(name) ? 2 : 1) as 1 | 2 }));
    const seen = new Set<string>();
    const teams: MatrixTeam[] = [];
    const want = 6 + Math.floor(r() * 12);
    for (let tries = 0; teams.length < want && tries < 400; tries++) {
      const pick = [...names].sort(() => r() - 0.5).slice(0, 3);
      if (pick.filter((n) => /^Rover/.test(n)).length > 1 || seen.has(teamIdOf(pick))) continue;
      seen.add(teamIdOf(pick));
      teams.push(team(pick, 1 + Math.floor(r() * 1000)));
    }
    return { teams, people };
  }

  it("the same total on 300 random rosters, every plan legal", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { teams, people } = world(seed);
      const a = planMatrix(teams, people, riley);
      const b = planMatrix(teams, people, brutePack);
      expect(a.total, `seed ${seed}`).toBe(b.total);
      expectLegal(a, people);
    }
  });

  it("the same under an Emergency Agent, a limit, pins, bans and people left out", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { teams, people } = world(seed + 1000);
      const r = rng(seed * 31);
      const options: PlanOptions = {
        emergency: r() < 0.5 ? people[Math.floor(r() * people.length)]!.appKey : null,
        maxTeams: r() < 0.4 ? 1 + Math.floor(r() * 3) : null,
        pinned: r() < 0.5 ? [teams[Math.floor(r() * teams.length)]!.id] : [],
        banned: r() < 0.5 ? [teams[Math.floor(r() * teams.length)]!.id] : [],
        exclude: r() < 0.5 ? [people[Math.floor(r() * people.length)]!.appKey] : [],
      };
      const a = planMatrix(teams, people, riley, options);
      const b = planMatrix(teams, people, brutePack, options);
      expect(a.total, `seed ${seed + 1000} ${JSON.stringify(options)}`).toBe(b.total);
      expect(a.droppedPins).toEqual(b.droppedPins);
      expect(a.worth, `worth, seed ${seed + 1000}`).toEqual(b.worth);
      expect(a.excludedCost, `left out, seed ${seed + 1000}`).toEqual(b.excludedCost);
      expectLegal(a, people, options);
    }
  });

  it("a choice never makes the plan better than the best one", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { teams, people } = world(seed + 5000);
      const best = planMatrix(teams, people, riley);
      for (const options of [{ banned: [best.teams[0]?.id ?? "x"] }, { exclude: [people[2]!.appKey] }, { pinned: [teams[teams.length - 1]!.id] }, { maxTeams: 2 }]) {
        expect(planMatrix(teams, people, riley, options).total, `seed ${seed + 5000}`).toBeLessThanOrEqual(best.total);
      }
      // and an Emergency Agent never makes it worse
      expect(planMatrix(teams, people, riley, { emergency: people[3]!.appKey }).total).toBeGreaterThanOrEqual(best.total);
    }
  });
});
