// Wuthering Tools+ — one ER meter scale per Energy team card (batch 21 audit, matrix-endgame-03): the three bars of a
// team share a top, so a longer bar is more Energy Regen.
import { describe, expect, it } from "vitest";
import { meterTop } from "./energyFormat";

describe("meterTop", () => {
  it("keeps the old per-meter top for one meter's values", () => {
    expect(meterTop([112.9, 110.8])).toBe(140); // 130 floor × 1.06 = 137.8 → 140
    expect(meterTop([287, 150])).toBe(310); // 287 × 1.06 = 304.2 → 310
  });

  it("gives every meter of a card the same top: the largest have or need of the three", () => {
    const card = [130.8, 120, 287, 160, 110, 105];
    expect(meterTop(card)).toBe(310);
    // a bar's length on that scale grows with its value
    const at = (v: number): number => (v - 100) / (meterTop(card) - 100);
    expect(at(287)).toBeGreaterThan(at(130.8));
  });

  it("ignores a missing value and never goes below 140", () => {
    expect(meterTop([null, undefined, Number.NaN])).toBe(140);
    expect(meterTop([])).toBe(140);
  });
});
