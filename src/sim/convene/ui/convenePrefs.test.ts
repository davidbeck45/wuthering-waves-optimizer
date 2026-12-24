import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { CONVENE_PLAN_KEY, CONVENE_PREFS_KEY, CONVENE_PREFS_VERSION, type ConvenePrefs } from "../prefs";
import { emptyPullPlan, type PullPlan } from "../pullPlan";
import { useConvenePrefs } from "./useConvene";

/** Another tab of the browser writes the entry: this one gets the event, never the other. */
function otherTab(prefs: Partial<ConvenePrefs>): void {
  const oldValue = localStorage.getItem(CONVENE_PREFS_KEY);
  const newValue = JSON.stringify({ v: CONVENE_PREFS_VERSION, tab: "banners", server: null, budgetAstrite: null, manualPity: {}, ...prefs });
  localStorage.setItem(CONVENE_PREFS_KEY, newValue);
  window.dispatchEvent(new StorageEvent("storage", { key: CONVENE_PREFS_KEY, oldValue, newValue }));
}

function otherTabPlan(plan: PullPlan): void {
  const oldValue = localStorage.getItem(CONVENE_PLAN_KEY);
  const newValue = JSON.stringify(plan);
  localStorage.setItem(CONVENE_PLAN_KEY, newValue);
  window.dispatchEvent(new StorageEvent("storage", { key: CONVENE_PLAN_KEY, oldValue, newValue }));
}
const storedPlan = (): PullPlan | null => JSON.parse(localStorage.getItem(CONVENE_PLAN_KEY) ?? "null");

describe("Convene's preferences with two tabs open", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the pull plan when a tab of the site from before it writes the preferences, and takes the plan of the other tab", async () => {
    const prefs = useConvenePrefs();
    const plan = { ...emptyPullPlan(), by: "2027-02-01", radiant: 23, targets: ["a|Anna"] };
    prefs.value = { ...prefs.value, tab: "advisor", plan };
    await nextTick();
    expect(storedPlan()).toEqual(plan);
    otherTab({ tab: "simulator", budgetAstrite: 8800 }); // its record names no plan
    await nextTick();
    expect(prefs.value).toMatchObject({ budgetAstrite: 8800, plan });
    expect(storedPlan()).toEqual(plan);
    const write = vi.spyOn(Storage.prototype, "setItem");
    otherTabPlan({ ...plan, radiant: 40 });
    write.mockClear();
    await nextTick();
    expect(prefs.value.plan).toEqual({ ...plan, radiant: 40 });
    expect(write).not.toHaveBeenCalled(); // taken, not written back
    prefs.value = { ...prefs.value, plan: { ...prefs.value.plan!, forging: 5 } };
    await nextTick();
    expect(write.mock.calls.map(([key]) => key)).toEqual([CONVENE_PLAN_KEY]);
    expect(storedPlan()).toEqual({ ...plan, radiant: 40, forging: 5 });
    write.mockRestore();
    prefs.value = { tab: "advisor", server: null, budgetAstrite: null, manualPity: {} };
    await nextTick();
  });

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

  it("takes what the other tab changed without writing it back: with two quick changes on their way, the newer one stays", async () => {
    const prefs = useConvenePrefs();
    prefs.value = { tab: "advisor", server: "europe", budgetAstrite: null, manualPity: {} };
    await nextTick();
    const write = vi.spyOn(Storage.prototype, "setItem");
    otherTab({ server: "europe", budgetAstrite: 16000 });
    write.mockClear();
    await nextTick(); // written back here, the older budget overtook the newer one, and the two tabs never settled
    expect(write).not.toHaveBeenCalled();
    otherTab({ server: "europe", budgetAstrite: 32000 });
    write.mockClear();
    await nextTick();
    expect(write).not.toHaveBeenCalled();
    expect(prefs.value.budgetAstrite).toBe(32000);
    // the player's own next change is written as ever, back to an older value too
    prefs.value.budgetAstrite = 16000;
    await nextTick();
    expect(write).toHaveBeenCalledTimes(1);
    write.mockRestore();
  });
});
