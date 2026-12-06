// Wuthering Tools+: the one line plus changed in Ryan's optimizerTargetDisplay.ts (audit calc-05 a, batch 21): the
// optimizer's Top 5 rows read "8699674" under a headline that reads "8,699,674".
import { describe, expect, it } from "vitest";
import { formatTargetValue } from "../../components/optimizerWorkspace/optimizerTargetDisplay";

describe("optimizer result figures", () => {
  it("writes damage with thousands separators, rounded up as before", () => {
    expect(formatTargetValue("Rotation", "r1", 8699673.2)).toBe("8,699,674");
    expect(formatTargetValue("Attack", "a1", 999.1)).toBe("1,000");
  });

  it("leaves the stat targets as they were", () => {
    expect(formatTargetValue("Stat", "totalAtk", 3579)).toBe("3,579");
  });
});
