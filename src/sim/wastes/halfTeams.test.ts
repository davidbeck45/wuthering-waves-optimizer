// Wuthering Tools+ — /wastes: which of the player's teams a half gets, and the claim it rests on (an enemy resists its
// own attribute most), checked against the app's enemy list for every enemy both captured seasons name.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import enemies from "../../enemies";
import type { TeamRank } from "../myRankings/rankRoster";
import { leadStage, resistedMost, teamsForHalf, withCues, type OwnTeam } from "./halfTeams";
import { ownTeamsOf } from "./useOwnTeams";
import { decodeWastesSeason, type WastesEnemy } from "./wastesData";

const season = (n: number) => decodeWastesSeason(JSON.parse(readFileSync(`src/sim/wastes/__fixtures__/season${n}.json`, "utf8")), n)!;
const enemy = (name: string, attribute: string, count = 1): WastesEnemy => ({ name, attribute, count, icon: null }) as unknown as WastesEnemy;
const team = (id: string, element: string): OwnTeam => ({ id, name: id, members: ["Aemeath", "Lynae", "Mornye"], element });

describe("an enemy resists its own attribute most", () => {
  it("holds in the app's enemy list for every enemy Seasons 24 and 25 name, Physical ones aside", () => {
    const list = Object.values(enemies);
    const named = [24, 25].flatMap((n) => season(n).groups.flatMap((g) => g.stages.flatMap((s) => s.halves.flatMap((h) => h.enemies))));
    expect(named.length).toBeGreaterThan(60);
    for (const e of named) {
      const row = list.find((x) => x.name.toLowerCase() === e.name.toLowerCase());
      expect(row, e.name).toBeTruthy();
      const res = Object.entries(row!.resist) as Array<[string, number]>;
      const own = row!.resist[e.attribute as keyof NonNullable<typeof row>["resist"]]!;
      const others = res.filter(([k]) => k !== e.attribute).map(([, v]) => v);
      if (e.attribute === "Physical") expect(own, e.name).toBe(Math.max(...others));
      else expect(own, e.name).toBeGreaterThan(Math.max(...others));
    }
  });
});

describe("teamsForHalf", () => {
  const teams = [team("a", "Havoc"), team("b", "Glacio"), team("c", "Fusion"), team("d", "Aero"), team("e", "Electro")];
  it("leaves out the teams whose main DPS deals what is listed most, keeps the order, three at most", () => {
    expect(teamsForHalf(teams, [enemy("x", "Havoc", 3), enemy("y", "Glacio")]).map((t) => t.id)).toEqual(["b", "c", "d"]);
  });
  it("leaves out both attributes of a tie", () => {
    const half = [enemy("x", "Havoc", 2), enemy("y", "Glacio", 2), enemy("z", "Aero")];
    expect(resistedMost(half).sort()).toEqual(["Glacio", "Havoc"]);
    expect(teamsForHalf(teams, half).map((t) => t.id)).toEqual(["c", "d", "e"]);
  });
  it("leaves nobody out where Physical, or an attribute the page does not know, is listed most", () => {
    expect(teamsForHalf(teams, [enemy("x", "Physical", 4), enemy("y", "Havoc")]).map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(resistedMost([enemy("x", "Unknown attribute", 2)])).toEqual([]);
  });
});

describe("ownTeamsOf", () => {
  const rank = (over: Partial<TeamRank>): TeamRank => ({ id: "t", name: "T", source: "yours", characterIds: ["Mornye", "Lynae", "Aemeath"], avgDamage: 6, perSlot: [1, 2, 3], dps: null, unarmed: [], ...over });
  it("puts the member dealing the most first and takes their attribute; a trio once, teams of three only", () => {
    const out = ownTeamsOf([rank({ id: "a" }), rank({ id: "b", source: "wuwa_calc", characterIds: ["Lynae", "Mornye", "Aemeath"] }), rank({ id: "c", characterIds: ["Mornye", "Aemeath"], perSlot: [1, 2] })]);
    expect(out.map((t) => t.id)).toEqual(["a"]);
    expect(out[0]!.members).toEqual(["Aemeath", "Mornye", "Lynae"]);
    expect(out[0]!.element).toBe("Fusion");
  });
});

describe("leadStage", () => {
  it("opens the endless stage of both captured seasons", () => {
    for (const n of [24, 25]) expect(leadStage(season(n))).toMatchObject({ title: "Infinite Torrents", endless: true });
  });
});

describe("the cue card behind a team", () => {
  it("is offered only for a trio wuwa_calc has: a saved team it does not list opened a page that only said so", async () => {
    const odd: OwnTeam = { ...team("odd", "Aero"), members: ["Baizhi", "Verina", "Shorekeeper"] };
    const got = await withCues([team("known", "Fusion"), odd], async (m) => (m.includes("Aemeath") ? ["t1", "t2"] : []));
    expect(got.map((t) => [t.id, t.cue])).toEqual([["known", true], ["odd", false]]);
  });
});
