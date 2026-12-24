// Wuthering Tools+ — the inventory on a phone (inventoryPager.ts): where a page change scrolls the list to, and the
// Filters panels folded on a first visit while the player has never toggled it.
import { afterEach, describe, expect, it, vi } from "vitest";
import { INVENTORY_FILTER_PANEL, PRESETS_FILTER_PANEL, TEAMS_FILTER_PANEL, foldPageFilters, listTopTarget } from "./inventoryPager";

const settingsWith = (config: { filterPanelsOpen?: Record<string, boolean> } | null) => {
  const calls: Array<Record<string, unknown>> = [];
  return { config, calls, addToConfig: (data: Record<string, unknown>) => void calls.push(data) };
};
// jsdom has no matchMedia: stub one per test
const phone = (matches: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches, media: q }) as MediaQueryList);

afterEach(() => vi.unstubAllGlobals());

describe("the inventory pager on a phone", () => {
  it("lands the list's first echo just under the nav and the sticky pager", () => {
    // list top 1500 px below the viewport top, scrolled 2000, nav 72, pager 52 → 2000 + 1500 − 72 − 52 − 8
    expect(listTopTarget(1500, 2000, 72, 52)).toBe(3368);
    expect(listTopTarget(-4000, 1000, 72, 52)).toBe(0);
  });

  it("folds the Filters of the inventory and of its presets once at any width, never over the player's own choice", () => {
    for (const isPhone of [true, false]) {
      phone(isPhone);
      const fresh = settingsWith({});
      expect(foldPageFilters("/inventory", fresh)).toBe(true);
      expect(fresh.calls).toEqual([{ filterPanelsOpen: { [INVENTORY_FILTER_PANEL]: false, [PRESETS_FILTER_PANEL]: false } }]);
      const chosen = settingsWith({ filterPanelsOpen: { [INVENTORY_FILTER_PANEL]: true } });
      expect(foldPageFilters("/inventory", chosen)).toBe(true);
      expect(chosen.calls).toEqual([{ filterPanelsOpen: { [PRESETS_FILTER_PANEL]: false } }]);
      const both = settingsWith({ filterPanelsOpen: { [INVENTORY_FILTER_PANEL]: false, [PRESETS_FILTER_PANEL]: true } });
      expect(foldPageFilters("/inventory", both)).toBe(false);
      expect(both.calls).toEqual([]);
    }
  });

  it("folds the Teams filters on a phone only, and nothing on other pages", () => {
    phone(true);
    const fresh = settingsWith({ filterPanelsOpen: { [INVENTORY_FILTER_PANEL]: true } });
    expect(foldPageFilters("/teams", fresh)).toBe(true);
    expect(fresh.calls).toEqual([{ filterPanelsOpen: { [TEAMS_FILTER_PANEL]: false } }]);
    expect(foldPageFilters("/convene", settingsWith({}))).toBe(false);
    phone(false);
    expect(foldPageFilters("/teams", settingsWith({}))).toBe(false);
  });
});
