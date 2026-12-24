// Wuthering Tools+ Echo Lab — the "Farm next" tab's view model: the order the rows stand in, the character filter and
// the words for a target. Only echoLabFarm.cy.ts reached these before (the critic's item 18).
import { describe, expect, it } from "vitest";
import type { FarmRow } from "./farmNext";
import { blockedText, farmCharacters, filterFarmRows, gainOf, levellingWaveplates, littleLeft, littleLeftText, namesText, sortFarmRows, speciesText, targetMainText, targetSetText, triesText, withTeamResult } from "./farmView";

type Sortable = Pick<FarmRow, "key" | "expectedGain" | "team">;
const team = (expectedGain: number) => ({ expectedGain }) as FarmRow["team"];
const row = (key: string, expectedGain: number, teamGain?: number): Sortable => ({ key, expectedGain, team: teamGain == null ? null : team(teamGain) });
const keys = (rows: readonly Sortable[]): string[] => rows.map((r) => r.key);

describe("sortFarmRows", () => {
  const rows = [row("own-only-big", 0.2), row("team-low", 0.01, 0.001), row("team-high", 0.02, 0.05), row("own-only-small", 0.03)];

  it("by team: rows with a team figure first, best first, then the rest by own gain", () => {
    expect(keys(sortFarmRows(rows))).toEqual(["team-high", "team-low", "own-only-big", "own-only-small"]);
    expect(keys(sortFarmRows(rows, "team"))).toEqual(keys(sortFarmRows(rows)));
  });

  it("by own: every row by its own gain, whatever its team figure says", () => {
    expect(keys(sortFarmRows(rows, "own"))).toEqual(["own-only-big", "own-only-small", "team-high", "team-low"]);
  });

  it("a team tie falls back to own gain, and an exact tie to the key, so the order never jitters", () => {
    expect(keys(sortFarmRows([row("a", 0.01, 0.05), row("b", 0.02, 0.05)]))).toEqual(["b", "a"]);
    expect(keys(sortFarmRows([row("z", 0.01), row("a", 0.01), row("m", 0.01)]))).toEqual(["a", "m", "z"]);
    expect(keys(sortFarmRows([row("z", 0.01), row("a", 0.01)], "own"))).toEqual(["a", "z"]);
  });

  it("leaves the list it was given alone", () => {
    const given = [row("low", 0.01), row("high", 0.02)];
    sortFarmRows(given);
    expect(keys(given)).toEqual(["low", "high"]);
  });
});

it("gainOf: the team's gain where it is worked out, a zero included, else the own one", () => {
  expect(gainOf(row("a", 0.04, 0))).toBe(0);
  expect(gainOf(row("a", 0.04))).toBe(0.04);
  expect(gainOf(row("a", 0.04, 0.01), "own")).toBe(0.04);
});

describe("little left to gain", () => {
  const of = (characterId: string, slot: number, expectedGain: number, teamGain?: number) => ({ ...row(`${characterId}|${slot}`, expectedGain, teamGain), characterId });

  it("a build with one good slot is not in it; the rest, the most left first", () => {
    const rows = [of("Brant", 0, 0.001), of("Brant", 1, 0.0072), of("Zani", 0, 0.0011), of("Lynae", 0, 0.004), of("Lynae", 1, 0.0002)];
    expect(littleLeft(rows).map((r) => r.key)).toEqual(["Lynae|0", "Zani|0"]);
    expect(littleLeft([of("Edge", 0, 0.005)])).toEqual([]);
  });

  it("a support counts by the team where that is worked out; a slot still pending counts by its own gain, not as nothing", () => {
    expect(littleLeft([of("Verina", 0, 0.04, 0.0001)]).map((r) => r.key)).toEqual(["Verina|0"]);
    expect(littleLeft([of("Verina", 0, 0.04, 0.0001)], "own")).toEqual([]);
    expect(littleLeft([of("Verina", 0, 0.04, 0.0001), of("Verina", 1, 0.03)])).toEqual([]);
  });

  it("a build is spoken for by the row the list shows first: not by a pending slot's own gain over a team figure", () => {
    const lupa = [of("Lupa", 1, 0.0015), of("Lupa", 4, 0.0201, 0.0014)];
    expect(littleLeft(lupa).map((r) => r.key)).toEqual(["Lupa|4"]);
    // a team figure of nothing does not speak for the build while another slot still adds something
    expect(littleLeft([of("Lupa", 1, 0.0015), of("Lupa", 4, 0.0201, 0)]).map((r) => r.key)).toEqual(["Lupa|1"]);
  });

  it("levelling until one wins: the three sums worked by hand (1 in 2, in 4, in 10)", () => {
    expect(Math.round(levellingWaveplates(2))).toBe(443);
    expect(Math.round(levellingWaveplates(4))).toBe(620);
    expect(Math.round(levellingWaveplates(10))).toBe(1151);
  });

  it("says it in one sentence", () => {
    const text = (expectedGain: number, pBeat: number, team: FarmRow["team"] = null) => littleLeftText({ expectedGain, pBeat, team }, "Galbrena");
    expect(text(0.0008, 0.1)).toBe("Galbrena: the best new echo adds 0.08% a try and beats the one worn about 1 time in 10. Levelling alone, failed tries fed back, takes about 1,150 Waveplates until one does.");
    expect(text(0.04, 0.5, { expectedGain: 0.001, pGain: 0.25 } as FarmRow["team"])).toBe("Galbrena: the best new echo adds 0.10% a try to the team and lifts it about 1 time in 4. Levelling alone, failed tries fed back, takes about 620 Waveplates until one does.");
    expect(text(0.004, 0.97)).toBe("Galbrena: the best new echo adds 0.40% a try and beats the one worn most of the time.");
    expect(text(0, 0)).toBe("Galbrena: no new echo we tried adds anything.");
    expect(text(0.00001, 0.001)).toContain("under 0.01%");
  });
});

