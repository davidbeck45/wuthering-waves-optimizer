// Wuthering Tools+ — "on a running banner": a weapon or resonator is found by its app key while its banner runs, and not
// a minute after the banner ends nor before it starts; the time-left text; the advisor link.
import { describe, expect, it } from "vitest";
import type { ConveneBanner } from "./banners";
import { advisorLinkOf, runningTargetOf, timeLeftText } from "./onBanner";

const DAY = 24 * 3600_000;
const START = Date.UTC(2026, 11, 4, 3, 0);
const END = START + 21 * DAY;

const banner = (id: string, type: "resonator" | "weapon", items: [string, string | null][], startMs = START, endMs = END): ConveneBanner =>
  ({ id, type, label: "3.8 Phase II", title: null, startMs, endMs, poolTypes: [type === "weapon" ? 2 : 1], fiveStars: items.map(([name, key]) => ({ name, key })) }) as unknown as ConveneBanner;

const feed = [banner("r1", "resonator", [["Xuanling", "xuanling"]]), banner("w1", "weapon", [["Azure Oath", "azureOath"]])];

describe("on a running banner", () => {
  it("finds a weapon and a resonator by their app key while the banner runs", () => {
    const now = START + 5 * DAY;
    expect(runningTargetOf(feed, now, "weapon", "azureOath")?.id).toBe("w1|Azure Oath");
    expect(runningTargetOf(feed, now, "resonator", "xuanling")?.id).toBe("r1|Xuanling");
    expect(runningTargetOf(feed, now, "resonator", "azureOath")).toBeNull();
    expect(runningTargetOf(feed, now, "weapon", null)).toBeNull();
  });

  it("is running up to the minute the banner ends, and not after it or before it starts", () => {
    expect(runningTargetOf(feed, END, "weapon", "azureOath")).not.toBeNull();
    expect(runningTargetOf(feed, END + 60_000, "weapon", "azureOath")).toBeNull();
    expect(runningTargetOf(feed, START - 60_000, "weapon", "azureOath")).toBeNull();
  });

  it("says how long is left, in whole days, then hours", () => {
    expect(timeLeftText(END, END - 15 * DAY - 7 * 3600_000)).toBe("15 d left");
    expect(timeLeftText(END, END - 7.5 * 3600_000)).toBe("7 h left");
    expect(timeLeftText(END, END - 20 * 60_000)).toBe("ends within the hour");
  });

  it("links to the advisor at that row", () => {
    expect(advisorLinkOf({ id: "w1|Azure Oath" })).toEqual({ path: "/convene", query: { tab: "advisor", focus: "w1|Azure Oath" } });
  });
});
