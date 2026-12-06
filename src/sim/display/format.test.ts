import { describe, expect, it } from "vitest";
import { fmtAgo, fmtCompact, fmtDate, fmtDateTime, fmtInt, fmtPct, fmtPctPoints, fmtSeconds, fmtSignedInt, fmtSignedPct, fmtSignedPctPoints, MINUS, NONE } from "./format";

describe("fmtInt / fmtSignedInt", () => {
  it("groups the en-US way whatever the reader's language", () => {
    expect(fmtInt(8107358.4)).toBe("8,107,358");
    expect(fmtInt(999)).toBe("999");
    expect(fmtInt(0)).toBe("0");
  });
  it("writes a real minus sign, and never a negative zero", () => {
    expect(fmtInt(-1234)).toBe(`${MINUS}1,234`);
    expect(fmtInt(-0.2)).toBe("0");
    expect(fmtInt(-0)).toBe("0");
  });
  it("writes the sign of a change", () => {
    expect(fmtSignedInt(1234)).toBe("+1,234");
    expect(fmtSignedInt(-1234)).toBe(`${MINUS}1,234`);
    expect(fmtSignedInt(0.3)).toBe("0");
  });
  it("says a missing figure is missing", () => {
    for (const bad of [NaN, Infinity, -Infinity, null, undefined]) {
      expect(fmtInt(bad)).toBe(NONE);
      expect(fmtSignedInt(bad)).toBe(NONE);
    }
  });
});

describe("fmtCompact", () => {
  it("keeps three figures or more", () => {
    expect(fmtCompact(8107358)).toBe("8.11M");
    expect(fmtCompact(12_345_678)).toBe("12.35M");
    expect(fmtCompact(378_412)).toBe("378K");
    expect(fmtCompact(85_230)).toBe("85.2K");
    expect(fmtCompact(19_509)).toBe("19.5K");
    expect(fmtCompact(9_876)).toBe("9,876");
    expect(fmtCompact(1_200_000_000)).toBe("1.20B");
    expect(fmtCompact(0)).toBe("0");
  });
  it("rolls over to the next unit instead of writing 1000K or 100.0K", () => {
    expect(fmtCompact(999_949)).toBe("1.00M");
    expect(fmtCompact(999_499)).toBe("999K");
    expect(fmtCompact(999_500)).toBe("1.00M");
    expect(fmtCompact(99_949)).toBe("99.9K");
    expect(fmtCompact(99_950)).toBe("100K");
    expect(fmtCompact(9_999.4)).toBe("9,999");
    expect(fmtCompact(9_999.5)).toBe("10.0K");
    expect(fmtCompact(999_994_999)).toBe("999.99M");
    expect(fmtCompact(999_995_000)).toBe("1.00B");
  });
  it("signs with a real minus and guards a missing figure", () => {
    expect(fmtCompact(-378_412)).toBe(`${MINUS}378K`);
    expect(fmtCompact(-0.4)).toBe("0");
    expect(fmtCompact(NaN)).toBe(NONE);
    expect(fmtCompact(undefined)).toBe(NONE);
  });
});

