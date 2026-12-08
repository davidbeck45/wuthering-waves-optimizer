// The pinned Action column's cap on a phone (logColumns.ts, controller.ts `stickyLogPass`), on his own `--cols`.
import { describe, expect, it } from "vitest";
import { capTrack, trackList } from "./logColumns";

/** what his grid wrote on a phone at 130 % text (page/detailrows.ts `colWidth`): Member, Action, Time, Avg dmg, MV% */
const HIS = "calc(7.7px * 8 + 7px + 4px * 0) calc(7.7px * 54 + 7px + 4px * 0) calc(7.7px * 9 + 7px + 4px * 0) calc(7.7px * 10 + 7px + 4px * 1) 96px";

describe("his grid's tracks", () => {
  it("splits at the spaces outside a calc(), keeping each calc whole", () => {
    expect(trackList(HIS)).toEqual([
      "calc(7.7px * 8 + 7px + 4px * 0)",
      "calc(7.7px * 54 + 7px + 4px * 0)",
      "calc(7.7px * 9 + 7px + 4px * 0)",
      "calc(7.7px * 10 + 7px + 4px * 1)",
      "96px",
    ]);
    expect(trackList("  10px   minmax(0, calc(1fr - (2px * 3)))  4rem ")).toEqual(["10px", "minmax(0, calc(1fr - (2px * 3)))", "4rem"]);
    expect(trackList("")).toEqual([]);
  });

  it("caps the Action track, and leaves a grid whose tracks are not one a column as he drew it", () => {
    expect(capTrack(HIS, 1, 5, 157)).toBe("calc(7.7px * 8 + 7px + 4px * 0) 157px calc(7.7px * 9 + 7px + 4px * 0) calc(7.7px * 10 + 7px + 4px * 1) 96px");
    // a repeat() or a track list that reads otherwise: his columns and the tracks no longer line up
    expect(capTrack("repeat(5, 80px)", 1, 5, 157)).toBeNull();
    expect(capTrack(HIS, 1, 6, 157)).toBeNull();
    // no Action column
    expect(capTrack(HIS, -1, 5, 157)).toBeNull();
  });
});
