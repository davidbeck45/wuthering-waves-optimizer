// Wuthering Tools+: what Riley's team table gives up on a page it is too wide for (tableFit.ts). The widths are the ones
// measured on the account view: 194 px a name, 83 a Personal column, 143 the damage, 66 the share, 79 the way in, 37 the pin.
import { describe, expect, it } from "vitest";
import { ARROW_PX, fitTable, fitsAgain, wordsShut, type Head } from "./tableFit";

const slot = (...behind: Head[]): Head[] => [{ kind: "name", width: 194 }, { kind: "gear", width: 0 }, ...behind];
const personal: Head = { kind: "personal", width: 83 };
const end: Head[] = [{ kind: "total", width: 143 }, { kind: "share", width: 66 }, { kind: "way", width: 79 }, { kind: "pin", width: 37 }];
const open = [...slot(personal), ...slot(personal), ...slot(personal), ...end]; // 1,156 px
const shut = [...slot(), ...slot(), ...slot(), ...end]; // 907 px
/** a window without the rail: 24 px beside the table on both sides */
const at = (window: number, rail = 0) => ({ room: window - rail - 48, reach: window - rail - 24, held: false });

describe("the team table on a narrow page", () => {
  it("is left alone where it fits", () => {
    expect(fitTable(open, at(1280, 64))).toEqual({ shut: [], arrow: false, name: null });
    expect(fitTable(shut, at(1024, 64))).toEqual({ shut: [], arrow: false, name: null });
  });

  it("shuts the Personal columns first, and nothing more when that is enough", () => {
    expect(fitTable(open, at(1024, 64))).toEqual({ shut: [0, 1, 2], arrow: false, name: null });
  });

  it("then makes the way into a team an arrow", () => {
    for (const window of [950, 915]) { // 915: a phone on its side
      expect(fitTable(open, at(window))).toEqual({ shut: [0, 1, 2], arrow: true, name: null });
      expect(fitTable(shut, at(window))).toEqual({ shut: [], arrow: true, name: null });
    }
  });

  it("then ends the damage at the arrow, at the page's right edge", () => {
    for (const window of [900, 820, 800, 768]) {
      const { reach } = at(window);
      const fit = fitTable(shut, at(window));
      expect(fit.arrow, `${window}`).toBe(true);
      const used = 3 * fit.name! + 143 + ARROW_PX;
      expect(used, `${window}: inside the page`).toBeLessThanOrEqual(reach);
      expect(used, `${window}: nothing left over`).toBeGreaterThan(reach - 3);
    }
    expect(fitTable(shut, at(768)).name, "the longest name loses 6 px of 194").toBe(188);
  });

  it("shuts nothing the reader opened or compares by: the names give way while they can, the damage stays", () => {
    expect(fitTable(open, { ...at(820), held: true })).toEqual({ shut: [], arrow: true, name: null });
    const one = [...slot(personal), ...slot(), ...slot(), ...end];
    expect(fitTable(one, { ...at(820), held: true })).toEqual({ shut: [], arrow: true, name: 178 });
    const compared = [...slot({ kind: "gear", width: 177 }, { kind: "gear", width: 70 }, personal), ...slot(), ...slot(), ...end];
    expect(fitTable(compared, { ...at(820), held: true }).name, "no room for names: it scrolls sideways").toBeNull();
  });

  it("lets short names stand in a column narrower than the minimum", () => {
    const brief = (...behind: Head[]): Head[] => [{ kind: "name", width: 110 }, ...behind];
    const heads = [...brief(), ...brief(), ...brief({ kind: "gear", width: 220 }), ...end];
    expect(fitTable(heads, at(768)).name).toBe(115);
  });

  it("folds the Weapon columns nobody asked for as soon as the table is too wide with them, and only those", () => {
    const word: Head = { kind: "gear", width: 139, word: true };
    expect(wordsShut([...slot(word), ...slot(), ...slot(), ...end], 1328)).toBe(false);
    expect(wordsShut([...slot(word), ...slot(), ...slot(), ...end], 912)).toBe(true);
    // a compare's own column is not theirs to fold, however wide the table is
    expect(wordsShut([...slot({ kind: "gear", width: 139 }), ...slot(), ...slot(), ...end], 912)).toBe(false);
  });

  it("puts the columns back once there is room for what stood", () => {
    expect(fitsAgain(1156, 1155)).toBe(true);
    expect(fitsAgain(1156, 912)).toBe(false);
  });
});
