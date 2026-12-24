import { describe, expect, it } from "vitest";
import { accountOwnedSet, ownedLine, RARITY_FREE_S6, readTicks, rosterOf, someNames, ticksFor, triesOnOpen } from "./ownedSet";
import { rankingsTargetOf } from "./links";
import { RARITY } from "../rankings/rileyNames";

const LIMITED = 0;
const FREE_S2 = 2;
const FREE_S0 = 3;
const roster = [
  { name: "Carlotta", rarity: LIMITED },
  { name: "Verina", rarity: LIMITED },
  { name: "Jianxin", rarity: FREE_S2 },
  { name: "Encore", rarity: FREE_S0 },
  { name: "Sanhua", rarity: RARITY_FREE_S6 },
  { name: "Havoc Rover", rarity: RARITY_FREE_S6 },
  { name: "Shorekeeper", rarity: LIMITED },
];
const own = (...names: string[]) => Object.fromEntries(names.map((n) => [n, { owned: true }]));

describe("the account's set (Roster value)", () => {
  it("is what the account owns plus the 4-stars and Rover forms his engine counts as everyone's", () => {
    expect(accountOwnedSet(roster, { ...own("Carlotta"), Shorekeeper: { owned: false } }))
      .toEqual(["Carlotta", "Havoc Rover", "Sanhua"]);
  });
  it("ticks his free 5-stars and Verina only when the account has them", () => {
    expect(accountOwnedSet(roster, own("Carlotta", "Encore", "Verina"))).toEqual(["Carlotta", "Encore", "Havoc Rover", "Sanhua", "Verina"]);
    expect(accountOwnedSet(roster, own("Carlotta"))).not.toContain("Jianxin");
  });
  it("is null with nothing set up, so his default stands", () => {
    expect(accountOwnedSet(roster, {})).toBeNull();
    expect(accountOwnedSet(roster, { Carlotta: { owned: false } })).toBeNull();
  });
  it("reads FreeS6 as the number his engine gives it", () => {
    expect(RARITY_FREE_S6).toBe(RARITY.FreeS6);
  });
  it("reads his roster off his teams", () => {
    const m = (name: string, tier: number) => ({ name, loadout: { resonator: { tier } } });
    expect(rosterOf({ t1: [m("Carlotta", 0), m("Sanhua", 1)], t2: [m("Sanhua", 1), m("Verina", 0)] }))
      .toEqual([{ name: "Carlotta", rarity: 0 }, { name: "Sanhua", rarity: 1 }, { name: "Verina", rarity: 0 }]);
  });
});

describe("who decides the ticks", () => {
  const A = ["Carlotta", "Havoc Rover", "Sanhua"];
  /** what an open does: the tries kept, and the ticks written for Riley's page */
  const open = (account: string[], kept: string[] | null, ticks: string[] | null, applied: string[] | null) => {
    const tries = triesOnOpen(account, kept, ticks, applied);
    return { tries, ticks: ticksFor(account, tries, []) };
  };
  it("first open: the account's set, nothing tried", () => {
    expect(open(A, null, null, null)).toEqual({ tries: [], ticks: A });
  });
  it("a restored backup without plus's record (ticks alone): whoever the account has is ticked, not read as the player's own", () => {
    expect(open(A, null, ["Carlotta"], null)).toEqual({ tries: [], ticks: A });
  });
  it("an old list's extra ticks are the pulls to try, once; the kept tries decide after", () => {
    expect(open(A, null, ["Phoebe", "Carlotta"], null)).toEqual({ tries: ["Phoebe"], ticks: [...A, "Phoebe"].sort() });
    expect(open(A, [], ["Phoebe", "Carlotta"], null)).toEqual({ tries: [], ticks: A });
  });
  it("someone plus had ticked and the account no longer has is not a pull to try", () => {
    expect(open(["Sanhua"], null, A, A)).toEqual({ tries: [], ticks: ["Sanhua"] });
  });
  it("a new resonator is ticked at the next open and leaves the tries by itself; the others stay", () => {
    expect(open([...A, "Phoebe"].sort(), ["Hsin", "Phoebe"], A, null)).toEqual({ tries: ["Hsin"], ticks: ["Carlotta", "Havoc Rover", "Hsin", "Phoebe", "Sanhua"] });
  });
  it("an owned one unticked is left out of this visit's ticks only", () => {
    expect(ticksFor(A, ["Phoebe"], ["Sanhua"])).toEqual(["Carlotta", "Havoc Rover", "Phoebe"]);
    expect(readTicks(A, ["Carlotta", "Havoc Rover", "Phoebe"])).toEqual({ kind: "account", owned: 3, tries: ["Phoebe"], out: ["Sanhua"] });
    expect(open(A, ["Phoebe"], ["Carlotta", "Havoc Rover", "Phoebe"], null).ticks).toContain("Sanhua");
  });
  it("says who is the account's, who is tried and who is left out", () => {
    expect(ownedLine(readTicks(A, A))).toBe("Your account's 3 resonators. Tick another to try a pull.");
    expect(ownedLine(readTicks(A, [...A, "Phoebe"]))).toBe("Your account's 3 resonators, and 1 you are trying: Phoebe.");
    expect(ownedLine(readTicks(A, ["Carlotta", "Havoc Rover"]))).toBe("Your account's 3 resonators. Left out for this visit: Sanhua.");
    expect(ownedLine(readTicks(A, A), 2)).toBe("Your account's 3 resonators, 2 of them not set up. Tick another to try a pull.");
    expect(ownedLine({ kind: "none" })).toMatch(/^Riley's default roster is ticked/);
    expect(ownedLine({ kind: "reset" })).toContain("Reset account");
  });
  it("names three at most, then counts", () => {
    expect(someNames(["A"])).toBe("A");
    expect(someNames(["A", "B", "C"])).toBe("A, B and C");
    expect(someNames(["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more");
  });
});

describe("his relative links inside the app", () => {
  it("send a team or his comparison page to /rankings", () => {
    expect(rankingsTargetOf("./team#tc=s6r5&t=abc")).toBe("/rankings#tc=s6r5&t=abc");
    expect(rankingsTargetOf("./#tc=r1")).toBe("/rankings#tc=r1");
    expect(rankingsTargetOf("./")).toBe("/rankings");
    expect(rankingsTargetOf("https://github.com/x")).toBeNull();
    expect(rankingsTargetOf("./images/a.webp")).toBeNull();
  });
});
