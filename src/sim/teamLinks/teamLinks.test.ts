import { describe, expect, it } from "vitest";
import { rankingsMineHash } from "../account/accountState";
import { parseRotationHash, rotationPath } from "../rotation/hash";
import { buildTeamLinkOf, notSetUpText, rankingsLinkOf, regearLinkOf, rotationLinkOf, savedRotationOf, savedTeamIdFor, teamCharsOf, teamPlaces, teamPlusLinks, rankingsInsteadHash } from "./teamLinks";

const TEAM = ["Aemeath", "Mornye", "Lynae"];
const at = (to: string) => new URL(to, "https://x.test");

it("an open team's bar: Damage is Teams for a saved one and Team rankings for the three, who instead of one is the main DPS with the third and without it", () => {
  const trio = ["Aemeath", "Mornye", "Roverelectromale"];
  expect(teamPlaces(trio, { savedTeamId: "a1" }).find((l) => l.id === "damage")!.to).toBe("/teams?team=a1");
  expect(teamPlaces(trio).find((l) => l.id === "damage")!.to).toBe(`/rankings${rankingsMineHash(trio)}`);
  expect(teamPlusLinks(trio).map((l) => l.id)).not.toContain("damage");
  const hash = rankingsInsteadHash("Roverelectromale", "Aemeath", "Mornye");
  expect(hash).toMatch(/^#tc=mine&m=Aemeath&r=Mornye&xm=(\w+)&xr=\1$/);
});

describe("Teams page → plus team tools", () => {
  it("only offers the tools for a full three-member team", () => {
    expect(teamCharsOf(["Aemeath", "Mornye", "Lynae"])).toEqual(["Aemeath", "Mornye", "Lynae"]);
    expect(teamCharsOf(["Aemeath", null, "Lynae"])).toBeNull();
    expect(teamCharsOf([])).toBeNull();
  });

  it("opens the composition's cue card and timeline at the account, and the energy, build, buffs and ToA pages", () => {
    const links = teamPlusLinks(TEAM);
    expect(links.map((l) => l.id)).toEqual(["cue", "build", "energy", "rankings", "timeline", "buffs", "endgame"]);
    const parsed = parseRotationHash(at(links[0]!.to).hash);
    expect(at(links[0]!.to).pathname).toBe("/rotation");
    expect(parsed.target).toEqual({ kind: "chars", chars: TEAM });
    expect(parsed.tab).toBe("cue");
    expect(parseRotationHash(at(links[4]!.to).hash).tab).toBe("timeline");
    expect(links[2]!.to).toBe("/energy?members=Aemeath,Mornye,Lynae");
    expect(links[1]!.to).toBe("/build-team?members=Aemeath,Mornye,Lynae");
    expect(links[1]!.label).toBe("Build my team");
    expect(links[5]!.to).toBe("/buffs?for=Aemeath");
    expect(links[5]!.title).toContain("Aemeath");
    expect(links[6]!.to).toBe("/endgame");
    for (const l of links) expect(l.title.length).toBeGreaterThan(10);
  });

  it("opens Energy and Build my team on a saved team by its id", () => {
    const links = teamPlusLinks(TEAM, { savedTeamId: "ay50jixqddo" });
    expect(links.find((l) => l.id === "energy")!.to).toBe("/energy?team=ay50jixqddo");
    expect(links.find((l) => l.id === "build")!.to).toBe("/build-team?team=ay50jixqddo");
    // the cue card still names the composition (a saved team is not one of Riley's rows)
    expect(parseRotationHash(at(links[0]!.to).hash).target).toEqual({ kind: "chars", chars: TEAM });
  });

  it("re-gears one member alone with only=, and says so on the button", () => {
    const saved = teamPlusLinks(TEAM, { savedTeamId: "t1", only: "Mornye" }).find((l) => l.id === "build")!;
    expect(saved.to).toBe("/build-team?team=t1&only=Mornye");
    expect(saved.label).toBe("Re-gear Mornye");
    expect(buildTeamLinkOf(TEAM, { only: "Lynae" })).toBe("/build-team?members=Aemeath,Mornye,Lynae&only=Lynae");
    const q = at(buildTeamLinkOf(["RoverAeroFemale", "Mornye", "Lynae"])).searchParams;
    expect(q.get("members")!.split(",")).toEqual(["RoverAeroFemale", "Mornye", "Lynae"]);
  });

  // batch 36: the line read the form that counts, and its button geared the other one, whose figure stands nowhere
  it("re-gears the form of a Rover an energy line is of, on the three with it where the saved team names the other", () => {
    const trio = ["Cartethyia", "RoverAeroFemale", "Ciaccona"];
    expect(regearLinkOf(trio, "t1", { characterId: "RoverAeroFemale" })).toBe("/build-team?team=t1&only=RoverAeroFemale");
    expect(regearLinkOf(trio, null, { characterId: "Ciaccona" })).toBe("/build-team?members=Cartethyia,RoverAeroFemale,Ciaccona&only=Ciaccona");
    expect(regearLinkOf(trio, "t1", { characterId: "RoverAeroFemale", ownId: "RoverAeroMale" })).toBe("/build-team?members=Cartethyia,RoverAeroMale,Ciaccona&only=RoverAeroMale");
  });

  it("leaves out the page the strip is on", () => {
    expect(teamPlusLinks(TEAM, { omit: "build" }).map((l) => l.id)).toEqual(["cue", "energy", "rankings", "timeline", "buffs", "endgame"]);
    expect(teamPlusLinks(TEAM, { omit: ["cue", "timeline"] }).map((l) => l.id)).toEqual(["build", "energy", "rankings", "buffs", "endgame"]);
  });

  it("lists the buffs of the member asked for, or the first", () => {
    expect(teamPlusLinks(TEAM, { buffsFor: "Lynae" }).find((l) => l.id === "buffs")!.to).toBe("/buffs?for=Lynae");
    expect(teamPlusLinks(TEAM, { buffsFor: "Jinhsi" }).find((l) => l.id === "buffs")!.to).toBe("/buffs?for=Aemeath");
  });

  it("points the cue card and timeline at an exact row when the page has one", () => {
    const rowKey = "t404-1.0.0.s2.r4-2.0.0.s0.r1-3.0.0.s0.r1";
    const target = { kind: "team" as const, teamKey: "t404", rowKey, picks: null, members: TEAM };
    const links = teamPlusLinks(TEAM, { rotationTarget: target });
    const h = parseRotationHash(at(links[4]!.to).hash);
    expect(h.tab).toBe("timeline");
    expect(h.target).toMatchObject({ kind: "team", rowKey, members: TEAM });
  });

  it("builds /matrix's two ways onto a row: its rotation with the members as the guard, and its Team rankings page", () => {
    const rowKey = "t404-1.0.0.s2.r4-2.0.0.s0.r1-3.0.0.s0.r1";
    const h = parseRotationHash(at(rotationLinkOf({ teamKey: "t404", rowKey, appKeys: TEAM })).hash);
    expect(h.target).toMatchObject({ kind: "team", teamKey: "t404", rowKey, members: TEAM });
    // a bare team key (no picks spelled out) is the team at its best row
    const bare = parseRotationHash(at(rotationLinkOf({ teamKey: "t404", rowKey: "t404", appKeys: TEAM })).hash);
    expect(bare.target).toMatchObject({ kind: "team", teamKey: "t404", rowKey: null, members: TEAM });
    expect(parseRotationHash(at(rotationLinkOf({ teamKey: "t404", rowKey, appKeys: TEAM }, { tab: "timeline" })).hash).tab).toBe("timeline");
    expect(rankingsLinkOf(rowKey)).toEqual({ path: "/rankings", hash: `#mx=true&tc=mine&sb=m&t=${rowKey}` });
  });

  it("uses an id read from elsewhere only while it still names these three", () => {
    const teams = [
      { id: "a", characterIds: ["Lynae", "Aemeath", "Mornye"] },
      { id: "b", characterIds: ["Jinhsi", "Verina", null] },
    ];
    expect(savedTeamIdFor(TEAM, "a", teams)).toBe("a");
    expect(savedTeamIdFor(TEAM, "b", teams)).toBeNull();
    expect(savedTeamIdFor(TEAM, "gone", teams)).toBeNull();
    expect(savedTeamIdFor(TEAM, null, teams)).toBeNull();
  });

  it("names the saved team on a cue card link only where the three alone would open another one", () => {
    const teams = [{ id: "a", characterIds: ["Lynae", "Aemeath", "Mornye"] }, { id: "b", characterIds: TEAM }, { id: "c", characterIds: ["Aemeath", "Chisa", "Denia"] }];
    const twin = [{ id: "a", characterIds: TEAM }, { id: "b", characterIds: TEAM }];
    expect(savedRotationOf(TEAM, "a", twin)).toEqual({ kind: "chars", chars: TEAM });
    expect(savedRotationOf(TEAM, "b", twin)).toEqual({ kind: "chars", chars: TEAM, saved: "b" });
    // an id of other three, of nobody, or none
    for (const id of ["c", "gone", null]) expect(savedRotationOf(TEAM, id, teams)).toEqual({ kind: "chars", chars: TEAM });
    // the address carries it there and back, on a variant's key too, and never beside a team code
    const target = savedRotationOf(TEAM, "b", twin);
    expect(parseRotationHash(at(rotationPath(target, { tab: "timeline" })).hash)).toEqual({ target, subs: "mine", tab: "timeline" });
    const variant = { kind: "team" as const, teamKey: "t4", rowKey: null, picks: null, saved: "b" };
    expect(parseRotationHash(at(rotationPath(variant)).hash).target).toEqual(variant);
  });

  it("says which members wuwa_calc ran without the account's build", () => {
    const m = (appKey: string, owned: boolean, sequence = 0, refinement = 1) => ({ appKey, owned, sequence, refinement });
    expect(notSetUpText([m("Aemeath", true, 6, 5), m("Mornye", true), m("Lynae", true)])).toBe("");
    expect(notSetUpText([m("Aemeath", true, 6, 5), m("Mornye", false), m("Lynae", false)])).toBe(
      "Mornye and Lynae are not set up in the calculator, so wuwa_calc runs them at S0 R1.",
    );
    expect(notSetUpText([m("RoverAeroFemale", false, 6, 1), m("Mornye", true), m("Lynae", true)])).toBe(
      "Aero Rover is not set up in the calculator, so wuwa_calc runs Aero Rover at S6 R1.",
    );
    expect(notSetUpText([m("Aemeath", false, 0, 1), m("Mornye", false, 6, 1), m("Lynae", true)])).toBe(
      "Aemeath and Mornye are not set up in the calculator, so wuwa_calc runs Aemeath at S0 R1 and Mornye at S6 R1.",
    );
  });
});
