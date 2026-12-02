// Wuthering Tools+ Echo Lab — the Re-roll advisor's spare echoes (rerollSpares.ts, spareTransducers.ts `spareRerollFor`):
// which unworn echoes a resonator's block lists, the sonata chips over them and the order their answers read in; then on
// the public test account against the engine, the slot it picks and the answer it reads there.
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/echoLabAccount.json";
import { bestOwners, type EchoVerdict, type LabCharacterSummary } from "./bestOwner";
import { createLabSession, type LabAccount } from "./core";
import { bySonata, defaultSonatas, fitsASlot, rerollSparePool, rerollSpareRows, sonataOptions } from "./rerollSpares";
import type { SpareForAnswer } from "./spareRun";
import { isNoSlot, spareReroll, spareRerollFor, type SpareRerollResult } from "./spareTransducers";
import { worthwhilePlan } from "./echoLabView";

const verdict = (echoId: string, extra: Partial<EchoVerdict> = {}): EchoVerdict =>
  ({ echoId, echo: "E", set: "A", cost: 3, main: "ATK", rank: 5, lines: 5, subs: [], wornBy: [], owners: [], best: null, upgradeFor: [], legalOwners: 1, blocked: { set: 0, er: 0, heal: 0 }, potential: null, verdict: "spare", reason: "no-gain", ...extra }) as EchoVerdict;
const slot = (s: number, cost: number, set: string) => ({ slot: s, echoId: `w${s}`, echo: "W", set, cost, main: "ATK", rank: 5, lines: [], fromInventory: true });
const character = { slots: [slot(0, 4, "A"), slot(1, 3, "A"), slot(2, 3, "A"), slot(3, 1, "B"), slot(4, 1, "B")] } as unknown as LabCharacterSummary;

describe("the spares a resonator's block lists", () => {
  it("keeps unworn fully tuned 5-stars of a cost the resonator takes, and counts the rest by reason", () => {
    const echoes = [
      verdict("worn", { wornBy: [{ characterId: "X", slot: 1 } as any] }),
      verdict("held", { wornBy: [{ characterId: "X", slot: 1, build: "Saved" } as any] }),
      verdict("four", { lines: 4 }),
      verdict("purple", { rank: 4 }),
      verdict("twoCost", { cost: 2 }),
      verdict("b", { best: { gain: -0.05 } as any }),
      verdict("a", { best: { gain: -0.01 } as any }),
      verdict("stale", { wornBy: [{ characterId: "X", slot: 1, stale: true } as any] }),
    ];
    const pool = rerollSparePool(echoes, character);
    // the best as it is first; an echo whose wearer's record is stale is nobody's now
    expect(pool.candidates.map((e) => e.echoId)).toEqual(["a", "b", "stale"]);
    expect(pool.skipped).toEqual({ held: 1, unfinished: 2, noCost: 1, noFit: 0 });
  });

  it("lists only what a slot takes by the game's rules: the main-echo slot another copy of the main echo, a species once", () => {
    const sp = (s: number, cost: number, echo: string) => ({ ...slot(s, cost, "A"), echo });
    const worn = { slots: [sp(0, 4, "Main"), sp(1, 3, "T1"), sp(2, 3, "T2"), sp(3, 1, "O1"), sp(4, 1, "O2")] } as unknown as LabCharacterSummary;
    expect(fitsASlot({ cost: 4, echo: "Other4" }, worn)).toBe(false); // 4 costs fit the main-echo slot only
    expect(fitsASlot({ cost: 4, echo: "Main" }, worn)).toBe(true); // another copy of the main echo
    expect(fitsASlot({ cost: 3, echo: "T1" }, worn)).toBe(true); // in its own species' slot
    expect(fitsASlot({ cost: 3, echo: "New3" }, worn)).toBe(true);
    // a species worn in a slot of another cost closes every slot (here a 3-cost copy of a species worn as a 1 cost: none
    // in the game, but the rule reads the species, not the cost)
    expect(fitsASlot({ cost: 1, echo: "T1" }, worn)).toBe(false);
    const pool = rerollSparePool([verdict("other4", { cost: 4, echo: "Other4" }), verdict("main", { cost: 4, echo: "Main" }), verdict("new3", { cost: 3, echo: "New3" })], worn);
    expect(pool.candidates.map((e) => e.echoId).sort()).toEqual(["main", "new3"]);
    expect(pool.skipped).toEqual({ held: 0, unfinished: 0, noCost: 0, noFit: 1 });
  });

  it("offers the sets among the spares, the resonator's own first, and opens on the one it wears most", () => {
    const pool = [verdict("1", { set: "C" }), verdict("2", { set: "C" }), verdict("3", { set: "A" }), verdict("4", { set: "B" }), verdict("5", { set: null })];
    const options = sonataOptions(pool, character);
    expect(options.map((o) => [o.set, o.count, o.worn])).toEqual([["A", 1, 3], ["B", 1, 2], ["C", 2, 0]]);
    expect(defaultSonatas(options)).toEqual(["A"]);
    // 2 + 2 + 1: both pairs; nothing worn among the spares: every set
    const split = { slots: [slot(0, 4, "A"), slot(1, 3, "A"), slot(2, 3, "B"), slot(3, 1, "B"), slot(4, 1, "C")] } as unknown as LabCharacterSummary;
    expect(defaultSonatas(sonataOptions(pool, split))).toEqual(["A", "B"]);
    expect(defaultSonatas(sonataOptions([verdict("9", { set: "Z" })], character))).toEqual([]);
    expect(bySonata(pool, ["C"]).map((e) => e.echoId)).toEqual(["1", "2"]);
    expect(bySonata(pool, []).map((e) => e.echoId)).toEqual(["1", "2", "3", "4", "5"]);
  });

  it("lists the answers: equip as it is, then a re-roll that pays (most damage per Transducer), then the rest", () => {
    const plan = (expectedGain: number, cost: number) => ({ expectedGain, cost, locks: 3, lockedFields: [], rerolledFields: [4, 5], pImprove: 0.3 }) as any;
    const spare = (asIs: number, recommended: any, base = 1_000_000): SpareRerollResult => ({ asIs, advice: { base, recommended } } as any);
    const answers: Record<string, SpareForAnswer> = {
      keep: spare(-0.02, plan(0.0001, 1)),
      cheap: spare(-0.03, plan(0.01, 1)),
      dear: spare(-0.03, plan(0.015, 2)),
      equip: spare(0.004, plan(0.01, 1)),
      none: { echoId: "none", characterId: "X", noSlot: true },
      // every plan would take Energy Regen from a build whose need the app does not know: not advised, whatever it gains
      dry: { ...spare(-0.01, plan(0.05, 1)), erLoss: 10.8 } as SpareRerollResult,
      // equipping it as it is beats the worn echo even so (the Transducers tab lists those to equip, too)
      dryEquip: { ...spare(0.002, plan(0.01, 1)), erLoss: 3 } as SpareRerollResult,
      broken: { error: "boom" },
    };
    const pool = ["pending", "keep", "dear", "none", "dry", "broken", "cheap", "equip", "dryEquip"].map((id) => verdict(id));
    const rows = rerollSpareRows(pool, (id) => answers[id] ?? null, (s) => worthwhilePlan(s.advice.recommended));
    expect(rows.map((r) => [r.echo.echoId, r.kind])).toEqual([
      ["equip", "equip"], // 4,000 a rotation
      ["dryEquip", "equip"], // 2,000
      ["cheap", "reroll"], // 10,000 a rotation per Transducer
      ["dear", "reroll"], // 15,000 over 2 Transducers: 7,500
      ["keep", "keep"],
      ["dry", "erLoss"],
      ["none", "noSlot"],
      ["broken", "error"],
      ["pending", "pending"],
    ]);
    expect(rows[0]!.damage).toBeCloseTo(4000, 6);
    expect(rows[2]!.damage).toBeCloseTo(10_000, 6);
    expect(rows[3]!.damage).toBeCloseTo(7500, 6);
    expect(rows.find((r) => r.kind === "erLoss")!.plan).toBe(null);
  });
});

