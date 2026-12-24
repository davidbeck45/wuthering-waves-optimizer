// The two headline tiles of /weapons (batch 36, newcomer-05): "Nothing left to add" stood over a row whose weapon was at
// R1, because the row had no figure in a team.
import { describe, expect, it } from "vitest";
import { emptyKpi, kpisOf, type BarModel } from "./weaponValueView";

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
