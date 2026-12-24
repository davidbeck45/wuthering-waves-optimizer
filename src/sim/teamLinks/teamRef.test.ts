// Which saved team three resonators are: one rule for the figure's account, the links and the real-team buffs.
import { describe, expect, it } from "vitest";
import { sameTeam, savedTeamFor, twinNote } from "./teamRef";

const team = (id: string, ...characterIds: Array<string | null>) => ({ id, characterIds });

describe("savedTeamFor", () => {
  const first = team("a", "Lynae", "Aemeath", "Mornye");
  const second = team("b", "Aemeath", "Mornye", "Lynae");
  const trio = ["Mornye", "Lynae", "Aemeath"];

  it("finds them in any order, and nobody's team as none", () => {
    expect(savedTeamFor([first], trio)).toBe(first);
    expect(savedTeamFor([first], ["Aemeath", "Mornye", "Chisa"])).toBeNull();
    expect(savedTeamFor([first, team("c", null, null, null)], [])).toBeNull();
    expect(savedTeamFor(null, trio)).toBeNull();
  });

  it("one trio saved twice: the id where it is known, else the first; an id of another team is passed over", () => {
    const teams = [first, second, team("other", "Aemeath", "Chisa", "Denia")];
    expect(savedTeamFor(teams, trio)).toBe(first);
    expect(savedTeamFor(teams, trio, { id: "b" })).toBe(second);
    expect(savedTeamFor(teams, trio, { id: "other" })).toBe(first);
    expect(savedTeamFor(teams, trio, { id: "gone" })).toBe(first);
  });

  it("a Rover in either form is the same resonator, the form asked for first; another element is not", () => {
    const female = team("f", "Cartethyia", "Ciaccona", "RoverAeroFemale");
    const male = team("m", "Cartethyia", "Ciaccona", "RoverAeroMale");
    expect(savedTeamFor([female], male.characterIds)).toBe(female);
    expect(savedTeamFor([female, male], male.characterIds)).toBe(male);
    expect(savedTeamFor([female], ["Cartethyia", "Ciaccona", "RoverHavocFemale"])).toBeNull();
    expect(sameTeam(["Roverelectromale", "Lynae", "Mornye"], ["Mornye", "Lynae", "Roverelectrofemale"])).toBe(true);
  });
});

describe("twinNote: what tells two copies of a trio apart", () => {
  const tier = "Cartethyia · Ciaccona + Chisa · S6R5 DPS · S0R5/S0R1 team (wuwa_calc)";
  const one = { id: "a", name: tier, characterIds: ["Cartethyia", "Ciaccona", "Chisa"] };
  it("says nothing about a team saved once: its name holds the ranks of the day it was imported", () => {
    expect(twinNote(one, [one, { id: "b", characterIds: ["Cartethyia", "Ciaccona", "Shorekeeper"] }])).toBe("");
  });
  it("gives each of two copies the tier it was saved with, and a typed name none", () => {
    const two = { id: "b", name: "My Tower team", characterIds: ["Chisa", "Cartethyia", "Ciaccona"] };
    expect(twinNote(one, [one, two])).toContain("S6R5");
    expect(twinNote(two, [one, two])).toBe("");
  });
});
