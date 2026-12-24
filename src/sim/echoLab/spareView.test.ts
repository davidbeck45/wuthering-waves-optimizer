// Wuthering Tools+ Echo Lab — the spare echoes' pure half (spareView.ts): which spares are candidates, their rows, the
// sentence that sets the best spare beside the best equipped echo.
import { describe, expect, it } from "vitest";
import type { EchoVerdict } from "./bestOwner";
import type { LockPlan, RerollAdviceResult } from "./rerollAdvice";
import type { SpareRerollResult } from "./spareTransducers";
import { transducerRows } from "./transducerRank";
import { asIsText, betterAsIs, sameSlotAbove, sameSlotHidden, skippedText, spareCandidates, spareCompareText, spareEquipFirst, spareRows } from "./spareView";

const verdict = (echoId: string, patch: Partial<EchoVerdict> = {}): EchoVerdict =>
  ({
    echoId,
    echo: "Sacerdos",
    set: null,
    cost: 1,
    main: null,
    rank: 5,
    lines: 5,
    subs: [],
    wornBy: [],
    owners: [],
    best: { characterId: "Zani", name: "Zani", slot: 3, replacedEchoId: "w", replacedEcho: "Hoochief", preScore: 0, gain: -0.02, damageGain: 0, avgDamage: 0, base: 0, erChange: 0 },
    upgradeFor: [],
    legalOwners: 1,
    blocked: { set: 0, er: 0, heal: 0 },
    potential: null,
    verdict: "spare",
    reason: "none",
    ...patch,
  }) as unknown as EchoVerdict;

const plan = (gain: number, cost = 1, locks = 2): LockPlan => ({
  locks,
  lockedFields: [1, 2].slice(0, locks),
  rerolledFields: [3, 4, 5],
  cost,
  method: "counted",
  pImprove: 0.2,
  expectedGain: gain,
  expectedChange: -0.05,
  gainPerTransducer: gain / cost,
  transducersPerSuccess: cost / 0.2,
  p10: -0.1,
  p50: -0.05,
  p90: 0.01,
  bestOf: [gain],
  top: { gain: 0.05, lines: [], chance: 0.001 },
});

const advice = (characterId: string, slot: number, gain: number, base = 100_000): RerollAdviceResult => ({
  characterId,
  name: characterId,
  slot,
  echoId: `${characterId}${slot}`,
  echo: "Sacerdos",
  base,
  lines: [],
  plans: [plan(gain)],
  recommended: plan(gain),
  allPlans: [plan(gain)],
  lockCostNote: "",
  assumptions: [],
  scorings: 0,
  erNeed: null,
  erHave: null,
});

const spare = (echoId: string, characterId: string, slot: number, gain: number): SpareRerollResult => ({
  echoId,
  target: { characterId, slot },
  advice: advice(characterId, slot, gain),
  replacedEchoId: "w",
  erLoss: null,
  replacedEcho: "Hoochief",
  asIs: -0.02,
});

describe("Spare candidates", () => {
  it("leaves out worn, saved-build, unfinished, slotless and already-better echoes, and counts each reason once", () => {
    const echoes = [
      verdict("a", { best: { ...verdict("x").best!, gain: -0.05 } }),
      verdict("b", { best: { ...verdict("x").best!, gain: -0.001 } }),
      verdict("worn", { wornBy: [{ characterId: "Zani", slot: 0, stale: false }] }),
      verdict("stale", { wornBy: [{ characterId: "Zani", slot: 0, stale: true }] }),
      verdict("held", { wornBy: [{ characterId: "Zani", slot: 0, stale: false, build: { id: "1", name: "Plan" } }] }),
      verdict("four", { lines: 4 }),
      verdict("four-star", { rank: 4 }),
      verdict("noslot", { best: null }),
      verdict("upgrade", { best: { ...verdict("x").best!, gain: 0.01 }, upgradeFor: ["Zani"] }),
    ];
    const { candidates, skipped } = spareCandidates({ echoes });
    // a stale entry is not someone wearing it now
    expect(candidates.map((c) => c.echoId)).toEqual(["b", "stale", "a"]);
    expect(skipped).toEqual({ worn: 1, held: 1, unfinished: 2, noSlot: 1, upgrade: 1 });
    expect(skippedText(skipped)).toBe(
      "Not read: 1 worn by a resonator, 1 held by a saved build, 2 not fully tuned 5-star (a Transducer re-rolls only those), 1 with no slot on any set-up resonator, 1 already better than what their best resonator wears (equip it instead).",
    );
    expect(skippedText({ worn: 0, held: 0, unfinished: 0, noSlot: 0, upgrade: 0 })).toBeNull();
  });
});

