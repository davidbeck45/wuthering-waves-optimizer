// Wuthering Tools+ Echo Lab — "Tuning one now?" (tuneNow.ts): what is kept, what is said, and when.
import { describe, expect, it } from "vitest";
import { SUBSTAT_KEYS, type SubstatKey } from "../substats/substatWeights";
import { tierOdds, type NewLine } from "./rolls";
import type { TuneSlotResult } from "./tuneSlot";
import { NOTHING_ON_THE_WAY, oddsText, readTuneNow, tuneAnswer, writeTuneNow } from "./tuneNow";
import { slotGoal, winChance } from "./stopRule";

/** a made-up slot: Crit Rate and Crit DMG count, `target` = what the worn echo does over an empty one */
function madeUp(target: number): TuneSlotResult {
  const worth: Array<number[] | null> = SUBSTAT_KEYS.map(() => null);
  const share: Array<number[] | null> = SUBSTAT_KEYS.map(() => null);
  for (const key of ["CritRate", "CritDMG"] as const) {
    const i = SUBSTAT_KEYS.indexOf(key);
    const { values } = tierOdds(key);
    worth[i] = values.map((v) => (0.1 * v) / values.at(-1)!);
    share[i] = worth[i]!.map(() => 0);
  }
  const slot = {
    characterId: "A", name: "A", slot: 0, echoId: "e", echo: null, set: null, echoCost: 4, main: "CritRate", lines: [],
    base: 1000 * (1 + target), model: { ctx: 1000, worth, share, pair: new Float64Array(SUBSTAT_KEYS.length ** 2), pairRuns: 0 }, pNew: 0,
  } as TuneSlotResult;
  slot.pNew = winChance(slotGoal(slot.model, slot.base));
  return slot;
}
const top = (key: SubstatKey): NewLine => ({ key, value: tierOdds(key).values.at(-1)! });
const low = (key: SubstatKey): NewLine => ({ key, value: tierOdds(key).values[0]! });

describe("what is kept of the echo on its way", () => {
  it("comes back as it was written", () => {
    const echo = { characterId: "Galbrena", slot: 3, lines: [top("CritRate"), low("ATK_FLAT")] };
    expect(readTuneNow(writeTuneNow(echo))).toEqual(echo);
  });
  it("drops what the game cannot roll, and never throws", () => {
    for (const raw of [null, "", "{", "7", "null", '{"lines":7,"slot":9}']) expect(readTuneNow(raw)).toEqual({ ...NOTHING_ON_THE_WAY });
    const messy = { characterId: 4, slot: 1, lines: [top("CritRate"), top("CritRate"), { key: "CritDMG", value: 99 }, { key: "Luck", value: 1 }, null, low("HP")] };
    expect(readTuneNow(JSON.stringify(messy))).toEqual({ characterId: null, slot: 1, lines: [top("CritRate"), low("HP")] });
    expect(readTuneNow(JSON.stringify({ lines: SUBSTAT_KEYS.map(top) })).lines).toHaveLength(5);
  });
});

describe("the answer", () => {
  it("says go on or feed it with both chances", () => {
    const slot = madeUp(0.15);
    expect(tuneAnswer(slot, [])).toMatchObject({ kind: "start", headline: "Tune the first line", why: `A new echo's chance to beat the one worn is ${oddsText(slot.pNew)}.` });
    const good = tuneAnswer(slot, [top("CritDMG")]);
    expect(good.kind).toBe("go");
    expect(good.why).toBe(`Its chance to beat the one worn is ${oddsText(good.pBeat)}, a new echo's is ${oddsText(slot.pNew)}.`);
    const poor = tuneAnswer(slot, [low("DEF"), low("DEF_FLAT")]);
    expect(poor.kind).toBe("feed");
    expect(poor.why).toMatch(/At \+10 an echo needs /);
  });
  it("does not send the player to tune where a new echo wins less than once in a hundred", () => {
    const [easy, hopeless] = [madeUp(0.15), madeUp(0.19)];
    expect(easy.pNew).toBeGreaterThan(0.01);
    expect(hopeless.pNew).toBeGreaterThan(0);
    expect(hopeless.pNew).toBeLessThan(0.01);
    expect(tuneAnswer(hopeless, []).headline).toBe("Hardly worth starting");
  });
  it("says when it is settled before +25", () => {
    const slot = madeUp(0.15);
    expect(tuneAnswer(slot, [top("CritRate"), top("CritDMG")])).toMatchObject({ kind: "go", pBeat: 1 });
    expect(tuneAnswer(slot, [low("CritRate"), low("CritDMG")])).toMatchObject({ kind: "feed", pBeat: 0, why: "It can no longer beat the one worn, whatever comes." });
    expect(tuneAnswer(madeUp(0.5), [])).toMatchObject({ kind: "never" });
  });
  it("says at +25 what the echo does", () => {
    const slot = madeUp(0.15);
    const rest = [low("DEF"), low("DEF_FLAT"), low("HP")];
    expect(tuneAnswer(slot, [top("CritRate"), top("CritDMG"), ...rest])).toMatchObject({ kind: "equip", why: "5.2% more damage than with the one worn." });
    expect(tuneAnswer(slot, [top("CritRate"), low("HP_FLAT"), ...rest])).toMatchObject({ kind: "feed", why: "4.3% less damage than with the one worn." });
  });
  it("writes a chance with the places it needs", () => {
    expect([0, 0.00004, 0.0013, 0.021, 0.243, 0.999, 1].map(oddsText)).toEqual(["0%", "under 0.01%", "0.13%", "2.1%", "24%", "over 99%", "100%"]);
  });
});
