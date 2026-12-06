import { describe, expect, it } from "vitest";
import {
  PHONE_CLOSED_PANELS,
  applyFirstRunDefaults,
  closedPanelsPatch,
  installFirstRunDefaults,
  wantsImpactSort,
  type FirstRunStores,
} from "./firstRunDefaults";

function fakeStores(config: Record<string, any>, active = "aemeath") {
  const writes: string[] = [];
  const stores: FirstRunStores = {
    config: () => config,
    addToConfig: (data) => {
      writes.push("config");
      const panels = (data as { filterPanelsOpen: Record<string, boolean> }).filterPanelsOpen;
      config.filterPanelsOpen = { ...config.filterPanelsOpen, ...panels };
    },
    setCharacterFilters: (character, surface, filters) => {
      writes.push(`${character}.${surface}`);
      config.characterFilters ??= {};
      config.characterFilters[character] ??= {};
      config.characterFilters[character][surface] = filters;
    },
    activeCharacter: () => active,
    emptyEchoFilters: () => ({ cost: null, sortBy: "default" }),
  };
  return { stores, writes, config };
}

function button(attr: string): HTMLButtonElement {
  const el = document.createElement("button");
  el.setAttribute(attr, "");
  document.body.appendChild(el);
  return el;
}

describe("calculator first-run defaults", () => {
  it("closes every picker panel the player never toggled, and leaves a toggled one alone", () => {
    expect(closedPanelsPatch(null)).toEqual(Object.fromEntries(PHONE_CLOSED_PANELS.map((k) => [k, false])));
    const patch = closedPanelsPatch({ filterPanelsOpen: { "workspace-echoes": true, "calculator-characters": false } });
    expect(patch?.["workspace-echoes"]).toBeUndefined();
    expect(patch?.["calculator-characters"]).toBeUndefined();
    expect(patch?.["workspace-weapons"]).toBe(false);
    const all = Object.fromEntries(PHONE_CLOSED_PANELS.map((k) => [k, true]));
    expect(closedPanelsPatch({ filterPanelsOpen: all })).toBeNull();
  });

  it("starts the echo picker on damage impact only for a character with nothing saved", () => {
    expect(wantsImpactSort({}, "aemeath")).toBe(true);
    expect(wantsImpactSort({ characterFilters: { aemeath: { weaponBrowser: {} } } }, "aemeath")).toBe(true);
    expect(wantsImpactSort({ characterFilters: { aemeath: { echoBrowser: { sortBy: "default" } } } }, "aemeath")).toBe(false);
    expect(wantsImpactSort({}, "")).toBe(false);
  });

  it("on a phone, the first Browse press closes the panels and sorts by impact; a saved choice wins after", () => {
    const { stores, writes, config } = fakeStores({});
    const browse = button("data-test-echo-item-browse");
    applyFirstRunDefaults(browse, stores, true);
    expect(config.filterPanelsOpen["workspace-echoes"]).toBe(false);
    expect(config.characterFilters.aemeath.echoBrowser).toEqual({ cost: null, sortBy: "impact" });
    // the player picks "Inventory order" and opens the filters: the next press changes nothing
    config.characterFilters.aemeath.echoBrowser.sortBy = "default";
    config.filterPanelsOpen["workspace-echoes"] = true;
    writes.length = 0;
    applyFirstRunDefaults(browse, stores, true);
    expect(writes).toEqual([]);
    expect(config.characterFilters.aemeath.echoBrowser.sortBy).toBe("default");
    expect(config.filterPanelsOpen["workspace-echoes"]).toBe(true);
    browse.remove();
  });

  it("on a desktop leaves the panels open, and the character picker's press leaves the echo sort alone", () => {
    const { stores, config } = fakeStores({});
    const choose = document.createElement("button");
    choose.title = "Choose a different character";
    applyFirstRunDefaults(choose, stores, false);
    expect(config.filterPanelsOpen).toBeUndefined();
    expect(config.characterFilters).toBeUndefined();
  });

  it("listens for opener presses only, and its undo stops listening", async () => {
    const { stores, writes } = fakeStores({});
    const undo = installFirstRunDefaults(document, async () => stores);
    const other = button("data-test-something-else");
    other.click();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(writes).toEqual([]);
    const browse = button("data-test-echo-item-browse");
    browse.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(writes).toContain("aemeath.echoBrowser");
    undo();
    writes.length = 0;
    (stores.config() as any).characterFilters = {};
    browse.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(writes).toEqual([]);
    other.remove();
    browse.remove();
  });
});
