// @vitest-environment node
// A resonator's name as a filter under every Team Cost, against Riley's real engine (vendor/wuwa_calc, loaded the way
// the CLI loads it). Where the cost's grant goes to one main DPS a name is two builds (costTags.ts); with one of them
// alone his `teamWanted()` listed no team a pure leader leads (David's phone, 2026-12-05: Main DPS Sigrika at
// S6R5 DPS · S2R1 supports, "0 teams").
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { SYNTHETIC_ACCOUNT } from "../engine/__fixtures__/syntheticAccount";
import { rileyHeadless } from "../engine/rileyNode";
import { bareNamesToBuilds, bothCostBuilds, carryCostBuilds, costBuiltOf, costTagsOf } from "./costTags";

/* eslint-disable @typescript-eslint/no-explicit-any */
let S: any;
let M: any;
let teams: [string, any[]][];
let leaders: string[];
beforeAll(async () => {
  const h = await rileyHeadless(SYNTHETIC_ACCOUNT);
  S = h.engine.solver;
  M = h.engine.model;
  teams = Object.entries(M.TEAMS) as [string, any[]][];
  leaders = [...new Set(teams.flatMap(([, ms]) => ms.filter((m) => m.mainDps).map((m) => m.name as string)))].sort();
}, 120_000);
afterEach(() => {
  M.resonatorFilters.clear();
  M.filters.cost = "s0r1";
});

const leads = (ms: any[], name: string): boolean => ms.some((m) => m.name === name && m.mainDps);
/** the page's own order (controller.ts `settleLevelsNow`): bare names to builds, his settle, both cost builds */
function settle(): void {
  bareNamesToBuilds(M, S);
  M.settleLevels();
  bothCostBuilds(M, S);
}
/** the teams his table would solve with `tags` as the only filter under `cost` */
function wanted(cost: string, tags: string[]): string[] {
  M.filters.cost = cost;
  M.resonatorFilters.clear();
  for (const tag of tags) M.resonatorFilters.set(tag, "include");
  settle();
  return teams.filter(([key, ms]) => M.teamWanted(key, ms)).map(([key]) => key).sort();
}
/** a sweep over every leader and cost runs the whole team list a few hundred times: seconds on CI's two cores, past
 *  vitest's 5 s default */
const SWEEP = 120_000;
const grantCosts = (): string[] => (S.TEAM_COSTS as string[]).filter((c) => c !== "mine" && S.grantToOne(c));

