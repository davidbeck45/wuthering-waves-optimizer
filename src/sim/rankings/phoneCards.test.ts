// Wuthering Tools+: /rankings on a phone (the card list) and the detail page's member strip — the pure part.
import { describe, expect, it } from "vitest";
import { compareScale } from "./compareColumn";
import {
  buildStatus,
  cardMemberOf,
  initialsOf,
  investmentToken,
  mainFirst,
  ownByRileyName,
  ownStatus,
  rankToken,
  tableOrder,
  teamCards,
  type ComboLike,
  type MemberLike,
  type RunRowLike, loopSeconds,
  memberDamageOf,
  memberFigure,
  memberShareText,
} from "./phoneCards";
import { RARITY } from "./rileyNames";

const LIMITED: number = RARITY.Limited;
const STANDARD: number = RARITY.FreeS0;
const FREE: number = RARITY.FreeS6;
const member = (name: string, mainDps = false, tier = LIMITED, mode?: string): MemberLike => ({
  name,
  color: "#888888",
  mainDps,
  loadout: { resonator: { tier }, mode: mode ? { name: mode } : null },
});
const combo = (sequence: number, weapon: string, refinement = 1, weaponTier = LIMITED, extra: Partial<ComboLike> = {}): ComboLike => ({
  key: `0.0.0.s${sequence}.r${refinement - 1}`,
  sequence,
  weapon: { name: `${weapon} R${refinement}`, refinement, tier: weaponTier },
  ...extra,
});
// his rows list the supports first: index 0 is Slot 3, the main DPS sits in Slot 1
const run = (teamKey: string, damage: number, seconds: number, combos?: ComboLike[], sectionSeconds = [25, 25.4, 26.2]): RunRowLike => ({
  teamKey,
  members: [member("Shorekeeper"), member("Suoming"), member("Hsin", true, LIMITED, "Resonance Mode - Unison")],
  combo: combos ?? [combo(0, "Variation", 1, STANDARD), combo(0, "Unspoken Rue"), combo(0, "Blooming Jadehaven")],
  sectionTotals: [damage, damage, damage, damage],
  seconds,
  sectionSeconds,
});

describe("investment tokens (his table's rankToken)", () => {
  it("reads a standard or 4★ weapon at R1 as R0 (no signature), a signature or any higher rank as itself", () => {
    expect(rankToken(1, false)).toBe("R0");
    expect(rankToken(1, true)).toBe("R1");
    expect(rankToken(5, false)).toBe("R5");
    // a compared refine reads its rank whatever the weapon
    expect(rankToken(1, false, true)).toBe("R1");
    expect(investmentToken(6, 1, true)).toBe("S6R1");
    expect(investmentToken(0, 1, false)).toBe("S0R0");
  });
});

describe("members", () => {
  it("numbers his slots from the end, labels a Resonance Mode by its last word, and keeps the weapon without its rank", () => {
    const r = run("t0", 1000, 100);
    const m = r.members.map((x, j) => cardMemberOf(x, r.combo[j]!, j, r.members.length));
    expect(m.map((x) => x.slot)).toEqual([3, 2, 1]);
    expect(m[2]).toMatchObject({ name: "Hsin", label: "Hsin (Unison)", mode: "Unison", appKey: "Hsin", mainDps: true, token: "S0R1", weapon: "Blooming Jadehaven", limitedWeapon: true });
    expect(m[0]).toMatchObject({ token: "S0R0", limitedWeapon: false, free: false, subs: "" });
    const rover = cardMemberOf(member("Aero Rover", false, FREE), combo(6, "Bloodpact's Pledge", 1, LIMITED, { highSubs: true }), 0, 3);
    expect(rover).toMatchObject({ appKey: "RoverAeroFemale", free: true, subs: "h", token: "S6R1", mode: "", label: "Aero Rover" });
    expect(cardMemberOf(member("Lupa"), combo(3, "Wildfire Mark", 1, LIMITED, { mySubs: true, highSubs: true }), 0, 3).subs).toBe("u");
  });

  it("puts the main DPS first, then the rest from Slot 1's side (his rows are support-first)", () => {
    const at = (name: string, slot: number, mainDps = false) => ({ name, slot, mainDps });
    expect(mainFirst([at("Mornye", 3), at("Lynae", 2), at("Aemeath", 1, true)]).map((m) => m.name)).toEqual(["Aemeath", "Lynae", "Mornye"]);
    expect(mainFirst([at("A", 3), at("B", 2, true), at("C", 1)]).map((m) => m.name)).toEqual(["B", "C", "A"]);
    // a dual-DPS team keeps both mains ahead, in slot order
    expect(mainFirst([at("A", 3), at("B", 2, true), at("C", 1, true)]).map((m) => m.name)).toEqual(["C", "B", "A"]);
  });
});

