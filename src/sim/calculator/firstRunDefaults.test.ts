import { describe, expect, it, vi } from "vitest";
import {
  PHONE_CLOSED_PANELS,
  SORT_PENDING,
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
    removePanels: (keys) => {
      writes.push(`remove:${keys.join(",")}`);
      for (const key of keys) if (config.filterPanelsOpen?.[key] === false) delete config.filterPanelsOpen[key];
    },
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

  it("on a phone, the first Browse press closes the panels and keeps Ryan's inventory order", () => {
    // scoring every echo takes seconds on a phone and the list would re-order under the finger when it lands
    const { stores, config } = fakeStores({});
    const browse = button("data-test-echo-item-browse");
    expect(applyFirstRunDefaults(browse, stores, true)).toEqual([...PHONE_CLOSED_PANELS]);
    expect(config.filterPanelsOpen["workspace-echoes"]).toBe(false);
    expect(config.characterFilters).toBeUndefined();
    browse.remove();
  });

  it("on a desktop, the first Browse press sorts by impact; a saved choice wins after", () => {
    const { stores, writes, config } = fakeStores({});
    const browse = button("data-test-echo-item-browse");
    expect(applyFirstRunDefaults(browse, stores, false)).toEqual([]);
    expect(config.filterPanelsOpen).toBeUndefined();
    expect(config.characterFilters.aemeath.echoBrowser).toEqual({ cost: null, sortBy: "impact" });
    // the player picks "Inventory order" and opens the filters: the next press changes nothing
    config.characterFilters.aemeath.echoBrowser.sortBy = "default";
    config.filterPanelsOpen = { ...Object.fromEntries(PHONE_CLOSED_PANELS.map((k) => [k, false])), "workspace-echoes": true };
    writes.length = 0;
    applyFirstRunDefaults(browse, stores, false);
    applyFirstRunDefaults(browse, stores, true);
    expect(writes.filter((w) => w !== "config")).toEqual([]);
    expect(config.characterFilters.aemeath.echoBrowser.sortBy).toBe("default");
    expect(config.filterPanelsOpen["workspace-echoes"]).toBe(true);
    browse.remove();
  });

  it("on a desktop leaves the panels open, and the character picker's press leaves the echo sort alone", () => {
    const { stores, config } = fakeStores({});
    const choose = document.createElement("button");
    choose.title = "Anderen Charakter wählen"; // his title follows the chosen language
    choose.setAttribute("data-test-workspace-avatar", "Aemeath");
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
    // the list is held until the first-run sort is written
    expect(document.documentElement.hasAttribute(SORT_PENDING)).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(writes).toContain("aemeath.echoBrowser");
    expect(document.documentElement.hasAttribute(SORT_PENDING)).toBe(false);
    undo();
    writes.length = 0;
    (stores.config() as any).characterFilters = {};
    browse.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(writes).toEqual([]);
    other.remove();
    browse.remove();
  });

  describe("the phone's closed panels are a default, not a choice", () => {
    const phone = (matches: boolean) => {
      window.matchMedia = vi.fn(
        (q: string) => ({ matches, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
      );
    };
    const tick = () => new Promise((r) => setTimeout(r, 0));
    function picker(): HTMLDialogElement {
      const dialog = document.createElement("dialog");
      dialog.setAttribute("open", "");
      const toggle = document.createElement("button");
      toggle.setAttribute("data-test-filter-panel-toggle", "");
      dialog.appendChild(toggle);
      document.body.appendChild(dialog);
      return dialog;
    }

    it("takes the default out again when the picker closes, so a desktop still opens with the filters open", async () => {
      phone(true);
      const { stores, config } = fakeStores({ filterPanelsOpen: { "calculator-weapons": true } });
      const undo = installFirstRunDefaults(document, async () => stores);
      const browse = button("data-test-echo-item-browse");
      browse.click();
      await tick();
      const dialog = picker();
      await tick();
      // while the picker is up the panels read closed
      expect(config.filterPanelsOpen["workspace-echoes"]).toBe(false);
      dialog.removeAttribute("open");
      await tick();
      // gone again: Ryan's `?? true` opens it on the next device; the player's own earlier choice stays
      expect(config.filterPanelsOpen).toEqual({ "calculator-weapons": true });
      dialog.remove();
      browse.remove();
      undo();
      vi.restoreAllMocks();
    });

    it("keeps what the player toggled, and takes the rest out when the page goes away", async () => {
      phone(true);
      const { stores, config } = fakeStores({});
      const undo = installFirstRunDefaults(document, async () => stores);
      const browse = button("data-test-echo-item-browse");
      browse.click();
      await tick();
      const dialog = picker();
      await tick();
      const toggle = dialog.querySelector("button")!;
      // Ryan's toggle writes the player's choice after the capture listener has seen the press
      toggle.addEventListener("click", () => stores.addToConfig({ filterPanelsOpen: { "workspace-echoes": true } }));
      toggle.click();
      await tick();
      // and closes it again: still the player's choice, a boolean that stays
      config.filterPanelsOpen["workspace-echoes"] = false;
      window.dispatchEvent(new Event("pagehide"));
      expect(config.filterPanelsOpen).toEqual({ "workspace-echoes": false });
      dialog.remove();
      browse.remove();
      undo();
      vi.restoreAllMocks();
    });

    it("writes nothing on a desktop", async () => {
      phone(false);
      const { stores, config } = fakeStores({});
      const undo = installFirstRunDefaults(document, async () => stores);
      const choose = document.createElement("button");
      choose.title = "Anderen Charakter wählen"; // his title follows the chosen language
    choose.setAttribute("data-test-workspace-avatar", "Aemeath");
      document.body.appendChild(choose);
      choose.click();
      await tick();
      expect(config.filterPanelsOpen).toBeUndefined();
      choose.remove();
      undo();
      vi.restoreAllMocks();
    });
  });
});
