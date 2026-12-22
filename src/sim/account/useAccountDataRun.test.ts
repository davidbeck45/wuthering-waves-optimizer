// Wuthering Tools+ — what /account shows and keeps while it works (batch 31 audit, perf-04 and perf-06): the last whole
// figures stay on screen, marked with their age, until the new ones are whole; and the plan of what to invest in next
// goes on when the page is left.
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import { clearRankingMemory, savedRankings } from "../myRankings/rankingCache";
import type { RosterRanking } from "../myRankings/rankRoster";
import { RESULTS_CLEARED_KEY } from "../persist/savedResults";
import { INVEST_CACHE_KEY, clearPlanMemory, savedPlans } from "./investCache";
import type { InvestItem, InvestPlan, InvestProgress } from "./investPlan";
import { useAccountData } from "./useAccountData";

/* eslint-disable no-unused-vars -- the parameters of function types */
interface PlanCall {
  progress: (p: InvestProgress, items: InvestItem[]) => void;
  finish: (p: InvestPlan) => void;
  signal: { cancelled: boolean };
}
const h = vi.hoisted(() => ({ rankings: [] as Array<(r: unknown) => void>, plans: [] as unknown[] }));
/* eslint-enable no-unused-vars */
const plans = h.plans as PlanCall[];
vi.mock("../myRankings/rankRoster", async (real) => ({
  ...(await real<typeof import("../myRankings/rankRoster")>()),
  rankRoster: () => new Promise((finish) => h.rankings.push(finish)),
}));
vi.mock("./investPlan", async (real) => ({
  ...(await real<typeof import("./investPlan")>()),
  investPlan: (_c: unknown, _e: unknown, _t: unknown, _b: unknown, o: { onProgress: PlanCall["progress"]; signal: PlanCall["signal"] }) =>
    new Promise((finish) => h.plans.push({ progress: o.onProgress, finish, signal: o.signal })),
}));
vi.mock("../energy/energySubstats", async (real) => ({ ...(await real<typeof import("../energy/energySubstats")>()), erNeedsOf: () => Promise.resolve({}) }));

const ranking = (tag: string, ids = ["A", "B"]): RosterRanking =>
  ({ enemy: {}, characters: ids.map((id) => ({ id, tag, errors: [] })), teams: [], teamsSkipped: 0, computedAt: "2026-12-20T10:00:00.000Z" }) as unknown as RosterRanking;
const item = (id: string): InvestItem => ({ id: `${id}:s`, characterId: id, kind: "sequence", gain: 0.1 }) as unknown as InvestItem;
const plan = (...ids: string[]): InvestPlan => ({ items: ids.map(item), characters: ids.length, errors: [], computedAt: "2026-12-20T10:01:00.000Z", cancelled: false });

let pinia: Pinia;
async function open() {
  let data!: ReturnType<typeof useAccountData>;
  const view = mount(defineComponent({ setup: () => ((data = useAccountData()), () => null) }), { global: { plugins: [pinia] } });
  void data.refresh();
  await flushPromises();
  return { view, data, tags: () => data.shownRanking.value?.characters.map((c) => (c as unknown as { tag: string }).tag) ?? null, steps: () => data.shownItems.value?.map((i) => i.characterId) ?? null };
}
async function account(characters: Record<string, unknown>) {
  const { useCharacterStore } = await import("../../stores/character");
  useCharacterStore().characters = characters as never;
}

beforeEach(async () => {
  h.rankings.length = 0;
  h.plans.length = 0;
  sessionStorage.clear();
  localStorage.clear();
  clearRankingMemory();
  clearPlanMemory();
  pinia = createPinia();
  setActivePinia(pinia);
  await account({ A: { weapon: "x" }, B: { weapon: "y" } });
});
afterEach(() => vi.restoreAllMocks());