describe("table order", () => {
  it("is best first with one row per team, and leaves out a row with no run yet", () => {
    const runs: Record<string, RunRowLike> = { a: run("t0", 1000, 100), b: run("t1", 3000, 100), c: run("t2", 2000, 100) };
    const ordered = tableOrder([{ key: "a" }, { key: "b" }, { key: "c" }, { key: "gone" }], (k) => runs[k], "dpr");
    expect(ordered.map((o) => o.key)).toEqual(["b", "c", "a"]);
    expect(ordered[0]!.figure).toBe(3000);
  });

  it("nests a compare's rows inside their team, the team standing where its best row would", () => {
    // t0 at S0 and S2 (a sequence compare), t1 in between: t0's S0 row stays with its own team
    const s0 = run("t0", 1000, 100);
    const s2 = run("t0", 3000, 100, [combo(0, "Variation", 1, STANDARD), combo(0, "Unspoken Rue"), { ...combo(2, "Blooming Jadehaven"), key: "0.0.0.s2.r0" }]);
    const other = run("t1", 2000, 100);
    const runs: Record<string, RunRowLike> = { s0, s2, other };
    expect(tableOrder([{ key: "s0" }, { key: "other" }, { key: "s2" }], (k) => runs[k], "dpr").map((o) => o.key)).toEqual(["s2", "s0", "other"]);
  });

  it("ranks by DPS over the run's seconds in DPS mode", () => {
    const runs: Record<string, RunRowLike> = { slow: run("t0", 1000, 400), fast: run("t1", 900, 100) };
    expect(tableOrder([{ key: "slow" }, { key: "fast" }], (k) => runs[k], "dpr").map((o) => o.key)).toEqual(["slow", "fast"]);
    const dps = tableOrder([{ key: "slow" }, { key: "fast" }], (k) => runs[k], "dps");
    expect(dps.map((o) => o.key)).toEqual(["fast", "slow"]);
    expect(dps[0]!.figure).toBe(36); // 3,600 damage over 100 s
  });

  it("stands the rows the player pinned (his pinnedRows, hash pin=) above the rest, best first among themselves", () => {
    const runs: Record<string, RunRowLike> = { a: run("t0", 3000, 100), b: run("t1", 1000, 100), c: run("t2", 2000, 100), d: run("t3", 500, 100) };
    const pinned = new Set(["b", "d"]);
    const ordered = tableOrder([{ key: "a" }, { key: "b" }, { key: "c" }, { key: "d" }], (k) => runs[k], "dpr", (k) => pinned.has(k));
    expect(ordered.map((o) => [o.key, !!o.pinned])).toEqual([["b", true], ["d", true], ["a", false], ["c", false]]);
    // the card says so, and its share is still of the top row
    const cards = teamCards(ordered, compareScale(ordered.map((o) => o.figure)), "dpr");
    expect(cards.map((c) => [c.rank, c.pinned, c.share])).toEqual([[1, true, "33.3%"], [2, true, "16.6%"], [3, false, "100.0%"], [4, false, "66.6%"]]);
  });
});

