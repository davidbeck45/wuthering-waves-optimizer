import { describe, expect, it } from "vitest";
import { dropUnreleasedTeams, isUnreleasedTeam, listTeams, readShowUnreleased, registerAccount, UNRELEASED_ENTRY, UNRELEASED_KEY, unreleasedNames, withUnreleasedOwned, writeShowUnreleased } from "./unreleased";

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
  it("records the same hidden teams whether it runs first, after another page hid them, or twice", () => {
    const list = () => ({
      t0: [m("Lucielle"), m("Sanhua"), m("Chisa")],
      t1: [m("Lupa"), m("Sanhua"), m("Chisa")],
      t2: [m("Chisa"), m("Anna", "Anna (Rupture)"), m("Denia", "Denia (Burst)")],
    });
    const first = list();
    expect(dropUnreleasedTeams(first, missing)).toEqual(["t0", "t2"]);
    // the Tier list / Roster value pages hid them on the shared list before /rankings loaded
    const second = list();
    for (const key of ["t0", "t2"]) Object.defineProperty(second, key, { enumerable: false });
    expect(dropUnreleasedTeams(second, missing)).toEqual(["t0", "t2"]);
    expect(dropUnreleasedTeams(first, missing)).toEqual(["t0", "t2"]);
    expect(Object.keys(first)).toEqual(["t1"]);
  });
  it("leaves a list with nothing unreleased as it was", () => {
    const teams = { t1: [m("Lupa"), m("Sanhua"), m("Chisa")] };
    expect(dropUnreleasedTeams(teams, missing)).toEqual([]);
    expect(Object.keys(teams)).toEqual(["t1"]);
  });
});

describe('"Unreleased resonators": the switch', () => {
  const list = () => ({
    t0: [m("Lucielle"), m("Sanhua"), m("Anna", "Anna (Rupture)")],
    t1: [m("Lupa"), m("Sanhua"), m("Chisa")],
    t2: [m("Chisa"), m("Anna", "Anna (Rupture)"), m("Denia", "Denia (Burst)")],
    t3: [m("Denia", "Denia (Burst)"), m("Lupa"), m("Chisa")],
  });

  it("lists the hidden teams again in his own order, and hides them again", () => {
    const teams = list();
    const hidden = dropUnreleasedTeams(teams, missing);
    listTeams(teams, hidden, true);
    // his order: a team's rank among equals and his team keys follow it
    expect(Object.keys(teams)).toEqual(["t0", "t1", "t2", "t3"]);
    listTeams(teams, hidden, false);
    expect(Object.keys(teams)).toEqual(["t1", "t3"]);
    expect(teams.t2.map((x) => x.name)).toEqual(["Chisa", "Anna (Rupture)", "Denia (Burst)"]);
    // a key his list no longer has (a kept set from before an update) is nobody's team
    listTeams(teams, ["t9"], true);
    expect(Object.getOwnPropertyNames(teams)).toEqual(["t0", "t1", "t2", "t3"]);
  });

  it("names who it is about by their kit, once each", () => {
    const teams = list();
    const hidden = dropUnreleasedTeams(teams, missing);
    expect(unreleasedNames(teams, hidden, missing)).toEqual(["Anna", "Lucielle"]);
    expect(unreleasedNames(teams, [], missing)).toEqual([]);
  });

  it("counts them as owned at what `mine` runs a resonator the account lacks at, on a copy", () => {
    const entries = { Lupa: { sequence: 2, weapon: "Wildfire Mark", refine: 1, owned: true }, Anna: { sequence: 0, weapon: null, refine: 1, owned: false } };
    const out = withUnreleasedOwned(entries, ["Anna", "Lucielle"])!;
    expect(out.Anna).toEqual({ sequence: 0, weapon: null, refine: 1, owned: true });
    expect(out.Lucielle).toEqual(UNRELEASED_ENTRY);
    expect(out.Lupa).toBe(entries.Lupa);
    expect(entries.Anna.owned).toBe(false);
    expect("Lucielle" in entries).toBe(false);
    // no account (one of his tiers), or nobody unreleased: as it was
    expect(withUnreleasedOwned(null, ["Anna"])).toBe(null);
    expect(withUnreleasedOwned(entries, [])).toBe(entries);
  });

  it("is off until turned on, and kept in this browser", () => {
    localStorage.removeItem(UNRELEASED_KEY);
    expect(readShowUnreleased()).toBe(false);
    writeShowUnreleased(true);
    expect(localStorage.getItem(UNRELEASED_KEY)).toBe("1");
    expect(readShowUnreleased()).toBe(true);
    writeShowUnreleased(false);
    expect(localStorage.getItem(UNRELEASED_KEY)).toBe(null);
    expect(readShowUnreleased()).toBe(false);
  });

  it("registers the account under its own key, and adds the list without the guests back into the list with them", () => {
    const calls: Array<[unknown, string | undefined]> = [];
    let owned: Record<string, { owned: boolean }> = {};
    const solver = { setAccountState: (e: any, k?: string) => (calls.push([e, k]), (owned = e ?? {}), 0) };
    // his rule in small: "L" (the guest's team) stands if the guest is owned, else "S" (the stand-in)
    let kept = new Set<string>();
    let keptFor = "";
    const model = {
      fieldablePrimaries: () => {
        const tag = String(calls.at(-1)?.[1]);
        if (tag !== keptFor) { kept = new Set([owned.Lucielle?.owned ? "L" : "S"]); keptFor = tag; }
        return kept;
      },
    };
    const entries = { Lupa: { sequence: 0, weapon: null, refine: 1, owned: true } };
    registerAccount(solver, model, entries, "abc", ["Lucielle"]);
    expect(calls.at(-1)![1]).toBe("abc");
    expect((calls.at(-1)![0] as any).Lucielle).toEqual(UNRELEASED_ENTRY);
    expect(calls.slice(0, -1).every(([, k]) => k !== "abc")).toBe(true);
    expect([...model.fieldablePrimaries()].sort()).toEqual(["L", "S"]);
    // the switch off: the plain entries under the same key, and his list answers afresh
    registerAccount(solver, model, entries, "abc");
    expect(calls.at(-1)).toEqual([entries, "abc"]);
    expect([...model.fieldablePrimaries()]).toEqual(["S"]);
    // no account: cleared, nothing to ask
    calls.length = 0;
    registerAccount(solver, model, null, "abc", ["Lucielle"]);
    expect(calls).toEqual([[null, ""]]);
  });
});
