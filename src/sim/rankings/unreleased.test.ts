import { describe, expect, it } from "vitest";
import { dropUnreleasedTeams, isUnreleasedTeam } from "./unreleased";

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
    expect(Object.values(teams).flat().map((x) => x.name)).not.toContain("Anna (Rupture)");
    // still readable by key: his code looks teams up by list position and would throw on a missing one
    expect(teams.t0.map((x) => x.name)).toEqual(["Lucielle", "Sanhua", "Anna (Rupture)"]);
    const hidden = new Set(["t0", "t2"]);
    expect(isUnreleasedTeam(hidden, "t2-0.0.1.s6.r5-0.0.0.s6.r5-0.0.0.s6.r5")).toBe(true);
    expect(isUnreleasedTeam(hidden, "t20-0.0.1.s6.r5")).toBe(false);
    expect(isUnreleasedTeam(hidden, null)).toBe(false);
  });
  it("leaves a list with nothing unreleased as it was", () => {
    const teams = { t1: [m("Lupa"), m("Sanhua"), m("Chisa")] };
    expect(dropUnreleasedTeams(teams, missing)).toEqual([]);
    expect(Object.keys(teams)).toEqual(["t1"]);
  });
});