describe("a resonator's name as a filter where the cost's grant goes to one main DPS", () => {
  it("lists the teams they lead: the same teams as the cost that lifts everyone to that level", () => {
    // S6R5 DPS · S2R1 supports beside S6R5 all, S6R1 DPS beside S6R5 all: who is on the list does not turn on the rank
    for (const cost of grantCosts().filter((c) => c.startsWith("s6"))) {
      for (const name of leaders) {
        const all = wanted("s6r5", [`${name} (main)`]);
        const got = wanted(cost, [`${name} (main)`]);
        expect(got, `${name} at ${cost}`).toEqual(all);
        expect(got.some((key) => leads(M.TEAMS[key], name)), `${name} leads a team at ${cost}`).toBe(all.some((key) => leads(M.TEAMS[key], name)));
      }
    }
  }, SWEEP);

  it("is two builds for a resonator who leads and supports, one for a resonator who only leads", () => {
    M.filters.cost = "s6r5mdps_s2r1";
    // since his 87afee7 a tag names its role: " (main)" where the resonator leads
    expect(costTagsOf(M, S, "Sigrika")).toEqual(["Sigrika S6R5 (main)"]);
    expect(costTagsOf(M, S, "Phrolova")).toEqual(["Phrolova S2R1", "Phrolova S6R5 (main)"]);
    expect(costTagsOf(M, S, "Phrolova", true)).toEqual(["Phrolova S6R5 (main)"]);
    expect(costTagsOf(M, S, "Phrolova", false)).toEqual(["Phrolova S2R1"]);
    M.filters.cost = "s0r1";
    expect(costTagsOf(M, S, "Sigrika")).toEqual(["Sigrika R1 (main)"]);
    expect(costTagsOf(M, S, "Nobody")).toEqual([]);
  });

  it("mends the one build his own settle, banner click or an older link names", () => {
    for (const cost of grantCosts()) {
      for (const name of leaders) {
        M.filters.cost = cost;
        const his: string = M.costTag(M.memberNamed(name, true));
        expect(wanted(cost, [his]), `${his} at ${cost}`).toEqual(wanted(cost, [`${name} (main)`]));
      }
    }
    // the screenshot: no team, where 49 teams of Sigrika's are in his list (their tag now in their main DPS role, his 87afee7)
    expect(wanted("s6r5mdps_s2r1", ["Sigrika S2R1 (main)"]).filter((key) => leads(M.TEAMS[key], "Sigrika")).length).toBeGreaterThan(0);
  }, SWEEP);

  it("holds under a second settle (a filter that moved on every read would refresh the table for ever)", () => {
    for (const cost of S.TEAM_COSTS as string[]) {
      if (cost === "mine") continue;
      for (const name of leaders) {
        for (const mode of ["include", "exclude"] as const) {
          M.filters.cost = cost;
          M.resonatorFilters.clear();
          M.resonatorFilters.set(name, mode);
          settle();
          const once = [...M.resonatorFilters].join();
          settle();
          expect([...M.resonatorFilters].join(), `${mode} ${name} at ${cost}`).toBe(once);
        }
      }
    }
  }, SWEEP);

  it("leaves a bare name that is itself a build where it is (S0R1 DPS · R0 supports), and a Without hides both builds", () => {
    M.filters.cost = "s0r1mdps";
    M.resonatorFilters.clear();
    M.resonatorFilters.set("Phrolova", "include");
    M.resonatorFilters.set("Phrolova (main)", "include");
    settle();
    expect([...M.resonatorFilters]).toEqual([["Phrolova", "include"], ["Phrolova R1 (main)", "include"]]);
    // the Without chip writes both roles (xm= and xr=): no team of Phrolova's is left, led or supported
    const hidden = (cost: string): string[] => {
      M.filters.cost = cost;
      M.resonatorFilters.clear();
      M.resonatorFilters.set("Phrolova (main)", "exclude");
      M.resonatorFilters.set("Phrolova", "exclude");
      settle();
      return [...M.resonatorFilters.keys()];
    };
    expect(hidden("s6r5mdps_s2r1")).toEqual(["Phrolova S6R5 (main)", "Phrolova S2R1"]);
    expect(hidden("s0r1mdps").sort()).toEqual(["Phrolova", "Phrolova R1 (main)"]);
    expect(teams.filter(([key, ms]) => M.teamWanted(key, ms) && ms.some((m: any) => m.name === "Phrolova"))).toHaveLength(0);
  });

  it("leaves a pick of the player's own, a Without and a compared resonator as set", () => {
    M.filters.cost = "s6r5mdps_s2r1";
    // a Without stays a Without, and is never read as an include
    M.resonatorFilters.clear();
    M.resonatorFilters.set("Phrolova", "exclude");
    settle();
    expect([...M.resonatorFilters.values()].every((mode) => mode === "exclude")).toBe(true);
    // Sequences compared: every level is open, nothing to add
    M.resonatorFilters.clear();
    M.resonatorFilters.set("Phrolova S2R1", "include");
    M.filters.sequences = ["Phrolova"];
    expect(bothCostBuilds(M, S)).toBe(false);
    M.filters.sequences = [];
    // a cost that lifts everyone has one build each
    M.filters.cost = "s6r5";
    M.resonatorFilters.clear();
    M.resonatorFilters.set("Phrolova S6R5", "include");
    expect(bothCostBuilds(M, S)).toBe(false);
  });
});