describe("a spare judged on one resonator, against the engine (public test account)", () => {
  it(
    "goes into a slot of its cost and reads exactly what a spare read there reads; a set the swap would break has no slot",
    async () => {
      const account = fixture as unknown as LabAccount;
      const session = createLabSession(JSON.parse(JSON.stringify(account)));
      const pass = await bestOwners(session, {}, { yieldMs: 0 });
      const who = pass.characters[0]!;
      const pool = rerollSparePool(pass.echoes, who).candidates;
      expect(pool.length).toBeGreaterThan(0);
      let read = 0;
      let blocked = 0;
      let exact = 0;
      for (const e of pool.slice(0, 6)) {
        const r = await spareRerollFor(session, e.echoId, who.id, {}, { yieldMs: 0 });
        if (isNoSlot(r)) {
          blocked += 1;
          continue;
        }
        read += 1;
        // the slot it took is one of its cost, and the answer is the plain spare read in that slot
        expect(who.slots[r.target.slot]?.cost).toBe(e.cost);
        const same = await spareReroll(session, e.echoId, r.target, {}, { yieldMs: 0 });
        expect(same.asIs).toBe(r.asIs);
        expect(same.replacedEchoId).toBe(who.slots[r.target.slot]?.echoId ?? null);
        // the slot bestOwners scored exactly for this resonator, when it did (the Transducers tab reads the spare there)
        const owner = e.owners.find((o) => o.characterId === who.id);
        if (owner) {
          exact += 1;
          expect(r.target.slot, e.echoId).toBe(owner.slot);
        }
      }
      expect(read + blocked).toBe(Math.min(6, pool.length));
      expect(read).toBeGreaterThan(0);
      expect(exact, "a spare bestOwners scored on this resonator").toBeGreaterThan(0);
    },
    120_000,
  );
});
