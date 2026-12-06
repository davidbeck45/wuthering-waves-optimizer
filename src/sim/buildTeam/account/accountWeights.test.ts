import { describe, expect, it } from "vitest";
import { defaultWeight, WEIGHT_CHOICES } from "./accountTeams";

describe("how much a team matters, in words (teamtools-16)", () => {
  it("names each weight in words with its factor after it, the values unchanged", () => {
    expect(WEIGHT_CHOICES.map((w) => w.label)).toEqual(["Top priority (×1)", "High (×0.8)", "Medium (×0.6)", "Low (×0.4)", "Lowest (×0.2)"]);
    expect(WEIGHT_CHOICES.map((w) => w.value)).toEqual([1, 0.8, 0.6, 0.4, 0.2]);
    // every default a priority position gets is one of the named choices
    for (let p = 0; p < 8; p++) expect(WEIGHT_CHOICES.some((w) => w.value === defaultWeight(p))).toBe(true);
  });
});
