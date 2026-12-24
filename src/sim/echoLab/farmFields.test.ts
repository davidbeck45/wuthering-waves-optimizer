// "Farm next" by place: a place stands where its best row stands, and nothing else decides.
import { describe, expect, it } from "vitest";
import { placesFor } from "./farmFields";

const row = (characterId: string, set: string | null, expectedGain: number, more: { cost?: number; team?: number; anySet?: boolean } = {}) => ({
  key: `${characterId}|${set}|${more.cost ?? 3}`,
  characterId,
  expectedGain,
  team: more.team == null ? null : ({ expectedGain: more.team } as never),
  target: { cost: more.cost ?? 3, main: "ATK", set, anySet: more.anySet ?? false },
});
const names = (rows: ReturnType<typeof row>[], by?: "own"): string[] => placesFor(rows, by).map((p) => p.place.name);

describe("placesFor", () => {
  it("keeps the order of the list, and gathers both of a field's Sonatas", () => {
    const places = placesFor([row("Brant", "TidebreakingCourage", 0.007, { team: 0.0095 }), row("Phrolova", "DreamoftheLost", 0.0035, { cost: 1 }), row("Zani", "EternalRadiance", 0.003), row("Brant", "TidebreakingCourage", 0.002, { cost: 1 })]);
    expect(places.map((p) => p.place.name)).toEqual(["Riccioli Islands", "Fallen Grave", "Fagaceae Peninsula"]);
    expect(places[0]).toMatchObject({ slots: 3, best: { characterId: "Brant" }, sets: [{ set: "TidebreakingCourage", characterIds: ["Brant"] }, { set: "EternalRadiance", characterIds: ["Zani"] }] });
  });

  it("a Sonata two fields drop names both", () => {
    expect(names([row("Verina", "RejuvenatingGlow", 0.04)])).toEqual(["Central Plains", "Port City of Guixu"]);
  });

  it("leaves out a Cost 4 echo, a slot any Sonata fills, and a row with nothing to gain", () => {
    expect(names([row("Zani", "EternalRadiance", 0.05, { cost: 4 }), row("Zani", "EternalRadiance", 0.05, { anySet: true }), row("Zani", "EternalRadiance", 0), row("Zani", null, 0.05)])).toEqual([]);
  });

  it("a support whose team gains nothing is no reason to go, unless the list is by own gain", () => {
    const rows = [row("Verina", "RejuvenatingGlow", 0.04, { team: 0 })];
    expect(names(rows)).toEqual([]);
    expect(names(rows, "own")).toHaveLength(2);
  });
});
