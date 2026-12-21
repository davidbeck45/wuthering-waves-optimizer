// Wuthering Tools+ /echo-plan in two tabs: neither loses what the other set (batch 31).
import { createPinia, setActivePinia } from "pinia";
import { effectScope, nextTick, type EffectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mergeStates } from "./mergeState";
import { STORAGE_KEY, defaultState, loadState } from "./storage";
import { useEchoPlan, type EchoPlanModel } from "./useEchoPlan";

vi.mock("./sources", () => ({ loadSources: async () => ({ curated: {}, engine: {}, kits: {}, failed: [] }) }));

const scopes: EffectScope[] = [];
function openTab(): EchoPlanModel {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() => useEchoPlan())!;
}
/** the browser tells every other tab */
const tellOthers = (): void => void window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY, newValue: localStorage.getItem(STORAGE_KEY) }));

describe("two tabs on the echo plan", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });
  afterEach(() => {
    while (scopes.length) scopes.pop()!.stop();
  });

  it("keeps the first tab's ticks when the second one, opened before them, ticks another card", async () => {
    const [a, b] = [openTab(), openTab()];
    const [one, two, three] = a.plan.value.cards.map((c) => c.set);
    a.toggleDone(one!);
    a.toggleDone(two!);
    await nextTick();
    b.state.done[three!] = true;
    b.setCode("asia", "abc");
    await nextTick();
    await nextTick();
    expect(Object.keys(loadState().done).sort()).toEqual([one, two, three].sort());
    expect(Object.keys(loadState().grid).sort()).toEqual([one, two].sort());
    expect(loadState().codes).toEqual({ asia: "abc" });
    expect(Object.keys(b.state.done).sort()).toEqual([one, two, three].sort());
  });

  it("shows the other tab's ticks at once and keeps an untick", async () => {
    const [a, b] = [openTab(), openTab()];
    const set = a.plan.value.cards[0]!.set;
    a.state.done[set] = true;
    await nextTick();
    tellOthers();
    expect(b.state.done[set]).toBe(true);
    delete b.state.done[set];
    await nextTick();
    tellOthers();
    await nextTick();
    expect(a.state.done[set]).toBeUndefined();
    expect(loadState().done).toEqual({});
  });

  it("does not offer to undo Mark all once another tab has ticked something since", async () => {
    const [a, b] = [openTab(), openTab()];
    a.markAllDone();
    await nextTick();
    expect(a.canUndoMarkAll.value).toBe(true);
    b.state.done.OtherCard = true;
    await nextTick();
    tellOthers();
    expect(a.canUndoMarkAll.value).toBe(false);
  });

  it("does not bring a plan back that another tab deleted", async () => {
    openTab();
    localStorage.removeItem(STORAGE_KEY);
    tellOthers();
    await nextTick();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe("mergeStates", () => {
  it("merges lists, switches and pinned chips one by one, this tab first where both changed", () => {
    const base = { ...defaultState(), planned: ["A", "B"], overrides: { S: { "4:HP": "keep" as const } } };
    const ours = { ...base, planned: ["A", "C"], options: { ...base.options, keepAll4: true }, overrides: { S: { "4:HP": "discard" as const } }, savedAt: 5 };
    const theirs = { ...base, planned: ["A", "B", "D"], options: { ...base.options, pairCrit: false }, overrides: { S: { "4:HP": "keep" as const, "4:ATK": "keep" as const } }, savedAt: 9 };
    const m = mergeStates(base, ours, theirs);
    expect(m.planned).toEqual(["A", "C", "D"]);
    expect(m.options).toMatchObject({ keepAll4: true, pairCrit: false });
    expect(m.overrides).toEqual({ S: { "4:HP": "discard", "4:ATK": "keep" } });
    expect(m.savedAt).toBe(9);
  });

  it("takes a card's snapshot whole", () => {
    const snap = (keep: string[]) => ({ keep, characters: [] }) as never;
    const base = { ...defaultState(), grid: { S: snap(["4:HP"]) } };
    const m = mergeStates(base, { ...base, grid: { S: snap(["4:ATK"]) } }, { ...base, grid: { S: snap(["4:DEF"]) } });
    expect(m.grid.S).toEqual(snap(["4:ATK"]));
  });
});
