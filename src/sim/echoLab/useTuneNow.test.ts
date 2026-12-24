// Wuthering Tools+ Echo Lab — the echo of "Tuning one now?" as the page holds it (useTuneNow.ts): whose it is, and what is
// left of it when the browser cannot store it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import { TUNE_NOW_KEY, writeTuneNow } from "./tuneNow";
import { useTuneNow } from "./useTuneNow";

const { echo, load, choose, addLine } = useTuneNow();
let scope: EffectScope;
/** the page opens: its listeners go with it */
const open = (): void => {
  scope?.stop();
  scope = effectScope();
  scope.run(load);
};

beforeEach(() => {
  localStorage.clear();
  open();
});
afterEach(() => {
  vi.restoreAllMocks();
  scope.stop();
});

describe("the echo being tuned", () => {
  it("belongs to the resonator and slot on screen from its first line on, chosen by hand or not", () => {
    addLine("CritDMG", 19.8, { characterId: "Aemeath", slot: 2 });
    expect(echo.value).toMatchObject({ characterId: "Aemeath", slot: 2 });
    open();
    expect(echo.value).toEqual({ characterId: "Aemeath", slot: 2, lines: [{ key: "CritDMG", value: 19.8 }] });
  });

  it("is still there on Back when the browser is full, and not an older one", () => {
    localStorage.setItem(TUNE_NOW_KEY, writeTuneNow({ characterId: "Zani", slot: 0, lines: [{ key: "HP", value: 6.4 }] }));
    open();
    vi.spyOn(Object.getPrototypeOf(localStorage), "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    choose("Aemeath", 1);
    addLine("CritRate", 6.3, { characterId: "Aemeath", slot: 1 });
    open();
    expect(echo.value).toMatchObject({ characterId: "Aemeath", slot: 1 });
    expect(echo.value.lines.map((l) => l.key)).toEqual(["HP", "CritRate"]);
    vi.restoreAllMocks();
    choose("Aemeath", 3);
    open();
    expect(echo.value.slot).toBe(3);
  });
});
