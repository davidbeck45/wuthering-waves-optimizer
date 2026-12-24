// Wuthering Tools+ — from the pull advisor into the odds (batch 36, day-02 and day-03): the amounts the advisor counted
// come along, the player's own are set aside and not lost, and Back returns to the advisor.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { emptyOdds, readOdds, writeOdds, type OddsEvent, type OddsTopUp } from "../odds";
import type { ConvenePrefillRequest } from "./types";

const request: ConvenePrefillRequest = {
  prefill: { mode: "character", startingPity: 3, guaranteedNextFeatured: false, currentOwnedIndex: 1, targetIndex: 2 },
  note: "The simulator now aims for Mornye S2.",
  amounts: { astrite: 34_940, wishes: 5 },
};
vi.mock("./ConveneAdvisorTab.vue", () => ({
  __esModule: true,
  __isTeleport: false,
  __isKeepAlive: false,
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  default: { emits: ["prefill"], setup: (_: unknown, { emit }: { emit: (e: string, r: unknown) => void }) => () => h("button", { "data-odds": "", onClick: () => emit("prefill", request) }) },
}));

import ConvenePlus from "./ConvenePlus.vue";

const refs = {
  mode: ref("character"),
  pity: ref(0),
  guaranteed: ref(false),
  owned: ref(-1),
  target: ref(0),
  astrite: ref(0),
  lunite: ref(0),
  wishes: ref(0),
  days: ref(0),
  subscription: ref(false),
  runsFantasies: ref(0),
  runsTower: ref(0),
  runsWastes: ref(0),
  events: ref<OddsEvent[]>([]),
  topUps: ref<OddsTopUp[]>([]),
};
const Page = defineComponent(() => () => h(ConvenePlus as never, Object.fromEntries(Object.entries(refs).flatMap(([k, r]) => [[k, r.value], [`onUpdate:${k}`, (v: never) => (r.value = v)]]))));

async function open() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/account", component: { template: "<p>account</p>" } }, { path: "/convene", component: Page }] });
  await router.push("/account");
  await router.push("/convene?tab=advisor");
  const w = mount(RouterView, { global: { plugins: [router, createPinia()] }, attachTo: document.body });
  await vi.waitFor(() => expect(w.find("[data-odds]").exists()).toBe(true));
  return { w, router };
}

describe("the pull advisor's step into the odds", () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn() as never;
    Object.assign(refs.astrite, { value: 0 });
    refs.wishes.value = refs.days.value = 0;
    refs.events.value = [];
  });

  it("brings the Astrite and Tides the advisor counted, from the top of the page", async () => {
    const { w } = await open();
    await w.get("[data-odds]").trigger("click");
    await nextTick();
    expect([refs.astrite.value, refs.wishes.value, refs.pity.value, refs.target.value]).toEqual([34_940, 5, 3, 2]);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
    expect(w.find("[data-test-convene-odds-put-back]").exists()).toBe(false);
    w.unmount();
  });

  it("Back returns to the advisor, where the button was; a change of tab leaves no entry", async () => {
    const { w, router } = await open();
    Object.defineProperty(window, "scrollY", { value: 640, configurable: true });
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 5_000, configurable: true });
    await w.get("[data-odds]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/convene");
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe("/convene?tab=advisor"));
    await vi.waitFor(() => expect(w.find("[data-odds]").exists()).toBe(true));
    await vi.waitFor(() => expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 640, behavior: "instant" }));
    await w.get("[data-test-convene-tabs] [data-test-seg-option='simulator']").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/convene");
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe("/account"));
    w.unmount();
  });

  it("sets the player's own amounts aside, also when pressed twice, and puts them back", async () => {
    refs.astrite.value = 1_600;
    refs.days.value = 12;
    refs.events.value = [{ id: 1, name: "Login", astrite: 800 }];
    const { w, router } = await open();
    for (let i = 0; i < 2; i++) {
      await w.get("[data-odds]").trigger("click");
      await flushPromises();
      expect([refs.astrite.value, refs.days.value, refs.events.value]).toEqual([34_940, 0, []]);
      if (i) break;
      await router.replace("/convene?tab=advisor");
      await vi.waitFor(() => expect(w.find("[data-odds]").exists()).toBe(true));
    }
    await w.get("[data-test-convene-odds-put-back]").trigger("click");
    expect([refs.astrite.value, refs.days.value, refs.events.value]).toEqual([1_600, 12, [{ id: 1, name: "Login", astrite: 800 }]]);
    expect(w.find("[data-test-convene-odds-put-back]").exists()).toBe(false);
    w.unmount();
  });

  it("keeps the player's own amounts in this browser under the advisor's, and an amount typed over those is theirs", async () => {
    const kept = (): number[] => {
      const o = readOdds(5);
      return o ? [o.astrite, o.days] : [];
    };
    refs.astrite.value = 1_600;
    refs.days.value = 12;
    writeOdds({ ...emptyOdds(), astrite: 1_600, days: 12 });
    const first = await open();
    await first.w.get("[data-odds]").trigger("click");
    await flushPromises();
    expect(refs.astrite.value).toBe(34_940);
    // the page left on the advisor's amounts: they are nobody's to keep, and the line under the tabs does not say so
    expect(first.w.find("[data-test-convene-odds-clear]").exists()).toBe(false);
    window.dispatchEvent(new Event("pagehide"));
    first.w.unmount();
    expect(kept()).toEqual([1_600, 12]);

    const again = await open();
    await vi.waitFor(() => expect([refs.astrite.value, refs.days.value]).toEqual([1_600, 12]));
    await again.w.get("[data-odds]").trigger("click");
    await flushPromises();
    refs.astrite.value = 40_000;
    await flushPromises();
    again.w.unmount();
    expect(kept()).toEqual([40_000, 0]);
  });
});