describe("percentages", () => {
  it("writes a fraction with no space before the sign", () => {
    expect(fmtPct(0.056)).toBe("5.6%");
    expect(fmtPct(1)).toBe("100.0%");
    expect(fmtPct(0.05649, 2)).toBe("5.65%");
    expect(fmtPct(0.5, 0)).toBe("50%");
    expect(fmtPct(-0.056)).toBe(`${MINUS}5.6%`);
  });
  it("signs a change, and leaves a change that rounds to nothing unsigned", () => {
    expect(fmtSignedPct(0.056)).toBe("+5.6%");
    expect(fmtSignedPct(-0.056)).toBe(`${MINUS}5.6%`);
    expect(fmtSignedPct(0.0001)).toBe("0.0%");
    expect(fmtSignedPct(-0.0001)).toBe("0.0%");
    expect(fmtSignedPct(0)).toBe("0.0%");
    expect(fmtSignedPct(0.00012, 2)).toBe("+0.01%");
  });
  it("takes a value that is already in percent", () => {
    expect(fmtPctPoints(125.34)).toBe("125.3%");
    expect(fmtPctPoints(2.1)).toBe("2.1%");
    expect(fmtSignedPctPoints(2.1)).toBe("+2.1%");
    expect(fmtSignedPctPoints(-2.14)).toBe(`${MINUS}2.1%`);
    expect(fmtSignedPctPoints(0.04)).toBe("0.0%");
  });
  it("says a missing figure is missing", () => {
    for (const f of [fmtPct, fmtSignedPct, fmtPctPoints, fmtSignedPctPoints]) {
      expect(f(NaN)).toBe(NONE);
      expect(f(null)).toBe(NONE);
      expect(f(undefined)).toBe(NONE);
    }
  });
});

describe("fmtSeconds", () => {
  it("writes one decimal and the unit", () => {
    expect(fmtSeconds(25.34)).toBe("25.3s");
    expect(fmtSeconds(120, 0)).toBe("120s");
    expect(fmtSeconds(NaN)).toBe(NONE);
  });
});

describe("times", () => {
  // local time on purpose: a reader's "yesterday" is their own calendar day
  const at = (y: number, mo: number, d: number, h = 12, mi = 0): number => new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
  const now = at(2026, 12, 6, 14, 0);

  it("counts minutes, then hours", () => {
    expect(fmtAgo(now - 10_000, now)).toBe("just now");
    expect(fmtAgo(now - 50_000, now)).toBe("1 min ago");
    expect(fmtAgo(now - 4 * 60_000, now)).toBe("4 min ago");
    expect(fmtAgo(now - 59 * 60_000, now)).toBe("59 min ago");
    expect(fmtAgo(now - 59.6 * 60_000, now)).toBe("1 h ago");
    expect(fmtAgo(now - 2 * 3_600_000, now)).toBe("2 h ago");
  });
  it("keeps hours across midnight while they still say when, then names the day", () => {
    const oneAm = at(2026, 12, 6, 1, 0);
    expect(fmtAgo(at(2026, 12, 5, 23, 0), oneAm)).toBe("2 h ago");
    expect(fmtAgo(at(2026, 12, 5, 9, 0), now)).toBe("yesterday");
    expect(fmtAgo(at(2026, 12, 6, 0, 30), now)).toBe("14 h ago");
    expect(fmtAgo(at(2026, 12, 3, 20, 0), now)).toBe("3 days ago");
    expect(fmtAgo(at(2026, 11, 30, 20, 0), now)).toBe("6 days ago");
  });
  it("gives the date from a week on, with the year when it is another one", () => {
    expect(fmtAgo(at(2026, 11, 29, 20, 0), now)).toBe("Nov 29");
    expect(fmtAgo(at(2025, 12, 3), now)).toBe("Dec 3, 2025");
    expect(fmtDate(at(2026, 12, 3), now)).toBe("Dec 3");
    expect(fmtDate(at(2025, 12, 3), now)).toBe("Dec 3, 2025");
    expect(fmtDateTime(at(2026, 12, 3, 14, 5), now)).toBe("Dec 3, 2:05 PM");
  });
  it("reads an ISO string, a Date and a number alike, and a clock that ran ahead as now", () => {
    const iso = new Date(now - 4 * 60_000).toISOString();
    expect(fmtAgo(iso, now)).toBe("4 min ago");
    expect(fmtAgo(new Date(now - 4 * 60_000), now)).toBe("4 min ago");
    expect(fmtAgo(now + 60_000, now)).toBe("just now");
  });
  it("is empty for a time it cannot read", () => {
    expect(fmtAgo("not a date", now)).toBe("");
    expect(fmtAgo(null, now)).toBe("");
    expect(fmtDate(undefined, now)).toBe("");
    expect(fmtDateTime("", now)).toBe("");
  });
});
