import { afterEach, describe, expect, it, vi } from "vitest";
import { clearRank, markRank, rankSpans } from "./passiveRank";

const cut = (text: string, rank: number): string[] => rankSpans(text, rank).map(([from, to]) => text.slice(from, to));

describe("the rank in a weapon's passive", () => {
  it("finds the figure of the rank in each run of five", () => {
    const text = "ATK is increased by 12%/15%/18%/21%/24%, and DEF by 32%/40.5%/48%/56%/64% for 8s.";
    expect(cut(text, 1)).toEqual(["12%", "32%"]);
    expect(cut(text, 2)).toEqual(["15%", "40.5%"]);
    expect(cut(text, 5)).toEqual(["24%", "64%"]);
    expect(cut("12 / 15 / 18 / 21 / 24", 3)).toEqual(["18"]);
    expect(cut("8/9/10/11/12s", 5)).toEqual(["12"]);
  });
  it("leaves everything else alone", () => {
    expect(cut("Gains 12% ATK, 3/5 stacks, 24/12/2026", 2)).toEqual([]);
    expect(cut("1/2/3/4/5/6", 2)).toEqual([]);
    expect(cut("12%/15%/18%/21%/24%", 0)).toEqual([]);
    expect(cut("12%/15%/18%/21%/24%", NaN)).toEqual([]);
  });
});

describe("the highlight", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });
  it("hands ranges over and writes nothing into the text", () => {
    const highlights = new Map<string, unknown>();
    vi.stubGlobal("CSS", { highlights });
    vi.stubGlobal("Highlight", class { ranges: Range[]; constructor(...ranges: Range[]) { this.ranges = ranges; } });
    document.body.innerHTML = `<span data-test-workspace-weapon-refinement-value>R2</span>
      <div data-test-workspace-weapon-passives><div data-test-weapon-passive="a">Up by <span>12%/15%/18%/21%/24%</span>.</div></div>`;
    const before = document.body.innerHTML;
    markRank(document);
    expect((highlights.get("plus-rank") as { ranges: Range[] }).ranges.map(String)).toEqual(["15%"]);
    expect(document.body.innerHTML).toBe(before);
    const painted = highlights.get("plus-rank");
    markRank(document);
    expect(highlights.get("plus-rank"), "the same marks are not painted again").toBe(painted);
    document.querySelector("[data-test-weapon-passive]")!.remove();
    markRank(document);
    expect(highlights.has("plus-rank")).toBe(false);
  });
  it("goes with the page, and comes back with it", () => {
    const highlights = new Map<string, unknown>();
    vi.stubGlobal("CSS", { highlights });
    vi.stubGlobal("Highlight", class {});
    document.body.innerHTML = `<span data-test-workspace-weapon-refinement-value>R2</span>
      <div data-test-workspace-weapon-passives><div data-test-weapon-passive="a">12%/15%/18%/21%/24%</div></div>`;
    markRank(document);
    clearRank();
    expect(highlights.size).toBe(0);
    markRank(document);
    expect(highlights.has("plus-rank")).toBe(true);
    clearRank();
  });
  it("does nothing in a browser without the registry", () => {
    vi.stubGlobal("CSS", {});
    expect(() => markRank(document)).not.toThrow();
  });
});
