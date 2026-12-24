// Which names a sync may replace (teamName.ts): the ones the site wrote for these members, whole, and no other.
import { describe, expect, it } from "vitest";
import { loadWuwaCalcTeamPresets } from "../presets";
import { oldStarredPresetName } from "../presets/starredPresets";
import { isWrittenTeamName } from "./teamName";

const trio = ["Aemeath", "Mornye", "Lynae"];

describe("a name the site wrote", () => {
  it("in every form it ever had, a Rover in either form, in any slot order", () => {
    for (const name of [
      "Aemeath · Mornye + Lynae · S6R5 DPS · S1R1/S6R1 team (wuwa_calc)",
      "Aemeath · Mornye + Lynae · S6R5 (wuwa_calc)",
      "Aemeath · Lynae + Mornye · S6R5 · Aemeath lead (wuwa_calc)",
      "wuwa_calc Aemeath S6R5 DPS · S1R1/S6R1 team · Mornye + Lynae",
      "wuwa_calc Aemeath S6R5 · Mornye + Lynae",
      "Mornye + Lynae + Aemeath · S6R5 (wuwa_calc t307)",
    ]) expect(isWrittenTeamName(name, trio), name).toBe(true);
    expect(isWrittenTeamName("Xuanling · Suisui + Chisa · S6R3 DPS · S0R5/S0R1 team (wuwa_calc)", ["Suisui", "YangyangXuanling", "Chisa"])).toBe(true);
    for (const rover of ["RoverAeroFemale", "RoverAeroMale"]) expect(isWrittenTeamName("Cartethyia · Ciaccona + Aero Rover · S6R5 DPS · S2R1/S6R5 team (wuwa_calc)", ["Cartethyia", "Ciaccona", rover])).toBe(true);
  });

  it("every stock team's, today's and before the rename", async () => {
    const presets = await loadWuwaCalcTeamPresets();
    expect(presets.length).toBeGreaterThan(100);
    for (const { name, data } of presets) {
      expect(isWrittenTeamName(name, data.characterIds), name).toBe(true);
      expect(isWrittenTeamName(oldStarredPresetName(name), data.characterIds), oldStarredPresetName(name)).toBe(true);
    }
  }, 30_000);
});

describe("a name the player typed", () => {
  it("also when it still ends or begins like a written one", () => {
    for (const name of [
      "Boss team, fast start (wuwa_calc)",
      "My main team, Aemeath · Mornye + Lynae (wuwa_calc)",
      "My main team, Aemeath · Mornye + Lynae · S6R5 (wuwa_calc)",
      "Aemeath · Mornye + Lynae (wuwa_calc)",
      "Aemeath · Mornye + Lynae · S6R5 v2 (wuwa_calc)",
      "Aemeath · Mornye + Lynae · fast · S6R5 (wuwa_calc)",
      "Aemeath · Mornye + Lynae · S6R5 (wuwa_calc) for Tower",
      "Aemeath · Mornye + Lynae · S6R5 (wuwa_calc) (copy)",
      "Tower: Aemeath · Mornye + Lynae · S6R5 (wuwa_calc)",
      "wuwa_calc Aemeath S6R5 · Mornye + Lynae v2",
      "wuwa_calc favourite",
      "Mornye + Lynae + Aemeath · S6R5 mine (wuwa_calc t307)",
      "My favourite",
      "",
    ]) expect(isWrittenTeamName(name, trio), name).toBe(false);
    // another team's written name on these three was put there by hand
    expect(isWrittenTeamName("Aemeath · Chisa + Denia · S6R5 (wuwa_calc)", trio)).toBe(false);
    expect(isWrittenTeamName(null, trio)).toBe(false);
  });
});
