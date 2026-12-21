// @vitest-environment node
// A resonator chip on /rankings under every Team Cost, against Riley's real engine (vendor/wuwa_calc, loaded the way
// the CLI loads it). Since his 1cf521c a chip is the bare resonator in one role ("Sigrika (main)"), whatever the tier:
// plus's costTags.ts (a bare name mended to the cost's build or builds, carried from tier to tier) had nothing left to
// do and went. These are the promises it kept for the player, held now by his model alone. David's phone, 2026-12-05:
// Main DPS Sigrika at S6R5 DPS · S2R1 supports listed "0 teams".
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { SYNTHETIC_ACCOUNT } from "../engine/__fixtures__/syntheticAccount";
import { rileyHeadless } from "../engine/rileyNode";
import { ownBuildHash } from "./ownBuildLinks";
import { rankIsNamed } from "./phoneCards";
import { RARITY } from "./rileyNames";

/* eslint-disable @typescript-eslint/no-explicit-any */
let S: any;
let M: any;
let teams: [string, any[]][];
let leaders: string[];
beforeAll(async () => {
  const h = await rileyHeadless(SYNTHETIC_ACCOUNT);
  S = h.engine.solver;
  M = h.engine.model;
  teams = Object.entries(M.TEAMS) as [string, any[]][];
  leaders = [...new Set(teams.flatMap(([, ms]) => ms.filter((m) => m.mainDps).map((m) => m.name as string)))].sort();
}, 120_000);
afterEach(() => {
  M.resonatorFilters.clear();
  M.filters.cost = "s0r1";
});

/** the teams his table would solve with `chips` as the only filters under `cost` */
function wanted(cost: string, chips: [string, "include" | "exclude"][]): string[] {
  M.filters.cost = cost;
  M.resonatorFilters.clear();
  for (const [tag, mode] of chips) M.resonatorFilters.set(tag, mode);
  return teams.filter(([key, ms]) => M.teamWanted(key, ms)).map(([key]) => key).sort();
}
const leads = (ms: any[], name: string): boolean => ms.some((m) => m.name === name && m.mainDps);
/** a sweep over every leader and cost runs the whole team list a few hundred times: seconds on CI's two cores */
const SWEEP = 120_000;
const costs = (): string[] => (S.TEAM_COSTS as string[]).filter((c) => c !== "mine");

describe("a Main DPS chip", () => {
  it("lists teams they lead, and only those, under every tier: the tier never empties it", () => {
    for (const cost of costs()) {
      for (const name of leaders) {
        const got = wanted(cost, [[`${name} (main)`, "include"]]);
        const fieldable = teams.some(([, ms]) => leads(ms, name) && ms.every((m) => S.hasBuild(m, M.filters)));
        if (fieldable) expect(got.length, `${name} at ${cost}`).toBeGreaterThan(0);
        for (const key of got) expect(leads(M.TEAMS[key], name), `${key} for ${name} at ${cost}`).toBe(true);
      }
    }
  }, SWEEP);

  it("is the same chip on every tier, so a tier picked in the account bar leaves it as set", () => {
    // the chip names no level or weapon: nothing to carry from one tier to the next
    for (const cost of costs()) {
      M.filters.cost = cost;
      expect(M.memberBare(M.memberNamed("Sigrika", true))).toBe("Sigrika (main)");
    }
  });
});

describe("a Without chip", () => {
  it("hides every team that fields them in that role and no other", () => {
    for (const name of leaders.slice(0, 6)) {
      const got = wanted("s6r5mdps_s2r1", [[`${name} (main)`, "exclude"]]);
      for (const key of got) expect(leads(M.TEAMS[key], name), `${key} still listed`).toBe(false);
    }
  }, SWEEP);
});

