// /account's gear beside a team figure (batch 36, figures-01): Aemeath lowered to S5 in the calculator, a team that runs
// a saved build stayed at S6, and the page wrote the open build's S5 beside it. Synthetic records.
import { describe, expect, it } from "vitest";
import { otherBuildText } from "../energy/energyFormat";
import { otherBuildsText, playedBuildsOf } from "./playedBuilds";

const chain = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`SequenceNode${i + 1}Made`, { isEnabled: true }]));
const aemeath = {
  weapon: "EverbrightPolestar",
  weapons: { EverbrightPolestar: { refinement: 1 } },
  resonanceChains: chain(5),
  activeBuildId: "open",
  builds: [
    { id: "open", name: "Main", weapon: "EverbrightPolestar", weapons: { EverbrightPolestar: { refinement: 1 } }, resonanceChains: chain(5) },
    { id: "team", name: "Fusion Burst (Denia + Chisa)", weapon: "EverbrightPolestar", weapons: { EverbrightPolestar: { refinement: 5 } }, resonanceChains: chain(6) },
  ],
};
const characters = { Aemeath: aemeath, Denia: { weapon: "ForgedDwarfStar", weapons: { ForgedDwarfStar: { refinement: 2 } } }, Chisa: { weapon: "Kumokiri", weapons: { Kumokiri: { refinement: 1 } } } };

describe("the builds a ranked team really plays", () => {
  it("a build named after the teammates: its own sequence and rank, and its name", () => {
    const played = playedBuildsOf({ characterIds: ["Denia", "Chisa", "Aemeath"] }, characters, true);
    expect(played.get("Aemeath")).toEqual({ gear: "S6 R5", other: "Fusion Burst (Denia + Chisa)" });
    expect(played.get("Denia")).toEqual({ gear: "S0 R2", other: null });
    expect(otherBuildsText(played)).toBe('Aemeath plays the saved build "Fusion Burst (Denia + Chisa)"');
  });

  it("the open build, or team buffs off with nothing pinned: no line", () => {
    const other = playedBuildsOf({ characterIds: ["Aemeath", "Denia", "Mornye"] }, characters, true);
    expect(other.get("Aemeath")).toEqual({ gear: "S5 R1", other: null });
    expect(otherBuildsText(other)).toBe("");
    expect(otherBuildsText(playedBuildsOf({ characterIds: ["Denia", "Chisa", "Aemeath"] }, characters, false))).toBe("");
    // the open build pinned by hand is still the open one
    expect(otherBuildsText(playedBuildsOf({ characterIds: ["Denia", "Chisa", "Aemeath"], buildIds: [null, null, "open"] }, characters, true))).toBe("");
  });

  it("a pin counts with team buffs off too", () => {
    expect(playedBuildsOf({ characterIds: ["Aemeath", "Denia", "Mornye"], buildIds: ["team", null, null] }, characters, false).get("Aemeath")).toEqual({ gear: "S6 R5", other: "Fusion Burst (Denia + Chisa)" });
  });

  it("Energy check's line under a member says the same, at the sequence of that run", () => {
    expect(otherBuildText({ buildName: "Fusion Burst (Denia + Chisa)", member: { sequence: 6, refinement: 5 } })).toBe('plays the saved build "Fusion Burst (Denia + Chisa)", S6 R5');
    expect(otherBuildText({ buildName: null, member: { sequence: 6, refinement: 5 } })).toBe("");
  });
});
