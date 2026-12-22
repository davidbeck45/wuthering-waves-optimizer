import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { CONVENE_PREFS_KEY, CONVENE_PREFS_VERSION, type ConvenePrefs } from "../prefs";
import { useConvenePrefs } from "./useConvene";

/** Another tab of the browser writes the entry: this one gets the event, never the other. */
function otherTab(prefs: Partial<ConvenePrefs>): void {
  const oldValue = localStorage.getItem(CONVENE_PREFS_KEY);
  const newValue = JSON.stringify({ v: CONVENE_PREFS_VERSION, tab: "banners", server: null, budgetAstrite: null, manualPity: {}, ...prefs });
  localStorage.setItem(CONVENE_PREFS_KEY, newValue);
  window.dispatchEvent(new StorageEvent("storage", { key: CONVENE_PREFS_KEY, oldValue, newValue }));
}

describe("Convene's preferences with two tabs open", () => {
  beforeEach(() => localStorage.clear());

  it("takes the server, the budget and the typed pity of the other tab, and stays on its own page tab", async () => {
    const prefs = useConvenePrefs();
    prefs.value.tab = "advisor";
    await nextTick();
    otherTab({ server: "asia", budgetAstrite: 16000, manualPity: { 1: { pity: 40, guaranteed: true } } });
    await nextTick();
    expect(prefs.value).toEqual({ tab: "advisor", server: "asia", budgetAstrite: 16000, manualPity: { 1: { pity: 40, guaranteed: true } } });
    // and its next change does not put the old server back
    prefs.value.budgetAstrite = 8000;
    await nextTick();
    expect(JSON.parse(localStorage.getItem(CONVENE_PREFS_KEY)!)).toMatchObject({ server: "asia", budgetAstrite: 8000 });
  });

  it("writes nothing when only the other tab's page tab differs: two tabs never answer each other", async () => {
    const prefs = useConvenePrefs();
    prefs.value = { tab: "advisor", server: "europe", budgetAstrite: null, manualPity: {} };
    await nextTick();
    const write = vi.spyOn(Storage.prototype, "setItem");
    otherTab({ server: "europe", tab: "pulls" });
    write.mockClear(); // the other tab's own write
    await nextTick();
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
  });
});