describe("cards", () => {
  it("carries a fight that threw (his errored row: figures 0, his words in `error`) so the card can say so instead of a bare 0", () => {
    const words = "Hsin: Basic 1 is cast where it isn't valid — it needs a stack";
    const thrown: RunRowLike = { ...run("t1", 0, 0, undefined, []), sectionTotals: [], error: words };
    const ordered = tableOrder([{ key: "a" }, { key: "b" }], (k) => (k === "a" ? run("t0", 2000, 100) : thrown), "dpr");
    const cards = teamCards(ordered, compareScale(ordered.map((o) => o.figure)), "dpr");
    expect(cards.map((c) => [c.key, c.error])).toEqual([["a", null], ["b", words]]);
    expect(cards[1]!.loop).toBeNull();
  });

  it("numbers the cards, reads each as a share of the top row with the main DPS first, and keeps the loop time for DPR only", () => {
    const runs: Record<string, RunRowLike> = { a: run("t0", 2000, 100), b: run("t1", 1500, 100) };
    const ordered = tableOrder([{ key: "a" }, { key: "b" }], (k) => runs[k], "dpr");
    const cards = teamCards(ordered, compareScale(ordered.map((o) => o.figure)), "dpr");
    expect(cards.map((c) => [c.rank, c.key, c.share])).toEqual([[1, "a", "100.0%"], [2, "b", "75.0%"]]);
    expect(cards[0]!.members.map((m) => m.name)).toEqual(["Hsin", "Suoming", "Shorekeeper"]);
    // his table's subscript since 4745416: the first four rotations' average, cut to one decimal — the cards read 25.8 s
    // (the second rotation) where his table read 26.4 s for David's second row (Aemeath + Lynae + Mornye)
    expect(cards[0]!.loop).toBe(25.5);
    expect(teamCards(tableOrder([{ key: "a" }], () => run("a", 1000, 100, undefined, [24.5]), "dpr"), compareScale([1000]), "dpr")[0]!.loop).toBe(24.5);
    expect(loopSeconds([25, 26, 27, 28, 99])).toBe(26.5);
    expect(loopSeconds([26.38, 26.38])).toBe(26.3);
    expect(loopSeconds([])).toBeNull();
    expect(cards[0]!.strength).toBe(1);
    expect(cards[1]!.strength).toBe(0);
    const dps = teamCards(tableOrder([{ key: "a" }], (k) => runs[k], "dps"), compareScale([80]), "dps");
    expect(dps[0]!.loop).toBeNull();
  });

  it("measures every card against a pinned row when one is pinned", () => {
    const runs: Record<string, RunRowLike> = { a: run("t0", 2000, 100), b: run("t1", 1000, 100) };
    const ordered = tableOrder([{ key: "a" }, { key: "b" }], (k) => runs[k], "dpr");
    const cards = teamCards(ordered, compareScale([2000, 1000], 1000), "dpr");
    expect(cards.map((c) => c.share)).toEqual(["200.0%", "100.0%"]);
    expect(cards[0]!.width).toBe(1);
  });

  it("asks whether a member's refine is compared for the rank token", () => {
    const runs: Record<string, RunRowLike> = { a: run("t0", 2000, 100) };
    const ordered = tableOrder([{ key: "a" }], (k) => runs[k], "dpr");
    const cards = teamCards(ordered, compareScale([2000]), "dpr", (_, j) => j === 0);
    expect(cards[0]!.members.find((m) => m.name === "Shorekeeper")!.token).toBe("S0R1");
  });
});

