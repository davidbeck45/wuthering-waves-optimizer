// Wuthering Tools+ — "Someone new": one press asks about all of them at once, stop drops the answer, another set of
// banners starts over (batch 36, P2). The engine side is the selector's own tests.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import type { ResonatorPickRow } from "../../weaponValue/selector";

const asked: string[][] = [];
let answer: () => Promise<ResonatorPickRow[]> = async () => [];
vi.mock("../../weaponValue/selector", () => ({
  rankResonatorPool: vi.fn((input: { items: string[] }) => {
    asked.push([...input.items]);
    return answer();
  }),
}));
vi.mock("../../weaponValue/selectorRiley", () => ({ browserSelectorRiley: vi.fn(async () => ({})) }));

import { accountAdoptions } from "../../storage/crossTabSync";
import ConveneCompareNew from "./ConveneCompareNew.vue";

const team = (key: string, dps: number) => ({ team: [key, "Lynae", "Aemeath"], teamKey: key, dps });
const row = (key: string, dps: number): ResonatorPickRow => ({ key, status: "new", setUp: false, sequence: null, dupe: null, uplift: null, newTeams: { count: 2, best: team(key, dps), top: [] }, ran: null, note: null });
const open = () =>
  mount(ConveneCompareNew, {
    props: { keys: ["Anna", "Lucy"], costOf: (key: string) => (key === "Anna" ? "81 pulls on average, 60% by Jan 14." : null) },
    global: { plugins: [createPinia()], stubs: { RouterLink: { props: ["to"], template: "<a :href='to'><slot /></a>" } } },
  });

enableAutoUnmount(afterEach);

describe("Someone new", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    asked.length = 0;
  });

  it("asks nothing until pressed, then once for all of them: a sentence and a card each, with the price", async () => {
    answer = async () => [row("Lucy", 220000), row("Anna", 180000)];
    const w = open();
    expect(w.text()).toContain("Anna and Lucy are not set up on your account.");
    expect(asked).toEqual([]);
    await w.get("[data-test-convene-compare-run]").trigger("click");
    await vi.waitFor(() => expect(w.find("[data-test-convene-compare-answer]").exists()).toBe(true));
    expect(asked).toEqual([["Anna", "Lucy"]]);
    expect(w.get("[data-test-convene-compare-answer]").text()).toContain("Lucy would be in the strongest new team, 220,000 DPS");
    expect(w.get("[data-test-convene-compare-card='Anna']").text()).toContain("81 pulls on average, 60% by Jan 14.");
    expect(w.get("a[href='/weapons?tab=selector']").text()).toBe("Compare any others");
  });

  it("stopped: the late answer is dropped", async () => {
    let finish: (rows: ResonatorPickRow[]) => void = () => {};
    answer = () => new Promise((resolve) => (finish = resolve));
    const w = open();
    await w.get("[data-test-convene-compare-run]").trigger("click");
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    await w.get("[data-test-convene-compare-stop]").trigger("click");
    finish([row("Anna", 1)]);
    await flushPromises();
    expect(w.find("[data-test-convene-compare-answer]").exists()).toBe(false);
    expect(w.get("[data-test-convene-compare-run]").text()).toBe("Compare them");
  });

  it("another set of banners takes the old answer away", async () => {
    answer = async () => [row("Lucy", 220000), row("Anna", 180000)];
    const w = open();
    await w.get("[data-test-convene-compare-run]").trigger("click");
    await vi.waitFor(() => expect(w.find("[data-test-convene-compare-answer]").exists()).toBe(true));
    await w.setProps({ keys: ["Rebecca", "Lucy"] });
    expect(w.find("[data-test-convene-compare-answer]").exists()).toBe(false);
  });

  it("asks again when another tab changed the account, and nothing before it was asked at all", async () => {
    answer = async () => [row("Lucy", 220000), row("Anna", 180000)];
    const w = open();
    accountAdoptions.value += 1;
    await new Promise((r) => setTimeout(r, 600));
    expect(asked).toEqual([]);
    await w.get("[data-test-convene-compare-run]").trigger("click");
    await vi.waitFor(() => expect(w.find("[data-test-convene-compare-answer]").exists()).toBe(true));
    answer = async () => [row("Lucy", 90000), row("Anna", 80000)];
    accountAdoptions.value += 1;
    await vi.waitFor(() => expect(w.get("[data-test-convene-compare-answer]").text()).toContain("90,000 DPS"), 5_000);
  }, 10_000);
});
