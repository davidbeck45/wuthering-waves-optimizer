// Wuthering Tools+ — /wastes: which of the player's teams a half gets, and the claim it rests on (an enemy resists its
// own attribute most), checked against the app's enemy list for every enemy both captured seasons name.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import enemies from "../../enemies";
import type { TeamRank } from "../myRankings/rankRoster";
import { leadStage, picksForHalves, resistedMost, teamsForHalf, withCues, type OwnTeam } from "./halfTeams";
import { comingTeams, ownTeamsOf, savedAsOwn } from "./useOwnTeams";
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
  it("leaves out the teams whose main DPS deals what is listed most, keeps the order", () => {
    expect(teamsForHalf(teams, [enemy("x", "Havoc", 3), enemy("y", "Glacio")]).map((t) => t.id)).toEqual(["b", "c", "d", "e"]);
  });
  it("leaves out both attributes of a tie", () => {
    const half = [enemy("x", "Havoc", 2), enemy("y", "Glacio", 2), enemy("z", "Aero")];
    expect(resistedMost(half).sort()).toEqual(["Glacio", "Havoc"]);
    expect(teamsForHalf(teams, half).map((t) => t.id)).toEqual(["c", "d", "e"]);
  });
  it("leaves nobody out where Physical, or an attribute the page does not know, is listed most", () => {
    expect(teamsForHalf(teams, [enemy("x", "Physical", 4), enemy("y", "Havoc")]).map((t) => t.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(resistedMost([enemy("x", "Unknown attribute", 2)])).toEqual([]);
  });
});

describe("picksForHalves", () => {
  const of = (id: string, element: string, ...members: string[]): OwnTeam => ({ id, name: id, members, element });
  const havoc = [enemy("x", "Havoc", 3)];
  const aero = [enemy("x", "Aero", 3)];
  const teams = [of("a", "Fusion", "Aemeath", "Mornye", "Lynae"), of("b", "Electro", "Xuanling", "Suisui", "Mornye"), of("c", "Aero", "Cartethyia", "Ciaccona", "Chisa"), of("d", "Fusion", "Aemeath", "Chisa", "Denia")];
  it("gives each half a team of its own that shares nobody with the other's, and others with main DPS of their own", () => {
    const [one, two] = picksForHalves(teams, [havoc, aero]);
    expect([one!.bring!.id, two!.bring!.id]).toEqual(["c", "a"]);
    expect(one!.others.map((t) => t.id)).toEqual(["a", "b"]);
    expect(two!.others.map((t) => t.id)).toEqual(["b"]);
  });
  it("spends the strongest team where it costs the other half nothing", () => {
    expect(picksForHalves([teams[0]!, teams[1]!, teams[2]!], [havoc, havoc]).map((p) => p.bring!.id)).toEqual(["a", "c"]);
  });
  it("Rover's forms are one resonator; with no second team the half says so", () => {
    const rovers = [of("m", "Electro", "Roverelectromale", "Mornye", "Lynae"), of("f", "Havoc", "RoverHavocfemale", "Chisa", "Denia")];
    expect(picksForHalves(rovers, [aero, aero]).map((p) => p.bring?.id ?? null)).toEqual(["m", null]);
  });
  it("a stage with one part keeps its best team", () => {
    expect(picksForHalves(teams, [aero])[0]!.bring!.id).toBe("a");
  });
});

describe("savedAsOwn", () => {
  it("the saved teams wuwa_calc played, the strongest first, the main DPS first in each", () => {
    const row = (id: string, main: string | null, dps: number | null) => ({ id, title: id, chars: ["Mornye", "Aemeath", "Lynae"], main, dps });
    expect(savedAsOwn([row("weak", "Aemeath", 1), row("none", null, null), row("strong", "Lynae", 2)]).map((t) => [t.id, t.members[0]])).toEqual([["strong", "Lynae"], ["weak", "Aemeath"]]);
  });
});

describe("comingTeams", () => {
  it("the saved teams of three before their figures are in, the first member taken for the main DPS: a half will show as many rows", () => {
    const row = (id: string, chars: string[]) => ({ id, title: id, chars });
    const rows = [row("a", ["Aemeath", "Lynae", "Mornye"]), row("two", ["Aemeath", "Lynae"]), row("b", ["Phoebe", "Zani", "Shorekeeper"])];
    const coming = comingTeams(rows);
    expect(coming.map((t) => [t.id, t.members[0], t.cue])).toEqual([["a", "Aemeath", true], ["b", "Phoebe", true]]);
    const read = savedAsOwn(rows.map((r, i) => ({ ...r, main: r.chars[0]!, dps: 100 - i })));
    const half = [enemy("X", "Aero")];
    expect(picksForHalves(coming, [half])).toEqual(picksForHalves(read, [half]));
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