describe("withTeamResult", () => {
  const pending = { key: "k", team: null, teamNote: null, teamPending: true } as unknown as FarmRow;

  it("fills a pending row in, and it stops being pending", () => {
    const filled = withTeamResult(pending, { team: team(0.03), teamNote: "on her best team" });
    expect(filled).toMatchObject({ team: { expectedGain: 0.03 }, teamNote: "on her best team", teamPending: false });
    expect(pending.teamPending).toBe(true);
  });

  it("a figure the first pass already has stays; so does a row with no answer yet", () => {
    const done = { ...pending, team: team(0.01), teamPending: false } as FarmRow;
    expect(withTeamResult(done, { team: team(0.9), teamNote: null })).toBe(done);
    expect(withTeamResult(pending, null)).toBe(pending);
    expect(withTeamResult(pending, undefined)).toBe(pending);
  });
});

describe("the character filter", () => {
  const rows = [
    { characterId: "Zani", name: "Zani" },
    { characterId: "Aemeath", name: "Aemeath" },
    { characterId: "Zani", name: "Zani" },
  ];

  it("'all' keeps every row in a new list, a name only that character's", () => {
    const all = filterFarmRows(rows, "all");
    expect(all).toEqual(rows);
    expect(all).not.toBe(rows);
    expect(filterFarmRows(rows, "Zani")).toHaveLength(2);
    expect(filterFarmRows(rows, "Nobody")).toEqual([]);
  });

  it("lists each character once, by name, with its row count", () => {
    expect(farmCharacters(rows, (id) => id)).toEqual([
      { id: "Aemeath", name: "Aemeath", count: 1 },
      { id: "Zani", name: "Zani", count: 2 },
    ]);
  });

  it("sorts by the name shown, and falls back to the row's own name", () => {
    const named = farmCharacters(rows, (id) => (id === "Zani" ? "A Zani" : ""));
    expect(named.map((c) => c.name)).toEqual(["A Zani", "Aemeath"]);
  });
});

describe("the words", () => {
  it("names a target's cost and main stat", () => {
    expect(targetMainText({ cost: 3, main: "Spectro" } as Parameters<typeof targetMainText>[0])).toMatch(/^Cost 3 · /);
  });

  it("says which Sonata, and what the farmed echo adds to it", () => {
    const set = "EternalRadiance";
    expect(targetSetText({ set, anySet: true, adds: [] })).toBe("Any Sonata: this slot is not part of a set bonus");
    const plain = targetSetText({ set, anySet: false, adds: [] });
    expect(plain.length).toBeGreaterThan(0);
    expect(targetSetText({ set, anySet: false, adds: ["Eternal Radiance 5 Set"] })).toBe(`${plain}: completes the 5-piece`);
    expect(targetSetText({ set, anySet: false, adds: ["Eternal Radiance 2 Set", "Eternal Radiance 5 Set"] })).toBe(`${plain}: completes the 2-piece and completes the 5-piece`);
    expect(targetSetText({ set, anySet: false, adds: ["a bonus with no count"] })).toBe(`${plain}: adds a bonus with no count`);
  });

  it("lists the echoes to farm, a few by name and the rest as a count", () => {
    expect(speciesText([])).toBe("");
    expect(speciesText(["Diurnus Knight"])).toBe("Diurnus Knight");
    expect(speciesText(["Diurnus Knight", "Lumiscale Construct"])).toBe("Diurnus Knight or Lumiscale Construct");
    expect(speciesText(["A", "B", "C"])).toBe("A, B or C");
    expect(speciesText(["A", "B", "C", "D", "E"])).toBe("A, B, C or 2 more");
    expect(speciesText(["A", "B", "C"], 2)).toBe("A, B or 1 more");
  });

  it("names a few resonators and counts the rest", () => {
    expect(namesText([])).toBe("");
    expect(namesText(["Brant"])).toBe("Brant");
    expect(namesText(["Brant", "Zani"])).toBe("Brant and Zani");
    expect(namesText(["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more");
  });

  it("says why the swap rules close an alternative, and nothing for an open one", () => {
    expect(blockedText({ blocked: "er" })).toBe("would cost more Energy Regen than one roll");
    expect(blockedText({ blocked: "heal" })).toBe("would lower the build's Healing Bonus");
    expect(blockedText({ blocked: "set" })).toBe("would break a set bonus");
    expect(blockedText({ blocked: null })).toBeNull();
  });

  it("puts a number of tries in words, down to the two that need none", () => {
    expect(triesText(null)).toBe("no try beats it");
    expect(triesText(1)).toBe("every try does");
    expect(triesText(1.005)).toBe("every try does");
    expect(triesText(1.04)).toBe("almost every try does");
    expect(triesText(3.84)).toBe("about 3.8 tries for one that does");
    expect(triesText(12.4)).toBe("about 12 tries for one that does");
  });
});
