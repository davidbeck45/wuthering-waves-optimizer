// Wuthering Tools+ — a Phantom skin and its base echo are one main echo to the optimizer, and an empty run says why.
import { describe, expect, it } from "vitest";
import { getCalculatorMainEchoBuffEntry } from "../../calculator/optimizerBuffStatus";
import { buildCharacterBuffUpdatesFromOptimizer } from "../../calculator/syncOptimizerBuffs";
import { mainEchoesData } from "../../echoes";
import { getMainEchoBuffs } from "../../echoes/mainEchoBuffs";
import { skinBaseOf } from "../wavescan/newEchoes";
import { mainEchoesInPool, mainEchoReason, optimizerMainEchoEntry } from "./mainEchoSkins";

const SKIN = "PhantomTwinNovaCollapsarBlade";
const BASE = "TwinNovaCollapsarBlade";
const pool = (...keys: string[]) => keys.map((echo) => ({ echo }));

it("every Phantom skin in the game data has its base echo's buffs, which is what lets one stand in for the other", () => {
  const data = mainEchoesData as unknown as Record<string, any>;
  const skins = Object.keys(data).filter((key) => /^Phantom:/.test(data[key].name));
  expect(skins.length).toBeGreaterThan(40);
  const shape = (key: string) => getMainEchoBuffs(data[key]).map(({ effects, alwaysEnabled, hasStacks, minStacks, maxStacks }) => ({ effects, alwaysEnabled, hasStacks, minStacks, maxStacks }));
  for (const key of skins) {
    expect(skinBaseOf(key), key).not.toBe(key);
    expect(shape(key), key).toEqual(shape(skinBaseOf(key)));
  }
});

describe("mainEchoesInPool", () => {
  it("finds the base echo for a chosen skin and the skin for a chosen base, with the chosen one's buff", () => {
    const buff = { Electro: 0.12 };
    expect(mainEchoesInPool([SKIN], { [SKIN]: buff }, pool(BASE, "Sigillum"))).toEqual({ keys: [SKIN, BASE], stats: { [SKIN]: buff, [BASE]: buff } });
    expect(mainEchoesInPool([BASE], { [BASE]: buff }, pool(SKIN))).toEqual({ keys: [BASE, SKIN], stats: { [BASE]: buff, [SKIN]: buff } });
    // left over from an earlier choice: the setting of the echo chosen now counts
    expect(mainEchoesInPool([SKIN], { [BASE]: { Electro: 9 } }, pool(BASE)).stats).toEqual({});
  });

  it("changes nothing when the chosen echo is the one in the pool, or both are chosen", () => {
    const stats = { [BASE]: { Electro: 0.12 }, [SKIN]: {} };
    expect(mainEchoesInPool([BASE], stats, pool(BASE, "Sigillum"))).toEqual({ keys: [BASE], stats });
    expect(mainEchoesInPool([SKIN, BASE], stats, pool(BASE, SKIN))).toEqual({ keys: [SKIN, BASE], stats });
  });
});

describe("mainEchoReason", () => {
  it("tells a main echo another resonator wears from one that is not owned", () => {
    const both = pool(BASE, "Sigillum");
    const other = pool("Sigillum");
    expect(mainEchoReason([SKIN], both, both, other)).toBe("main-echo-worn");
    expect(mainEchoReason([SKIN], other, other, other)).toBe("no-main-echo");
    expect(mainEchoReason([SKIN], pool(BASE), pool(BASE), pool(BASE))).toBeNull();
    expect(mainEchoReason([SKIN, "Sigillum"], both, both, other)).toBeNull();
    expect(mainEchoReason([SKIN], [], [], [])).toBeNull(); // no echo of the sets at all: Ryan's own reason
  });

  it("does not say an echo is not owned when the player only excluded it from the optimizer", () => {
    expect(mainEchoReason([BASE], pool(BASE, "Sigillum"), pool("Sigillum"), pool("Sigillum"))).toBe("main-echo-ignored");
    expect(mainEchoReason([BASE], pool(BASE), [], [])).toBe("main-echo-ignored");
  });
});

describe("the main echo's buff on Equip", () => {
  it("follows from the chosen skin to the base echo that was equipped, under the base's own key", () => {
    const optimizer = { mainEchoes: [SKIN], mainEchoBuffs: { [SKIN]: { buffs: { [SKIN]: { isEnabled: true, stacks: 2 } } } } };
    expect(optimizerMainEchoEntry(optimizer, BASE)).toEqual({ buffs: { [BASE]: { isEnabled: true, stacks: 2 } } });
    expect(buildCharacterBuffUpdatesFromOptimizer({ optimizer }, [{ echo: BASE }]).mainEcho).toEqual({ buffs: { [BASE]: { isEnabled: true } } });
  });

  it("is the echo's own setting whenever that echo was the chosen one", () => {
    const own = { buffs: { [BASE]: { isEnabled: true } } };
    expect(optimizerMainEchoEntry({ mainEchoes: [BASE], mainEchoBuffs: { [BASE]: own, [SKIN]: {} } }, BASE)).toBe(own);
    expect(optimizerMainEchoEntry({ mainEchoBuffs: { [BASE]: own } }, BASE)).toBe(own);
    expect(optimizerMainEchoEntry({}, BASE)).toBeUndefined();
  });

  it("is still found when the choice moved on after the run", () => {
    const on = (key: string) => ({ [key]: { buffs: { [key]: { isEnabled: true } } } });
    const base = on(BASE)[BASE];
    // the run was built around the base, and the skin was chosen since, without a setting of its own
    expect(optimizerMainEchoEntry({ mainEchoes: [SKIN], mainEchoBuffs: on(BASE) }, BASE)).toEqual(base);
    // it was built around the skin, which was taken out since
    expect(optimizerMainEchoEntry({ mainEchoes: ["Sigillum"], mainEchoBuffs: { ...on("Sigillum"), ...on(SKIN) } }, BASE)).toEqual(base);
    // another echo's setting is never taken for it
    expect(optimizerMainEchoEntry({ mainEchoes: ["Sigillum"], mainEchoBuffs: on("Sigillum") }, BASE)).toBeUndefined();
    // chosen itself and not set up: that is its setting, whatever the skin's says
    expect(optimizerMainEchoEntry({ mainEchoes: [BASE], mainEchoBuffs: on(SKIN) }, BASE)).toBeUndefined();
  });
});

describe("the calculator's setting, for a main echo the optimizer has none for", () => {
  it("counts for the skin when the base is worn, and the other way round", () => {
    const worn = (key: string) => ({ echo: key, buffs: { [key]: { isEnabled: true } } });
    expect(getCalculatorMainEchoBuffEntry(worn(BASE), SKIN, SKIN)).toEqual({ isEnabled: true });
    expect(getCalculatorMainEchoBuffEntry(worn(SKIN), BASE, BASE)).toEqual({ isEnabled: true });
    expect(getCalculatorMainEchoBuffEntry(worn(BASE), BASE, BASE)).toEqual({ isEnabled: true });
    expect(getCalculatorMainEchoBuffEntry(worn("Sigillum"), BASE, BASE)).toBeUndefined();
  });
});