describe("a tag an older link or saved view wrote", () => {
  it("reads as its bare chip, with a cost chip only where it names a build beside the cost's own", () => {
    M.filters.cost = "s0r1";
    // production wrote the cost's own build at S0R1: "Sigrika R1" (no S0 then); his reader takes it as the chip alone
    for (const old of ["Sigrika R1 (main)", "Sigrika S0R1 (main)"]) {
      expect(M.splitTag(old), old).toEqual({ who: "Sigrika (main)", show: null });
    }
    // a build of the player's own picking stays as a cost chip beside it
    const mine = M.splitTag("Sigrika S2R1 (main)");
    expect(mine.who).toBe("Sigrika (main)");
    expect(mine.show).toMatchObject({ resonator: "Sigrika", on: "rank" });
  });

  it("names the cost's own build as the bare chip alone under every tier: one chip, no second build beside it", () => {
    // his `splitTag()` alone reads a grant-holding main DPS's standard weapon at the rank of a member without the grant
    // (`#m=CalcharoS6&tc=s6r5m` listed every team twice); ownBuildLinks.ts hands him the bare name first
    const byName = new Map([...(M.RESONATOR_NAME_BY_COMPACT as Map<string, string>)].map(([c, n]) => [n, c]));
    const costOf = (code: string | null): string => code!;
    for (const cost of costs()) {
      M.filters.cost = cost;
      for (const name of leaders) {
        const m = M.memberNamed(name, true);
        const b = S.costBuild(m, cost, true);
        if (!b) continue;
        const tag = M.joinTag(name, b.sequence, M.weaponPart(m, m.loadout.refinements[b.weapon][b.refine], cost), true);
        const compact = byName.get(name)! + tag.slice(name.length, -" (main)".length).replace(/ /g, "");
        const read = new URLSearchParams(ownBuildHash(M, S, `#m=${compact}&tc=${cost}`, costOf).slice(1)).get("m")!;
        const asTag = read === byName.get(name) ? `${name} (main)` : tag;
        expect(M.splitTag(asTag), `${tag} at ${cost}`).toEqual({ who: `${name} (main)`, show: null });
      }
    }
  }, SWEEP);

  it("leaves a build of the player's own picking in the link for his reader", () => {
    const costOf = (code: string | null): string => code!;
    // another weapon than the tier's own is a pick of the player's
    const m = M.memberNamed("Calcharo", true);
    const other = (m.loadout.refinements.flat() as any[]).map((w) => M.weaponPart(m, w, "s6r5mdps") as string).find((part) => part && part !== "R5");
    expect(other).toBeTruthy();
    const picked = `#m=${encodeURIComponent(`CalcharoS6 ${other}`)}&tc=s6r5mdps`;
    expect(ownBuildHash(M, S, picked, costOf)).toBe(picked);
    // a level out of the main DPS's reach (S2 under S6R5 DPS): production settled it to the tier's S6
    expect(ownBuildHash(M, S, "#m=CalcharoS2&tc=s6r5mdps", costOf)).toBe("#m=Calcharo&tc=s6r5mdps");
    expect(ownBuildHash(M, S, "#m=Calcharo&tc=s6r5mdps", costOf)).toBe("#m=Calcharo&tc=s6r5mdps");
    expect(ownBuildHash(M, S, "#m=CalcharoS6&tc=s6r5mdps", costOf)).toBe("#m=Calcharo&tc=s6r5mdps");
    // production settled a level out of reach to the tier's: "Sigrika R1" at S2R1 DPS was Sigrika S2R1 (22 teams)
    expect(ownBuildHash(M, S, "#m=Sigrika%20R1&tc=s2r1mdps", costOf)).toBe("#m=Sigrika&tc=s2r1mdps");
    expect(ownBuildHash(M, S, "#m=SigrikaS2R1&tc=s2r1mdps", costOf)).toBe("#m=Sigrika&tc=s2r1mdps");
    // the tier's other cost build (no grant): production's link for Sigrika's led teams at S6R5 DPS · S2R1 supports
    expect(ownBuildHash(M, S, "#tc=s6r5mdps_s2r1&m=SigrikaS2R1", costOf)).toBe("#tc=s6r5mdps_s2r1&m=Sigrika");
  });
});

// his d8369cf: a shown rank is printed only where his tag names the weapon. The phone card and the member strip read the
// same question, so a card and his table never name a member's build two ways.
describe("a weapon's rank beside a cost chip", () => {
  afterEach(() => { M.filters.scoped = []; });
  it("is named exactly where his own label names it: the standard weapon the cost hands out stays without", () => {
    let bare = 0, named = 0;
    for (const cost of ["s0r0", "s6r5mdps"]) {
      M.filters.cost = cost;
      for (const name of leaders) {
        const m = M.memberNamed(name, true);
        const b = S.costBuild(m, cost, true);
        if (!b) continue;
        for (const [w, ranks] of (m.loadout.refinements as any[][]).entries()) {
          for (const [r, weapon] of ranks.entries()) {
            // a signature or a limited weapon reads its rank with or without the chip
            if (weapon.tier === RARITY.Limited || S.weaponBase(weapon) === M.signatureOf(m)) continue;
            const combo = S.comboOf(m.loadout, S.fitPick(m.loadout, { weapon: w, echo: 0, mainstat: 0, sequence: b.sequence, refine: r, matrix: false, highSubs: false }));
            M.filters.scoped = [{ resonator: name, on: "rank", value: S.rankValue(weapon.name, combo.sequence), axis: "refines" }];
            const his = /R\d$/.test(M.memberLabel(m, combo, false));
            expect(rankIsNamed(S, M, m, combo), `${name} ${weapon.name} at ${cost}`).toBe(his);
            if (his) named++; else bare++;
          }
        }
      }
    }
    expect(bare, "weapons his label leaves bare").toBeGreaterThan(0);
    expect(named, "weapons his label names").toBeGreaterThan(0);
  }, SWEEP);
});
