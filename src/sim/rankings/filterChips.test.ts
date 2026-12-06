// Wuthering Tools+: the /rankings account bar's Main DPS / With / Without chips over Riley's r= / x= hash.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { chipGroups, hashText, importableMatters, importableOnly, namesNotInApp, pickerOptions, withImportableOnly, readResonatorFilters, RILEY_TIERS, rosterOf, withResonatorFilter, type OwnedInfo } from "./filterChips";
import { RARITY } from "./rileyNames";

const member = (name: string, mainDps: boolean, tier = 0) => ({ name, color: "#888888", mainDps, loadout: { resonator: { tier } } });
// a miniature of his TEAMS: Suoming leads her own team and supports Hsin; Electro Rover is a free form
const TEAMS = {
  t0: [member("Shorekeeper", false), member("Suoming", false), member("Hsin", true)],
  t1: [member("Shorekeeper", false), member("Electro Rover", false, RARITY.FreeS6), member("Suoming", true)],
  t2: [member("Mornye", false), member("Lynae", false), member("Aemeath", true)],
};
const roster = rosterOf(TEAMS);

describe("rankings filter chips", () => {
  it("builds the roster once per resonator, with who leads and who is free", () => {
    expect(roster.map((r) => r.name)).toEqual(["Aemeath", "Electro Rover", "Hsin", "Lynae", "Mornye", "Shorekeeper", "Suoming"]);
    expect(roster.find((r) => r.name === "Suoming")).toMatchObject({ leads: true, free: false });
    expect(roster.find((r) => r.name === "Shorekeeper")).toMatchObject({ leads: false });
    expect(roster.find((r) => r.name === "Electro Rover")).toMatchObject({ free: true, leads: false });
  });

  it("reads r= and x= as real names, an include winning over an exclude", () => {
    const p = new URLSearchParams("r=ElectroRover,Aemeath&x=Aemeath,Lynae&tc=mine");
    expect(readResonatorFilters(p, roster)).toEqual({ include: ["Electro Rover", "Aemeath"], exclude: ["Lynae"] });
    // a name the roster does not know is kept as written
    expect(readResonatorFilters(new URLSearchParams("r=Nobody"), roster).include).toEqual(["Nobody"]);
  });

  it("reads an entry carrying a chain level (his e7a10a9: r=HsinS2) as its resonator, and keeps the level on a write", () => {
    const p = new URLSearchParams("r=HsinS2&x=ElectroRoverS6");
    expect(readResonatorFilters(p, roster)).toEqual({ include: ["Hsin"], exclude: ["Electro Rover"] });
    expect(chipGroups(p, roster).main).toEqual(["Hsin"]);
    // adding a name leaves the others as written; the page settles the new one's level
    expect(hashText(withResonatorFilter(p, "Shorekeeper", "include", roster))).toBe("r=HsinS2,Shorekeeper&x=ElectroRoverS6");
    expect(hashText(withResonatorFilter(p, "Hsin", null, roster))).toBe("x=ElectroRoverS6");
  });

  it("reads an entry carrying a build (his c37c7f4: r=HsinR1, a weapon by name) as its resonator, and keeps it on a write", () => {
    const p = new URLSearchParams("r=HsinR1,MornyeS2 Cosmic Ripples R3&x=ElectroRoverS6R5");
    expect(readResonatorFilters(p, roster)).toEqual({ include: ["Hsin", "Mornye"], exclude: ["Electro Rover"] });
    expect(hashText(withResonatorFilter(p, "Aemeath", "include", roster))).toBe("r=HsinR1,MornyeS2+Cosmic+Ripples+R3,Aemeath&x=ElectroRoverS6R5");
    expect(hashText(withResonatorFilter(p, "Hsin", null, roster))).toBe("r=MornyeS2+Cosmic+Ripples+R3&x=ElectroRoverS6R5");
  });

  it("keeps both builds of a resonator where a tier's upgrade goes to one main DPS (costTags.ts)", () => {
    // Suoming leads her own team (S6R5) and supports Hsin (S2R1): one chip, two entries, both kept on a write
    const p = new URLSearchParams("tc=s6r5ms2&r=SuomingS2R1,SuomingS6R5&x=HsinS2R1,HsinS6R5");
    expect(readResonatorFilters(p, roster)).toEqual({ include: ["Suoming"], exclude: ["Hsin"] });
    expect(chipGroups(p, roster).main).toEqual(["Suoming"]);
    expect(hashText(withResonatorFilter(p, "Aemeath", "include", roster))).toBe("tc=s6r5ms2&r=SuomingS2R1,SuomingS6R5,Aemeath&x=HsinS2R1,HsinS6R5");
    expect(hashText(withResonatorFilter(p, "Suoming", null, roster))).toBe("tc=s6r5ms2&x=HsinS2R1,HsinS6R5");
    expect(hashText(withResonatorFilter(p, "Hsin", "include", roster))).toBe("tc=s6r5ms2&r=SuomingS2R1,SuomingS6R5,Hsin");
  });

  it("keeps a resonator with one build shown and the other hidden as it is when another chip changes", () => {
    // his row menu: Suoming's teams as a support shown, the teams she leads hidden
    const p = new URLSearchParams("tc=s6r5ms2&r=SuomingS2R1&x=SuomingS6R5");
    expect(hashText(withResonatorFilter(p, "Shorekeeper", "exclude", roster))).toBe("tc=s6r5ms2&r=SuomingS2R1&x=SuomingS6R5,Shorekeeper");
    expect(hashText(withResonatorFilter(p, "Aemeath", "include", roster))).toBe("tc=s6r5ms2&r=SuomingS2R1,Aemeath&x=SuomingS6R5");
    // her own chip takes every entry of hers, in both lists
    expect(hashText(withResonatorFilter(p, "Suoming", null, roster))).toBe("tc=s6r5ms2");
    expect(hashText(withResonatorFilter(p, "Suoming", "exclude", roster))).toBe("tc=s6r5ms2&x=Suoming");
  });

  it("splits includes into Main DPS and With by who leads, unless the player said otherwise", () => {
    const p = new URLSearchParams("r=Aemeath,Lynae,Suoming&x=Mornye");
    expect(chipGroups(p, roster)).toEqual({ main: ["Aemeath", "Suoming"], with: ["Lynae"], without: ["Mornye"] });
    expect(chipGroups(p, roster, new Map([["Suoming", "with" as const]]))).toEqual({ main: ["Aemeath"], with: ["Lynae", "Suoming"], without: ["Mornye"] });
  });

  it("moves a name between r= and x= and keeps every other parameter", () => {
    const start = new URLSearchParams("tc=mine&r=Aemeath&x=ElectroRover&cb=Aemeath");
    const a = withResonatorFilter(start, "Electro Rover", "include", roster);
    expect(a.get("r")).toBe("Aemeath,ElectroRover");
    expect(a.has("x")).toBe(false);
    expect(a.get("tc")).toBe("mine");
    expect(a.get("cb")).toBe("Aemeath");
    const b = withResonatorFilter(a, "Aemeath", "exclude", roster);
    expect(b.get("r")).toBe("ElectroRover");
    expect(b.get("x")).toBe("Aemeath");
    const c = withResonatorFilter(b, "Aemeath", null, roster);
    expect(c.has("x")).toBe(false);
    expect(hashText(withResonatorFilter(new URLSearchParams(""), "Lynae", "include", roster))).toBe("r=Lynae");
    expect(hashText(new URLSearchParams("r=Aemeath,Lynae&tc=mine"))).toBe("r=Aemeath,Lynae&tc=mine");
  });

  it("lists the account's S6 resonators first, then the rest it owns, then the ones it lacks", () => {
    const account = new Map<string, OwnedInfo>([
      ["Lynae", { owned: true, sequence: 6 }],
      ["Mornye", { owned: true, sequence: 1 }],
      ["Aemeath", { owned: true, sequence: 6 }],
      ["Hsin", { owned: false, sequence: 0 }],
    ]);
    const all = pickerOptions(roster, account, "with");
    expect(all.map((o) => `${o.name}:${o.section}`)).toEqual([
      "Aemeath:0", "Electro Rover:0", "Lynae:0", // a free form the account never set up is everyone's, at S6
      "Mornye:1",
      "Hsin:2", "Shorekeeper:2", "Suoming:2",
    ]);
    expect(all.find((o) => o.name === "Electro Rover")).toMatchObject({ owned: true, assumed: true, sequence: 6 });
    expect(all.find((o) => o.name === "Mornye")).toMatchObject({ owned: true, assumed: false, sequence: 1 });
    // Main DPS offers only the resonators who lead a team
    expect(pickerOptions(roster, account, "main").map((o) => o.name)).toEqual(["Aemeath", "Hsin", "Suoming"]);
  });

  it("offers every Riley tier except My account, his default as the empty code", () => {
    expect(RILEY_TIERS.map((t) => t.code)).toEqual(["r0", "r1m", "", "s2m", "s3m", "s6m", "s6ms2", "s6r5m", "s6r5ms2", "s6r5"]);
  });

  it("keeps up with the tiers Riley's page writes (his hash.ts COST_CODE): his own Team Cost box is hidden behind the bar", () => {
    // read off his source, not imported: a tier he adds would otherwise be unreachable from the page
    const model = readFileSync(resolve(__dirname, "../../../vendor/wuwa_calc/src/page/hash.ts"), "utf8");
    const block = /const COST_CODE[^{]*\{([^}]*)\}/.exec(model)?.[1] ?? "";
    const codes = [...block.matchAll(/(\w+):\s*"([^"]*)"/g)].map((m) => ({ cost: m[1]!, code: m[2]! }));
    expect(codes.length).toBeGreaterThan(5);
    // his default (s0r1) is written as no tc= at all; My account is the bar's own button
    const want = codes.filter((c) => c.cost !== "mine").map((c) => (c.cost === "s0r1" ? "" : c.code));
    expect(RILEY_TIERS.map((t) => t.code).sort()).toEqual(want.sort());
  });

  it("hides teams with a resonator the app lacks through his own Without list, and lifts only those names again", () => {
    const withLily = rosterOf({ ...TEAMS, t3: [member("Lily", false), member("Lynae", false), member("Hsin", true)] });
    const missing = namesNotInApp(withLily, (name) => name !== "Lily");
    expect(missing).toEqual(["Lily"]);
    const start = new URLSearchParams("tc=mine&x=Mornye");
    expect(importableOnly(start, withLily, missing)).toBe(false);
    const on = withImportableOnly(start, withLily, missing, true);
    expect(on.get("x")).toBe("Mornye,Lily");
    expect(on.get("tc")).toBe("mine");
    expect(importableOnly(on, withLily, missing)).toBe(true);
    const off = withImportableOnly(on, withLily, missing, false);
    expect(off.get("x")).toBe("Mornye");
    // nothing to hide: the chip never reads as on
    expect(importableOnly(on, withLily, [])).toBe(false);
  });

  it("knows when hiding the resonators the app lacks changes nothing: My account with Teams I can field on", () => {
    const withLily = rosterOf({ ...TEAMS, t3: [member("Lily", false), member("Lynae", false), member("Hsin", true)] });
    expect(importableMatters(["Lily"], withLily, { mine: true, ownedOnly: true })).toBe(false);
    expect(importableMatters(["Lily"], withLily, { mine: true, ownedOnly: false })).toBe(true); // own=0 lists them
    expect(importableMatters(["Lily"], withLily, { mine: false, ownedOnly: true })).toBe(true); // a Riley tier
    expect(importableMatters([], withLily, { mine: false, ownedOnly: false })).toBe(false);
    // a free resonator (everyone owns it at S6) still shows at My account, so hiding it matters there too
    expect(importableMatters(["Electro Rover"], roster, { mine: true, ownedOnly: true })).toBe(true);
  });
});
