import { describe, expect, it } from "vitest";
import { rotationLine } from "./rotationWords";

describe("rotationLine", () => {
  it("says whose rotation it is and what it was made for, not as the player's own build", () => {
    expect(rotationLine("Aemeath · Mornye + Lynae · S6R1 DPS · S0R1 team (wuwa_calc)", "wuwa_calc")).toMatch(/, a wuwa_calc rotation, made for main DPS S6R1, supports S0R1$/);
    expect(rotationLine("My own team", "yours")).toBe("My own team, your rotation");
  });
});
