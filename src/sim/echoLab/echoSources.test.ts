// Where a Sonata drops and how often a main stat does. The coverage test is the reminder: a new version's Sonata fails
// here until somebody looks its place up.
import { describe, expect, it } from "vitest";
import { echoSetLabelMap, statsTable } from "../../echoes/stats";
import { ECHO_PLACES, MAIN_STATS_SOURCE, NO_PLACE_KNOWN, mainShare, mainShareText, placeName, placesOf, whereOf } from "./echoSources";

describe("places", () => {
  it("every Sonata of the app has a place, or stands in the list of those without one", () => {
    const without = Object.keys(echoSetLabelMap).filter((set) => !placesOf(set).length);
    expect(without, "look the new Sonata's place up (echoSources.ts says where)").toEqual([...NO_PLACE_KNOWN]);
  });

  it("names only Sonatas the app has, and no place twice", () => {
    expect(ECHO_PLACES.flatMap((p) => p.sets).filter((set) => !(set in echoSetLabelMap))).toEqual([]);
    expect(new Set(ECHO_PLACES.map(placeName)).size).toBe(ECHO_PLACES.length);
  });

  it("says where in one line: one field, two that share a Sonata, a nest that costs nothing, one still to check", () => {
    expect(whereOf("TidebreakingCourage")).toEqual({ text: "Riccioli Islands Tacet Field", cost: "60 Waveplates a claim" });
    expect(whereOf("RejuvenatingGlow")).toEqual({ text: "Central Plains or Port City of Guixu Tacet Field", cost: "60 Waveplates a claim" });
    expect(whereOf("DreamoftheLost")).toEqual({ text: "Fallen Grave Nightmare Nest", cost: "no Waveplates" });
    expect(whereOf("VowforTomorrow")?.text).toBe("Lawless Zone Tacet Field (check in game)");
    expect(whereOf("ShadowofShatteredDreams")).toBeNull();
    expect(whereOf(null)).toBeNull();
  });
});

describe("main stats", () => {
  it("has a share for every main stat a cost can roll, and they add up to about one", () => {
    for (const cost of [4, 3, 1]) {
      const shares = Object.keys(statsTable[cost]).map((main) => mainShare(cost, main));
      expect(shares.every((s) => s !== null)).toBe(true);
      expect(shares.reduce((a: number, b) => a + (b ?? 0), 0)).toBeCloseTo(1, 1);
    }
    expect(MAIN_STATS_SOURCE.logged).toBe(6515);
  });

  it("says it as one echo in so many, every element alike", () => {
    expect(mainShareText(3, "EnergyRegen", "it")).toBe("about 1 Cost 3 echo in 16 drops with it");
    for (const element of ["Glacio", "Fusion", "Electro", "Aero", "Spectro", "Havoc"]) expect(mainShareText(3, element, "it")).toBe("about 1 Cost 3 echo in 8 drops with it");
    expect(mainShareText(1, "ATK", "it")).toBe("about 1 Cost 1 echo in 3 drops with it");
    expect(mainShareText(4, "CritRate", "it")).toBe("about 1 Cost 4 echo in 5 drops with it");
    expect(mainShareText(1, "CritRate", "Crit Rate")).toBeNull();
  });
});
