// Wuthering Tools+: the /rankings account bar's Main DPS / With (sub) / Without chips over Riley's role hash (87afee7: m= / r= / xm= / xr=).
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

  it("reads his roles (87afee7: m= main DPS, r= sub, xm= / xr= hidden) as real names, an include winning over an exclude", () => {
    const p = new URLSearchParams("m=Aemeath&r=ElectroRover&xm=Aemeath,Lynae&xr=Lynae&tc=mine");
    expect(readResonatorFilters(p, roster)).toEqual({ include: ["Aemeath", "Electro Rover"], exclude: ["Lynae"], main: ["Aemeath"], with: ["Electro Rover"] });
    // an older link's x= is a Without too
    expect(readResonatorFilters(new URLSearchParams("x=Mornye"), roster).exclude).toEqual(["Mornye"]);
    // a name the roster does not know is kept as written
    expect(readResonatorFilters(new URLSearchParams("r=Nobody"), roster).include).toEqual(["Nobody"]);
  });

  it("reads an entry carrying a build (r=HsinR1, a weapon by name) as its resonator, and keeps it on a write", () => {
    const p = new URLSearchParams("m=HsinR1&r=MornyeS2 Cosmic Ripples R3&xr=ElectroRoverS6R5");
    expect(chipGroups(p, roster)).toEqual({ main: ["Hsin"], with: ["Mornye"], without: ["Electro Rover"] });
    expect(hashText(withResonatorFilter(p, "Aemeath", "main", roster))).toBe("m=HsinR1,Aemeath&r=MornyeS2+Cosmic+Ripples+R3&xr=ElectroRoverS6R5");
    expect(hashText(withResonatorFilter(p, "Hsin", null, roster))).toBe("r=MornyeS2+Cosmic+Ripples+R3&xr=ElectroRoverS6R5");
  });

  it("keeps a resonator with one role shown and the other hidden as it is when another chip changes", () => {
    // his row menu: Suoming's teams as a sub shown, the teams they lead hidden
    const p = new URLSearchParams("tc=s6r5ms2&r=SuomingS2R1&xm=SuomingS6R5");
    expect(hashText(withResonatorFilter(p, "Aemeath", "main", roster))).toBe("tc=s6r5ms2&r=SuomingS2R1&xm=SuomingS6R5&m=Aemeath");
    // their own chip takes every entry of theirs, in every list
    expect(hashText(withResonatorFilter(p, "Suoming", null, roster))).toBe("tc=s6r5ms2");
    expect(hashText(withResonatorFilter(p, "Suoming", "without", roster))).toBe("tc=s6r5ms2&xm=Suoming&xr=Suoming");
  });

  it("puts each chip group in its role: Main DPS m=, With (sub) r=, Without xm= and xr=", () => {
    const p = new URLSearchParams("m=Aemeath,Suoming&r=Lynae,Suoming&xm=Mornye&xr=Mornye");
    expect(chipGroups(p, roster)).toEqual({ main: ["Aemeath", "Suoming"], with: ["Lynae", "Suoming"], without: ["Mornye"] });
    // a resonator who leads and supports goes where the player put them
    expect(hashText(withResonatorFilter(new URLSearchParams(""), "Suoming", "main", roster))).toBe("m=Suoming");
    // a lone With carries plus's mark, so the load-time translation of old links leaves it a sub (roleLinks.ts)
    expect(hashText(withResonatorFilter(new URLSearchParams(""), "Suoming", "with", roster))).toBe("r=Suoming&rl=1");
    expect(hashText(withResonatorFilter(new URLSearchParams("m=Aemeath"), "Suoming", "with", roster))).toBe("m=Aemeath&r=Suoming");
  });

  it("moves a name between the roles and keeps every other parameter; an older x= goes to both Without roles", () => {
    const start = new URLSearchParams("tc=mine&m=Aemeath&x=ElectroRover&cb=Aemeath");
    const a = withResonatorFilter(start, "Electro Rover", "with", roster);
    expect(a.get("r")).toBe("ElectroRover");
    expect(a.has("x") || a.has("xm") || a.has("xr")).toBe(false);
    expect(a.get("tc")).toBe("mine");
    expect(a.get("cb")).toBe("Aemeath");
    const b = withResonatorFilter(a, "Aemeath", "without", roster);
    expect(b.has("m")).toBe(false);
    expect([b.get("xm"), b.get("xr")]).toEqual(["Aemeath", "Aemeath"]);
    const c = withResonatorFilter(b, "Aemeath", null, roster);
    expect(c.has("xm") || c.has("xr")).toBe(false);
    expect(hashText(withResonatorFilter(new URLSearchParams("x=Lynae"), "Mornye", "main", roster))).toBe("m=Mornye&xm=Lynae&xr=Lynae");
    expect(hashText(new URLSearchParams("r=Aemeath,Lynae&tc=mine"))).toBe("r=Aemeath,Lynae&tc=mine");
  });

  it("offers leaders for Main DPS and resonators fielded as a sub for With (sub)", () => {
    const none = new Map<string, OwnedInfo>();
    expect(pickerOptions(roster, none, "main").map((o) => o.name).sort()).toEqual(["Aemeath", "Hsin", "Suoming"]);
    expect(pickerOptions(roster, none, "with").map((o) => o.name).sort()).toEqual(["Electro Rover", "Lynae", "Mornye", "Shorekeeper", "Suoming"]);
  });

  it("lists the account's S6 resonators first, then the rest it owns, then the ones it lacks", () => {
    const account = new Map<string, OwnedInfo>([
      ["Lynae", { owned: true, sequence: 6 }],
      ["Mornye", { owned: true, sequence: 1 }],
      ["Aemeath", { owned: true, sequence: 6 }],
      ["Hsin", { owned: false, sequence: 0 }],
    ]);
    const all = pickerOptions(roster, account, "without");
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
    // an older x= is moved into both of his Without roles (87afee7) on the write
    expect([on.get("xm"), on.get("xr"), on.get("x")]).toEqual(["Mornye,Lily", "Mornye,Lily", null]);
    expect(on.get("tc")).toBe("mine");
    expect(importableOnly(on, withLily, missing)).toBe(true);
    const off = withImportableOnly(on, withLily, missing, false);
    expect([off.get("xm"), off.get("xr")]).toEqual(["Mornye", "Mornye"]);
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