describe("/account while it works", () => {
  it("keeps the last figures and the last list on screen after a change, and takes no next step from them", async () => {
    const page = await open();
    h.rankings[0]!(ranking("old"));
    await flushPromises();
    plans[0]!.finish(plan("A"));
    await flushPromises();
    expect([page.tags(), page.steps(), page.data.earlierAt.value]).toEqual([["old", "old"], ["A"], null]);

    await account({ A: { weapon: "x", weaponLevel: 90 }, B: { weapon: "y" } });
    void page.data.refresh();
    await flushPromises();
    expect(page.tags()).toEqual(["old", "old"]);
    expect(page.data.earlierAt.value).toBe(Date.parse("2026-12-20T10:00:00.000Z"));
    expect(page.steps()).toEqual(["A"]);
    expect([page.data.ranking.value, page.data.freshItems.value]).toEqual([null, null]); // nothing is worked out from the old answer

    h.rankings[1]!(ranking("new"));
    await flushPromises();
    expect([page.tags(), page.data.earlierAt.value]).toEqual([["new", "new"], null]);
    plans[1]!.progress({ done: 1, total: 2, label: "B" }, [item("B")]);
    await flushPromises();
    expect([page.steps(), page.data.freshItems.value?.length, page.data.earlierItemsAt.value != null]).toEqual([["A"], 1, true]);
    plans[1]!.finish(plan("B", "A"));
    await flushPromises();
    expect([page.steps(), page.data.earlierItemsAt.value]).toEqual([["B", "A"], null]);
    page.view.unmount();
  });

  // batch 31, second check
  it("a second change during the run drops who is gone from the last figures too", async () => {
    const page = await open();
    h.rankings[0]!(ranking("old"));
    await flushPromises();
    plans[0]!.finish(plan("A", "B"));
    await flushPromises();
    await account({ A: { weapon: "z" }, B: { weapon: "y" } });
    void page.data.refresh();
    await flushPromises();
    expect([page.tags(), page.steps()]).toEqual([["old", "old"], ["A", "B"]]);
    await account({ A: { weapon: "z" } });
    void page.data.refresh();
    await flushPromises();
    expect([page.tags(), page.steps()]).toEqual([["old"], ["A"]]);
    page.view.unmount();
  });

  it("takes no next step from the list of the account before, when the changed account's ranking is already kept", async () => {
    const page = await open();
    h.rankings[0]!(ranking("one"));
    await flushPromises();
    plans[0]!.finish(plan("A"));
    await flushPromises();
    vi.spyOn(savedRankings, "read").mockResolvedValue({ value: ranking("kept"), savedAt: 5 } as never);
    vi.spyOn(savedPlans, "read").mockReturnValue(new Promise(() => undefined)); // still being read
    await account({ A: { weapon: "z" }, B: { weapon: "y" } });
    void page.data.refresh();
    await flushPromises();
    expect([page.tags(), page.data.freshItems.value]).toEqual([["kept", "kept"], null]);
    page.view.unmount();
  });

  it("opens on the last figures this browser saved when the account changed since, without who is no longer set up", async () => {
    vi.spyOn(savedRankings, "latest").mockResolvedValue({ value: ranking("saved", ["A", "B", "Gone"]), savedAt: 5, fingerprint: "v6:old:1:ia" });
    vi.spyOn(savedPlans, "read").mockImplementation((fp) => Promise.resolve(fp === "v6:old:1:ia" ? { value: { key: `${fp}|er:`, plan: plan("Gone", "B") }, savedAt: 5 } : null));
    const page = await open();
    expect([page.tags(), page.steps(), page.data.rankingStatus.value.state]).toEqual([["saved", "saved"], ["B"], "running"]);
    page.view.unmount();
  });

  it("shows nothing of an account that was swapped for another one", async () => {
    vi.spyOn(savedRankings, "latest").mockResolvedValue({ value: ranking("other", ["X", "Y", "Z", "A"]), savedAt: 5, fingerprint: "v6:old:1:ia" });
    const page = await open();
    expect([page.tags(), page.data.earlierAt.value]).toEqual([[], null]);
    page.view.unmount();
  });

  it("goes on with the plan when the page is left, and joins it on coming back", async () => {
    const first = await open();
    h.rankings[0]!(ranking("one"));
    await flushPromises();
    plans[0]!.progress({ done: 1, total: 2, label: "A" }, [item("A")]);
    first.view.unmount();
    await flushPromises();
    expect(plans[0]!.signal.cancelled).toBe(false);

    const second = await open();
    expect([plans.length, second.steps(), second.data.planStatus.value.done]).toEqual([1, ["A"], 1]);
    second.view.unmount();
    plans[0]!.finish(plan("A", "B"));
    await flushPromises();

    const third = await open(); // whole, with nobody listening when it ended
    expect([plans.length, third.steps(), third.data.planStatus.value.state]).toEqual([1, ["A", "B"], "done"]);
    third.view.unmount();
  });

  it("stops a plan that is no longer asked for: Score again, or an account that changed", async () => {
    const page = await open();
    h.rankings[0]!(ranking("one"));
    await flushPromises();
    void page.data.refresh(true);
    await flushPromises();
    expect(plans[0]!.signal.cancelled).toBe(true);
    h.rankings[1]!(ranking("two"));
    await flushPromises();
    expect(plans.length).toBe(2);
    await account({ A: { weapon: "z" }, B: { weapon: "y" } });
    void page.data.refresh();
    await flushPromises();
    expect(plans[1]!.signal.cancelled).toBe(true);
    page.view.unmount();
  });

  it("keeps nothing of a plan that was running when Clear was pressed", async () => {
    const first = await open();
    h.rankings[0]!(ranking("one"));
    await flushPromises();
    localStorage.setItem(RESULTS_CLEARED_KEY, "1");
    plans[0]!.finish(plan("A"));
    await flushPromises();
    expect(first.steps()).toEqual(["A"]); // this page still shows it
    first.view.unmount();
    expect([sessionStorage.getItem(INVEST_CACHE_KEY), localStorage.getItem(RESULTS_CLEARED_KEY)]).toEqual([null, "1"]);
  });
});