describe("against the account", () => {
  const row = { name: "Hsin", sequence: 2, refinement: 1, weapon: "Blooming Jadehaven", limitedWeapon: true, free: false };
  const owns = (sequence: number, weapon: string | null, refinement = 1) => ({ owned: true, sequence, refinement, weapon });

  it("counts a free resonator the account never set up as owned at S6, and says when one is not owned", () => {
    expect(ownStatus({ ...row, name: "Aero Rover", free: true }, undefined, false)).toMatchObject({ kind: "assumed", own: "S6" });
    expect(ownStatus(row, { owned: false, sequence: 0, refinement: 1, weapon: null }, false)).toMatchObject({ kind: "missing", text: "not owned", own: null });
    expect(ownStatus(row, null, true).title).toContain("S0R1");
  });

  it("under My account the row already runs the account's own state", () => {
    expect(ownStatus(row, owns(0, "Variation", 3), true)).toMatchObject({ kind: "same", text: "✓", own: "S0R3" });
  });

  it("under one of Riley's tiers says whether the account reaches the row's sequence and signature", () => {
    expect(ownStatus(row, owns(2, "BloomingJadehaven"), false)).toMatchObject({ kind: "same", text: "✓" });
    expect(ownStatus(row, owns(6, "BloomingJadehaven", 2), false)).toMatchObject({ kind: "above", text: "✓ S6R2" });
    expect(ownStatus(row, owns(0, "BloomingJadehaven"), false)).toMatchObject({ kind: "below", text: "you S0", own: "S0R1" });
    expect(ownStatus(row, owns(0, "BloomingJadehaven"), false).weaponGap).toBeUndefined();
    const noSig = ownStatus(row, owns(2, "Variation", 5), false);
    expect(noSig).toMatchObject({ kind: "below", text: "no sig", weaponGap: "other" });
    expect(noSig.title).toContain("another weapon than Blooming Jadehaven");
    expect(ownStatus(row, owns(0, "Variation"), false)).toMatchObject({ kind: "below", text: "you S0 · no sig", weaponGap: "other" });
    expect(ownStatus({ ...row, refinement: 5 }, owns(2, "BloomingJadehaven", 1), false)).toMatchObject({ kind: "below", text: "you R1", weaponGap: "rank" });
    // a standard weapon the row runs is never a gap
    expect(ownStatus({ ...row, weapon: "Variation", limitedWeapon: false }, owns(2, "Cosmic Ripples"), false).kind).toBe("same");
  });

  it("reads the build off the echoes on the build the calculator runs", () => {
    const five = ["a", "b", "c", "d", "e"];
    expect(buildStatus({ ...owns(0, "x"), echoes: five })).toMatchObject({ kind: "full", text: "build", echoes: 5 });
    expect(buildStatus({ ...owns(0, "x"), echoes: ["a", null, "c", null, null] })).toMatchObject({ kind: "partial", text: "2/5 echoes" });
    expect(buildStatus({ ...owns(0, "x"), echoes: [null, null, null, null, null] })).toMatchObject({ kind: "none", text: "no build" });
    expect(buildStatus({ owned: false, sequence: 0, refinement: 1, weapon: null, echoes: five }).kind).toBe("missing");
    expect(buildStatus(undefined).kind).toBe("missing");
  });

  it("maps the account by Riley's names, the owned Rover gender winning", () => {
    const map = ownByRileyName({
      RoverAeroFemale: { rileyName: "Aero Rover", owned: false, sequence: 0, refinement: 1, weapon: null },
      RoverAeroMale: { rileyName: "Aero Rover", owned: true, sequence: 6, refinement: 1, weapon: "Emerald of Genesis" },
      Lupa: { rileyName: "Lupa", owned: true, sequence: 3, refinement: 1, weapon: "WildfireMark" },
    });
    expect(map.get("Aero Rover")?.weapon).toBe("Emerald of Genesis");
    expect(map.get("Lupa")?.sequence).toBe(3);
  });
});

describe("initials for a portrait that did not load", () => {
  it("takes two words' initials, or a single name's first two letters", () => {
    expect(initialsOf("Aero Rover")).toBe("AR");
    expect(initialsOf("Lupa")).toBe("Lu");
  });
});

