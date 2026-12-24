// Wuthering Tools+: when the block under an empty result asks, waits, stops and goes (EmptyRepair.vue). The workers are
// a stub that holds each search until the test answers it.
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCharacterStore } from "../../stores/character";

/* eslint-disable @typescript-eslint/no-explicit-any */

const searches: Array<{ input: any; callbacks: any; cancelled: boolean }> = [];
vi.mock("../../workers/optimizerRun", () => ({
  runOptimizerWorkers: (input: any, callbacks: any) => {
    const entry = { input, callbacks, cancelled: false };
    searches.push(entry);
    return { cancel: () => (entry.cancelled = true) };
  },
}));
import EmptyRepair from "./EmptyRepair.vue";
import { runOptimizerWorkers } from "./lastRun";

const answer = async (value: number | null): Promise<void> => {
  searches.at(-1)!.callbacks.onFinished({ results: value === null ? [] : [{ targetValue: value }] });
  await flushPromises();
};
let store: any;
function ranAndFailed(tookMs: number, minStats: any[] = [{ id: "a", stat: "energyRegen", minValue: "140" }]) {
  store.characters = { Aemeath: { weapon: "Everbright", optimizer: { echoSets: ["Trail"], mainEchoes: ["Sigillum"], minStats, ignoreOtherResonantorEchoes: true } } };
  runOptimizerWorkers({ context: { character: "Aemeath", characters: store.characters }, minStats, target: "Rotation:r1", damageType: "Average", loadoutFormat: "43311", echoSetPassiveBuffs: { Trail: {} }, mainEchoStats: {}, mainEchoKeys: ["Sigillum"], echoes: [], topN: 50, workerCount: 2, rotationData: {} } as any, {} as any);
  searches.length = 0;
  return mount(EmptyRepair, { props: { character: "Aemeath", tookMs } });
}

beforeEach(() => {
  setActivePinia(createPinia());
  store = useCharacterStore();
});

describe("EmptyRepair", () => {
  it("looks by itself after a quick run, with the stat as the target and no minimums, and runs with what it offers", async () => {
    const block = ranAndFailed(900);
    expect(searches).toHaveLength(1);
    expect(searches[0]!.input).toMatchObject({ target: "Stat:energyRegen", minStats: [], topN: 1, loadoutFormat: "43311" });
    await answer(1.3129);
    expect(block.text()).toContain("Energy Regen: you ask for 140%. The echoes in this search reach 131.2%.");
    await block.get("[data-test-empty-repair-offer=set]").trigger("click");
    const rows = [{ id: "a", stat: "energyRegen", minValue: "131.2" }];
    expect(block.emitted("run")).toEqual([[["Trail"], ["Sigillum"], rows, { Trail: {} }, {}, "Rotation:r1", "Average", true, "43311"]]);
    expect(store.characters.Aemeath.optimizer.minStats).toEqual(rows);
  });

  it("waits for a press after a long run, and can be stopped", async () => {
    const block = ranAndFailed(6000);
    expect(searches).toHaveLength(0);
    await block.get("[data-test-empty-repair-ask]").trigger("click");
    expect(block.attributes("data-state")).toBe("working");
    await block.get("[data-test-empty-repair-stop]").trigger("click");
    await flushPromises();
    expect(searches[0]!.cancelled).toBe(true);
    expect(block.attributes("data-state")).toBe("ask");
  });

  it("can be stopped after a quick run too, once the check itself takes long", async () => {
    vi.useFakeTimers();
    try {
      const block = ranAndFailed(900);
      expect(block.find("[data-test-empty-repair-stop]").exists()).toBe(false);
      await vi.advanceTimersByTimeAsync(5000);
      await block.get("[data-test-empty-repair-stop]").trigger("click");
      expect(searches[0]!.cancelled).toBe(true);
      expect(block.attributes("data-state")).toBe("ask");
    } finally {
      vi.useRealTimers();
    }
  });

  it("says why every minimum has to go when one it cannot name is out of reach too", async () => {
    const block = ranAndFailed(900, [{ id: "a", stat: "energyRegen", minValue: "200" }, { id: "b", stat: "basicAttackDMGBonus", minValue: "900" }]);
    await answer(1.548);
    await answer(null);
    expect(block.findAll("[data-test-empty-repair-line]").map((l) => l.text())).toEqual(["Energy Regen: you ask for 200%. The echoes in this search reach 154.8%.", "No loadout meets your other minimum either."]);
    expect(block.get("[data-test-empty-repair-offer=drop]").text()).toBe("Run without any minimum");
  });

  it("stops when it leaves the screen, as it does the moment another run starts", async () => {
    const block = ranAndFailed(900);
    block.unmount();
    expect(searches[0]!.cancelled).toBe(true);
  });

  it("goes once the build or the settings are not what ran, and stays for a setting written out as its default", async () => {
    const block = ranAndFailed(900);
    await answer(1.3129);
    store.characters.Aemeath.optimizer = { ...store.characters.Aemeath.optimizer, damageType: "Average" };
    await flushPromises();
    expect(block.find("[data-test-empty-repair]").exists()).toBe(true);
    store.characters.Aemeath.weapon = "Other";
    await flushPromises();
    expect(block.find("[data-test-empty-repair]").exists()).toBe(false);
  });

  it("says that it could not be worked out when the workers fail, and offers it again", async () => {
    const block = ranAndFailed(900);
    searches[0]!.callbacks.onWorkerFailed(new Event("error"));
    await flushPromises();
    expect(block.text()).toContain("That could not be worked out.");
    await block.get("[data-test-empty-repair-ask]").trigger("click");
    await answer(null);
    // no loadouts at all: the minimum is not the reason, so it says nothing
    expect(block.find("[data-test-empty-repair]").exists()).toBe(false);
  });
});