describe("Spare rows", () => {
  it("ranks spares as the equipped rows are, with a key of their own (two spares can aim at one slot)", () => {
    const rows = spareRows([spare("s1", "Zani", 3, 0.001), spare("s2", "Zani", 3, 0.004), spare("s3", "Augusta", 1, 0.0001)]);
    expect(rows.map((r) => r.key)).toEqual(["spare|s2", "spare|s1", "spare|s3"]);
    expect(rows.map((r) => r.pays)).toEqual([true, true, false]);
    expect(rows[0].spare.echoId).toBe("s2");
    // the tab's filter applies
    expect(spareRows([spare("s1", "Zani", 3, 0.001), spare("s3", "Augusta", 1, 0.002)], { characterId: "Augusta" }).map((r) => r.key)).toEqual(["spare|s3"]);
  });

  it("a spare that already beats the echo worn as it is, on the advice's scale, is equipped and not re-rolled: no row, listed apart", () => {
    // found on one account once a team was marked: the spare's Energy Regen line closes the resonator's deficit, so it
    // reads +3.10 % as it is (the pass that picked it reads plain damage, where it is below the worn echo). Against the
    // worn echo every try "beats" it (100 %) and the plan's expected +2.58 % is less than equipping it as it is gives
    const kelpie: SpareRerollResult = { ...spare("kelpie", "Cartethyia", 2, 0.0258), asIs: 0.031 };
    const drake: SpareRerollResult = { ...spare("drake", "Cartethyia", 3, 0.0186), asIs: 0.028 };
    const flesh: SpareRerollResult = { ...spare("flesh", "Cartethyia", 1, 0.017), asIs: -0.0017 };
    const other: SpareRerollResult = { ...spare("other", "Zani", 1, 0.004), asIs: 0.0004 };
    const all = [kelpie, drake, flesh, other];
    expect(betterAsIs(kelpie)).toBe(true);
    expect(betterAsIs(flesh)).toBe(false);
    // under the 0.05 % a plan must reach to pay: an ordinary row
    expect(betterAsIs(other)).toBe(false);
    expect(spareRows(all).map((r) => r.spare.echoId)).toEqual(["flesh", "other"]);
    // equip first, the most damage first, each with what it adds as it is
    const first = spareEquipFirst(all);
    expect(first.map((u) => u.spare.echoId)).toEqual(["kelpie", "drake"]);
    expect(first[0].damage).toBeCloseTo(0.031 * kelpie.advice.base, 6);
    // the tab's resonator filter applies; Transducers a try and lines kept do not (nothing is re-rolled)
    expect(spareEquipFirst(all, { characterId: "Zani" })).toEqual([]);
    expect(spareEquipFirst(all, { characterIds: new Set(["Cartethyia"]) })).toHaveLength(2);
    expect(spareEquipFirst(all, { characterId: "Cartethyia", cost: 3, keep: 4 } as never)).toHaveLength(2);
  });

  it("names the row above that aims at the same slot: only one of the two can be worn there", () => {
    const rows = spareRows([spare("s1", "Zani", 3, 0.004), spare("s2", "Augusta", 3, 0.003), spare("s3", "Zani", 3, 0.002), spare("s4", "Zani", 3, 0.0001)]);
    expect([...sameSlotAbove(rows)]).toEqual([["spare|s3", 1]]);
  });

  it("still says another spare aims at the slot when the cost or lines-kept filter hides the first one", () => {
    // s1 pays with a 1-Transducer plan only, s3 with a 2-Transducer plan only: "2 Transducers a try" hides s1
    const s1 = spare("s1", "Zani", 3, 0.004);
    const s3 = spare("s3", "Zani", 3, 0.002);
    s3.advice = { ...s3.advice, plans: [plan(0.002, 2, 3)], recommended: plan(0.002, 2, 3), allPlans: [plan(0.002, 2, 3)] };
    const all = spareRows([s1, s3]);
    const shown = spareRows([s1, s3], { cost: 2 });
    expect(shown.filter((r) => r.pays).map((r) => r.key)).toEqual(["spare|s3"]);
    expect(sameSlotAbove(shown).size).toBe(0);
    expect([...sameSlotHidden(shown, all)]).toEqual(["spare|s3"]);
    // nothing hidden: no note beyond the one sameSlotAbove gives
    expect(sameSlotHidden(all, all).size).toBe(0);
  });

  it("sets the best spare beside the best equipped echo in one sentence", () => {
    const fmt = (n: number): string => String(Math.round(n));
    const spares = spareRows([spare("s1", "Zani", 3, 0.004)]);
    const equipped = transducerRows([advice("Augusta", 1, 0.002)]);
    expect(spareCompareText(spares, equipped, fmt)).toBe(
      "The best spare adds 400 damage a rotation per Transducer (for Zani), the best equipped echo 200 (for Augusta): the spare is the better place for a Transducer.",
    );
    expect(spareCompareText([], equipped, fmt)).toBe("No spare pays; the best equipped echo adds 200 damage a rotation per Transducer.");
    // not all read yet: the first row is the best so far, not the answer
    expect(spareCompareText(spares, equipped, fmt, { read: 41, total: 116 })).toBe(
      "So far (41 of 116 spare echoes read), the best spare adds 400 damage a rotation per Transducer (for Zani), the best equipped echo 200 (for Augusta): the spare is the better place for a Transducer so far.",
    );
    expect(spareCompareText([], equipped, fmt, { read: 41, total: 116 })).toBe("No spare of the 41 read so far pays; the best equipped echo adds 200 damage a rotation per Transducer.");
    expect(spareCompareText(spares, equipped, fmt, { read: 116, total: 116 })).not.toContain("so far");
    expect(spareCompareText(spares, [], fmt)).toBe("The best spare adds 400 damage a rotation per Transducer (for Zani); no equipped echo under these filters pays.");
  });

  it("says what a spare does as it is in words that hold at any sign: 'why nobody wears it' only where it lowers the build", () => {
    const pct = (n: number): string => `${(n * 100).toFixed(2)}%`;
    expect(asIsText(-0.0209, "Phrolova", pct)).toBe("As it is, this spare would lower Phrolova's rotation damage by 2.09%: that is why nobody wears it.");
    // an exact copy of the echo worn there: a change of 0
    expect(asIsText(0, "Galbrena", pct)).toBe("As it is, this spare does what the echo worn there does (under 0.01% of Galbrena's rotation damage either way): only a re-roll makes it better.");
    expect(asIsText(-0.00001, "Galbrena", pct)).not.toContain("nobody wears it");
    expect(asIsText(0.002, "Sigrika", pct)).toBe("As it is, this spare would already add 0.20% to Sigrika's rotation damage.");
  });
});