describe("each member's own damage (his Personal column)", () => {
  // three complete rotations; "Tune Break" is his non-member slot (TUNE_BREAK_ENEMY), never a member
  const sections = [
    { Hsin: 700, Suoming: 200, Shorekeeper: 60, "Tune Break": 40 },
    { Hsin: 800, Suoming: 250, Shorekeeper: 70, "Tune Break": 80 },
    { Hsin: 751, Suoming: 199, Shorekeeper: 50, "Tune Break": 0 },
  ];
  const totals = sections.map((o) => Object.values(o).reduce((a, b) => a + b, 0)); // 1000, 1200, 1000
  const withMaps = (): RunRowLike => ({
    ...run("t0", 0, 120),
    sectionTotals: totals,
    sectionBySlot: sections.map((o) => new Map(Object.entries(o))),
    fightTotal: 4000,
    fightBySlot: new Map([["Hsin", 2900], ["Suoming", 800], ["Shorekeeper", 200], ["Tune Break", 100]]),
  });

  it("reads a member's DPR as his personalFigure does: their damage over every rotation, averaged and floored", () => {
    const d = memberDamageOf(withMaps(), "Hsin")!;
    // (700 + 800 + 751) / 3 = 750.33 → 750 of the team's floor(3200 / 3) = 1066
    expect(d.dpr).toBe(750);
    expect(d.dprShare).toBeCloseTo(750 / 1066, 10);
    // the fight's split over its seconds (120 in this fixture): 2900 / 120 = 24.17 → 24 of floor(4000 / 120) = 33
    expect(d.dps).toBe(24);
    expect(d.dpsShare).toBeCloseTo(24 / 33, 10);
    expect(memberDamageOf(withMaps(), "Shorekeeper")!.dpr).toBe(60);
  });

  it("reads a shipped solve's [name, damage] pairs the same as the Maps of a run in memory", () => {
    const pairs: RunRowLike = { ...withMaps(), sectionBySlot: sections.map((o) => Object.entries(o)), fightBySlot: [["Hsin", 2900], ["Suoming", 800]] };
    expect(memberDamageOf(pairs, "Hsin")).toEqual(memberDamageOf(withMaps(), "Hsin"));
    expect(memberDamageOf(pairs, "Suoming")!.dpr).toBe(216);
  });

  it("has no DPS split on an older solve without the fight's total, and nothing at all without the sections", () => {
    const old = { ...withMaps(), fightTotal: undefined, fightBySlot: undefined };
    expect(memberDamageOf(old, "Hsin")!.dps).toBeNull();
    expect(memberFigure(memberDamageOf(old, "Hsin"), "dps")).toBeNull();
    expect(memberFigure(memberDamageOf(old, "Hsin"), "dpr")).toEqual({ figure: 750, share: 750 / 1066 });
    expect(memberDamageOf(run("t0", 1000, 100), "Hsin")).toBeNull();
    // a member the run never names deals nothing
    expect(memberDamageOf(withMaps(), "Lupa")!.dpr).toBe(0);
  });

  it("puts the figure on every card's members, in the mode the list reads", () => {
    const runs: Record<string, RunRowLike> = { a: withMaps() };
    const ordered = tableOrder([{ key: "a" }], (k) => runs[k], "dpr");
    const cards = teamCards(ordered, compareScale(ordered.map((o) => o.figure)), "dpr");
    const hsin = cards[0]!.members[0]!;
    expect(hsin.name).toBe("Hsin");
    expect(memberFigure(hsin.damage, "dpr")!.figure).toBe(750);
    expect(memberFigure(hsin.damage, "dps")!.figure).toBe(24);
    // members alone (the detail strip's call) carry it when handed the run
    expect(cardMemberOf(member("Hsin", true), combo(0, "Blooming Jadehaven"), 2, 3, false, withMaps()).damage!.dpr).toBe(750);
    expect(cardMemberOf(member("Hsin", true), combo(0, "Blooming Jadehaven"), 2, 3).damage).toBeNull();
  });

  it("words a share in whole percents, a sliver as <1%", () => {
    expect(memberShareText(0.8512)).toBe("85%");
    expect(memberShareText(0.004)).toBe("<1%");
    expect(memberShareText(0)).toBe("0%");
    expect(memberShareText(1)).toBe("100%");
  });
});
