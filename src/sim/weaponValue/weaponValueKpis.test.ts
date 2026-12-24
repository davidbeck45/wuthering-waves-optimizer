// The two headline tiles of /weapons (batch 36, newcomer-05): "Nothing left to add" stood over a row whose weapon was at
// R1, because the row had no figure in a team.
import { describe, expect, it } from "vitest";
import { emptyKpi, headlines, kpisOf, type BarModel } from "./weaponValueView";

const bar = (id: string, kind: BarModel["kind"], value: number | null): BarModel =>
  ({ id, name: id, kind, head: kind === "swap" || kind === "held" ? { label: "R2", value, low: null, option: { label: "R2" } } : null, ladder: [], r5: value, alt: null, status: "", note: null }) as unknown as BarModel;

describe("the headline tiles without a figure", () => {
  it("one signature at R1 and no team figure: there is a copy to add, so neither tile says nothing is left", () => {
    const k = kpisOf([bar("Cartethyia", "held", null)]);
    expect(k).toMatchObject({ top: null, topRefine: null, refining: 1, missing: 0 });
    expect(emptyKpi(k, "refine")).toBe("no-figure");
    expect(emptyKpi(k, "top")).toBe("all-held");
  });
  it("a signature nobody holds yet and no figure for it", () => {
    expect(emptyKpi(kpisOf([bar("Ciaccona", "swap", null), bar("Zani", "maxed", null)]), "top")).toBe("no-figure");
  });
  it("everything at R5: nothing left, in both", () => {
    const k = kpisOf([bar("Zani", "maxed", null), bar("Danjin", "none", null)]);
    expect([emptyKpi(k, "top"), emptyKpi(k, "refine")]).toEqual(["nothing", "nothing"]);
  });
});

describe("the largest gain while the page still scores", () => {
  // "Adds most to your account, in their team: −0.1%, Cantarella" stood there, green, at 24 of 27, before +8.2%
  it("a loss waits for the gains to come, a gain is shown at once; with everything in, the loss is the answer", () => {
    expect(headlines(-0.001, true)).toBe(false);
    expect(headlines(0, true)).toBe(false);
    expect(headlines(0.082, true)).toBe(true);
    expect(headlines(-0.001, false)).toBe(true);
  });
});