describe("a tier picked in the account bar carries each cost build to the new tier's, role for role", () => {
  /** the account bar's tier change (controller.ts `applyHashSettled`): the old tier's roles, the cost, the carry, the settle */
  function switchTier(to: string): string[] {
    const built = costBuiltOf(M, S);
    M.filters.cost = to;
    carryCostBuilds(M, S, built);
    settle();
    return [...M.resonatorFilters].map(([tag, mode]) => `${mode === "exclude" ? "x " : ""}${tag}`);
  }
  const start = (cost: string, tags: [string, "include" | "exclude"][]): void => {
    M.filters.cost = cost;
    M.resonatorFilters.clear();
    for (const [tag, mode] of tags) M.resonatorFilters.set(tag, mode);
    settle();
  };

  it("one build becomes two and two become one", () => {
    // his 87afee7: each role is its own tag, so "two builds" are their two roles, and each is carried in its role
    start("s0r1", [["Phrolova", "include"], ["Phrolova (main)", "include"], ["Sigrika (main)", "include"]]);
    expect(switchTier("s6r5mdps_s2r1")).toEqual(["Phrolova S2R1", "Phrolova S6R5 (main)", "Sigrika S6R5 (main)"]);
    expect(switchTier("s6r5mdps")).toEqual(["Phrolova R1", "Phrolova S6R5 (main)", "Sigrika S6R5 (main)"]);
    expect(switchTier("s2r1mdps")).toEqual(["Phrolova R1", "Phrolova S2R1 (main)", "Sigrika S2R1 (main)"]);
    expect(switchTier("s6r5")).toEqual(["Phrolova S6R5", "Phrolova S6R5 (main)", "Sigrika S6R5 (main)"]);
    expect(switchTier("s0r1")).toEqual(["Phrolova R1", "Phrolova R1 (main)", "Sigrika R1 (main)"]);
  });

  it("keeps a Without on one build to that role: her supported teams hidden, her led teams still listed", () => {
    // his row menu, "Hide Phrolova S2R1"
    start("s6r5mdps_s2r1", [["Phrolova S2R1", "exclude"]]);
    const led = (): number => teams.filter(([key, ms]) => M.teamWanted(key, ms) && leads(ms, "Phrolova")).length;
    const before = led();
    expect(before).toBeGreaterThan(0);
    expect(switchTier("s6r5mdps")).toEqual(["x Phrolova R1"]);
    expect(led()).toBe(before);
  });

  it("keeps one build shown and the other hidden as that, in session and from the address", () => {
    start("s2r1mdps", [["Phrolova S2R1 (main)", "exclude"], ["Phrolova R1", "include"]]);
    const supported = teams.filter(([key, ms]) => M.teamWanted(key, ms)).length;
    expect(teams.some(([key, ms]) => M.teamWanted(key, ms) && leads(ms, "Phrolova"))).toBe(false);
    expect(switchTier("s6r1mdps")).toEqual(["x Phrolova S6R1 (main)", "Phrolova R1"]);
    expect(teams.filter(([key, ms]) => M.teamWanted(key, ms)).length).toBe(supported);
    expect(teams.some(([key, ms]) => M.teamWanted(key, ms) && leads(ms, "Phrolova"))).toBe(false);
  });

  it("leaves a pick that was no cost build as written", () => {
    start("s6r5", [["Sigrika S6R5 (main)", "include"]]);
    M.resonatorFilters.set("Phrolova S6 Cosmic Ripples R3 (main)", "include");
    const built = costBuiltOf(M, S);
    expect([...built.keys()]).toEqual(["Sigrika S6R5 (main)"]);
    M.filters.cost = "s6r5mdps_s2r1";
    carryCostBuilds(M, S, built);
    expect([...M.resonatorFilters.keys()]).toEqual(["Sigrika S6R5 (main)", "Phrolova S6 Cosmic Ripples R3 (main)"]);
  });

  it("names every loadout's build where a resonator has two (the Rovers lead on one and support on another)", () => {
    for (const name of ["Electro Rover", "Havoc Rover"]) {
      for (const cost of ["s0r1", "s6r5"]) {
        M.filters.cost = cost;
        const tags = costTagsOf(M, S, name);
        const run = new Set(teams.filter(([, ms]) => ms.every((m) => S.hasBuild(m, M.filters))).flatMap(([, ms]) => ms.filter((m) => m.name === name).map((m) => M.costTag(m) as string)));
        expect(new Set(tags), `${name} at ${cost}`).toEqual(run);
        expect(tags.length, `${name} at ${cost}`).toBeGreaterThan(1);
      }
    }
  });

  it("adds no row beside the builds: two cost builds of one resonator are not read as a rank to show", () => {
    for (const [cost, name] of [["s6r5mdps_s2r1", "Phrolova"], ["s0r1", "Electro Rover"], ["s6r5mdps_s2r1", "Electro Rover"]] as const) {
      start(cost, [[name, "include"], [`${name} (main)`, "include"]]);
      expect(M.resonatorFilters.size, `${name} at ${cost}`).toBeGreaterThan(1);
      const before = (M.filters.scoped as unknown[]).length;
      M.syncTagShows();
      expect((M.filters.scoped as unknown[]).length, `${name} at ${cost}`).toBe(before);
    }
  });
});
