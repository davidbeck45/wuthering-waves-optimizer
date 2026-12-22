// Wuthering Tools+ — a stock rotation's sequence and rank are said to be the rotation's (batch 31 audit, journeys-03).
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { parsePresetName } from "../presets/presetName";
import RotationLine from "./RotationLine.vue";
import { madeFor } from "./rotationWords";

const NAME = "Cartethyia S6R5 Defier's Thorn R5 · Ciaccona + Shorekeeper · S6R5 DPS · S1R1/S6R1 team (wuwa_calc)";

describe("a rotation in words", () => {
  it("says what it was made for, never a bare S6R5", () => {
    expect(madeFor(parsePresetName(NAME))).toBe("made for S6 R5, supports S1 R1 / S6 R1");
    expect(madeFor(parsePresetName("My own loop"))).toBe("");
  });

  it("leaves the investment out of the row and puts it in the detail", () => {
    const row = mount(RotationLine, { props: { name: NAME, source: "wuwa_calc", hideMain: true } });
    expect(row.text()).toContain("with Ciaccona + Shorekeeper");
    expect(row.text()).toContain("From wuwa_calc");
    expect(row.text()).not.toMatch(/S6/);
    const detail = mount(RotationLine, { props: { name: NAME, source: "wuwa_calc", hideMain: true, detail: true } });
    expect(detail.text()).toContain("From wuwa_calc, made for S6 R5");
  });
});
