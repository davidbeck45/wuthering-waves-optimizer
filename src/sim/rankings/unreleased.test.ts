import { describe, expect, it } from "vitest";
import { dropUnreleasedTeams } from "./unreleased";

const m = (name: string, label = name) => ({ name: label, loadout: { resonator: { name } } });
const LISTED = new Set(["Lupa", "Sanhua", "Chisa", "Denia"]);
const missing = (names: string[]) => names.filter((n) => !LISTED.has(n));

describe("dropUnreleasedTeams", () => {
  it("takes out every team that fields a resonator the app lacks, by their kit's name, and keeps the rest", () => {
    const teams = {
      t0: [m("Lucielle"), m("Sanhua"), m("Anna", "Anna (Rupture)")],
      t1: [m("Lupa"), m("Sanhua"), m("Chisa")],
      t2: [m("Chisa"), m("Anna", "Anna (Rupture)"), m("Denia", "Denia (Burst)")],
      t3: [m("Denia", "Denia (Burst)"), m("Lupa"), m("Chisa")],
    };
    expect(dropUnreleasedTeams(teams, missing)).toEqual(["t0", "t2"]);
    expect(Object.keys(teams)).toEqual(["t1", "t3"]);
  });
  it("leaves a list with nothing unreleased as it was", () => {
    const teams = { t1: [m("Lupa"), m("Sanhua"), m("Chisa")] };
    expect(dropUnreleasedTeams(teams, missing)).toEqual([]);
    expect(Object.keys(teams)).toEqual(["t1"]);
  });
});
