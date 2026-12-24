// Wuthering Tools+ Echo Lab — the re-roll log on the page: the "I re-rolled this" sheet (the stats and values offered,
// never a stat twice, never all five kept, the Transducers by lines kept, a kept result written through the inventory
// store when the sheet closes) and "Your re-rolls" (empty, the totals, the rule, Undo, remove). No engine: the Echo Lab
// client and `useEchoLab` are stubbed; the inventory store is Ryan's own, on a fresh Pinia.
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { useInventoryStore } from "../../stores/inventory";
import { rollTiers } from "../substats/substatWeights";
import EchoLabRerollLog from "./EchoLabRerollLog.vue";
import EchoLabRerollLogButton from "./EchoLabRerollLogButton.vue";
import type { LockPlan, LockSetPlan, RerollAdviceResult } from "./rerollAdvice";
import { REROLL_LOG_KEY, type RerollLogEntry } from "./rerollLog";
import { DEFAULT_VIEW } from "./transducerView";

const refreshes = vi.hoisted(() => ({ n: 0 }));
vi.mock("./useEchoLab", () => ({
  useEchoLab: () => ({
    snapshot: () => ({ account: { characters: {}, echoes: [] }, fingerprint: "f" }),
    refresh: async () => {
      refreshes.n += 1;
    },
  }),
}));
// the worker answers with the need it counted (rerollOutcome's `erNeed`), as pass.ts does once it passes `job.erNeed` on
const jobs: any[] = ((globalThis as any).__rlogJobs = []);
vi.mock("./echoLabClient", () => ({
  getEchoLabClient: () => ({
    run: async (job: any) => {
      (globalThis as any).__rlogJobs.push(job);
      return { characterId: "Phrolova", slot: 1, base: 100, score: 103, change: 0.03, erNeed: job.erNeed ?? null };
    },
  }),
}));
vi.mock("vue-router", () => ({ useRoute: () => ({ path: "/echo-lab", query: { tab: "transducers" } }) }));

const BEFORE = [
  { field: 1, key: "CritRate", value: 8.1 },
  { field: 2, key: "CritDMG", value: 16.2 },
  { field: 3, key: "HP", value: 8.6 },
  { field: 4, key: "DEF_FLAT", value: 50 },
  { field: 5, key: "ATK", value: 7.9 },
];
const echoRecord = () => ({ echoId: "e1", echo: "Tambourinist", type: 1, ...Object.fromEntries(BEFORE.flatMap((l) => [[`echoSubStatsType${l.field}`, l.key], [`echoSubStatsValue${l.field}`, l.value]])) });

const setPlan = (locked: number[]): LockSetPlan => ({
  locks: locked.length,
  lockedFields: locked,
  rerolledFields: [1, 2, 3, 4, 5].filter((f) => !locked.includes(f)),
  cost: locked.length <= 2 ? 1 : locked.length - 1,
  method: "counted",
  pImprove: 0.25,
  expectedGain: 0.012,
  expectedChange: 0,
  gainPerTransducer: 0.006,
  transducersPerSuccess: 8,
});
const plan = { ...setPlan([1, 2, 5]), p10: 0, p50: 0, p90: 0.02, bestOf: [0.012], top: { gain: 0.05, lines: [], chance: 0.01 } } as LockPlan;
const advice = {
  characterId: "Phrolova",
  name: "Phrolova",
  slot: 1,
  echoId: "e1",
  echo: "Tambourinist",
  base: 100,
  lines: BEFORE.map((l, i) => ({ ...l, worth: 0, freshWorth: 0, delta: 0, rank: i + 1, advice: "lock" })),
  plans: [plan],
  recommended: plan,
  allPlans: [setPlan([1, 2, 5]), setPlan([1, 2])],
  lockCostNote: "",
  assumptions: [],
  scorings: 0,
  erNeed: null,
  erHave: null,
} as unknown as RerollAdviceResult;

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await nextTick();
  await new Promise((r) => setTimeout(r, 0));
  await nextTick();
};

// jsdom has no modal dialog: open and close it the way a browser does (the `open` attribute, a close event)
// eslint-disable-next-line no-unused-vars -- the type of `this`, not a parameter
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
// eslint-disable-next-line no-unused-vars -- the type of `this`, not a parameter
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  this.removeAttribute("open");
  this.dispatchEvent(new Event("close"));
};

let inventory: ReturnType<typeof useInventoryStore>;
beforeEach(() => {
  localStorage.clear();
  // another tab cleared the storage: the page's copy of the log follows (the module keeps one for the whole page)
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  setActivePinia(createPinia());
  inventory = useInventoryStore();
  inventory.saveEcho(echoRecord());
  refreshes.n = 0;
});

const mountSheet = () => mount(EchoLabRerollLogButton, { props: { advice, plan }, attachTo: document.body });
const options = (w: ReturnType<typeof mountSheet>, sel: string): string[] => w.find(sel).findAll("option").filter((o) => o.attributes("disabled") === undefined).map((o) => o.attributes("value")!);
async function choose(w: ReturnType<typeof mountSheet>, sel: string, value: string | number): Promise<void> {
  const s = w.find(sel);
  (s.element as HTMLSelectElement).value = String(value);
  await s.trigger("change");
}

describe("the 'I re-rolled this' sheet", () => {
  it("is an empty shell until its button is pressed: a ranking carries one on every row", async () => {
    const w = mountSheet();
    const sheet = w.find("[data-test-rlog-sheet]");
    expect(sheet.exists()).toBe(true);
    expect(sheet.find("[data-test-rlog-keep]").exists()).toBe(false);
    expect(sheet.findAll("select")).toHaveLength(0);
    await w.find("[data-test-rlog-open]").trigger("click");
    await flush();
    expect(sheet.findAll("[data-test-rlog-keep]").length).toBe(5);
    w.unmount();
  });

  it("starts from the plan's lines kept, offers only stats the kept lines do not hold, never one twice, only the game's values", async () => {
    const w = mountSheet();
    await w.find("[data-test-rlog-open]").trigger("click");
    await flush();
    expect(w.findAll("[data-test-rlog-keep]").filter((b) => b.attributes("aria-pressed") === "true").map((b) => b.attributes("data-test-rlog-keep"))).toEqual(["1", "2", "5"]);
    expect(w.find("[data-test-rlog-cost]").text()).toContain("2 Transducers");
    expect(w.findAll("[data-test-rlog-line]").map((l) => l.attributes("data-test-rlog-line"))).toEqual(["3", "4"]);
    const first = options(w, "[data-test-rlog-stat='3']");
    expect(first).toHaveLength(10);
    expect(first).not.toContain("CritRate");
    expect(first).not.toContain("CritDMG");
    expect(first).not.toContain("ATK");
    await choose(w, "[data-test-rlog-stat='3']", "EnergyRegen");
    expect(options(w, "[data-test-rlog-stat='4']")).not.toContain("EnergyRegen");
    expect(options(w, "[data-test-rlog-value='3']").map(Number)).toEqual([...rollTiers("EnergyRegen")]);
    w.unmount();
  });

  it("never keeps all five: with four kept the fifth cannot be switched", async () => {
    const w = mountSheet();
    await w.find("[data-test-rlog-open]").trigger("click");
    await w.find("[data-test-rlog-keep='3']").trigger("click");
    expect(w.find("[data-test-rlog-cost]").text()).toContain("4 lines locked: 3 Transducers");
    expect(w.find("[data-test-rlog-keep='4']").attributes("disabled")).toBeDefined();
    await w.find("[data-test-rlog-keep='1']").trigger("click");
    expect(w.find("[data-test-rlog-cost]").text()).toContain("3 lines locked: 2 Transducers");
    w.unmount();
  });

  it("logs a kept result; the echo takes the new lines through the store when the sheet closes, and Undo puts them back", async () => {
    const w = mountSheet();
    await w.find("[data-test-rlog-open]").trigger("click");
    expect(w.find("[data-test-rlog-save='kept']").attributes("disabled")).toBeDefined();
    await choose(w, "[data-test-rlog-stat='3']", "EnergyRegen");
    await choose(w, "[data-test-rlog-value='3']", rollTiers("EnergyRegen")[0]);
    await choose(w, "[data-test-rlog-stat='4']", "HP");
    await choose(w, "[data-test-rlog-value='4']", rollTiers("HP")[2]);
    await w.find("[data-test-rlog-save='kept']").trigger("click");
    await flush();
    expect(w.find("[data-test-rlog-measured]").text()).toContain("+3.00% of");
    const stored = JSON.parse(localStorage.getItem(REROLL_LOG_KEY)!).entries as RerollLogEntry[];
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ result: "kept", cost: 2, keptFields: [1, 2, 5], measured: 0.03, written: false, advice: { pImprove: 0.25, expectedGain: 0.012 } });
    // not yet: the sheet is open
    expect(inventory.getEchoById("e1").echoSubStatsType3).toBe("HP");
    (w.find("[data-test-rlog-sheet]").element as HTMLDialogElement).close();
    await flush();
    expect(inventory.getEchoById("e1").echoSubStatsType3).toBe("EnergyRegen");
    expect(inventory.getEchoById("e1").echoSubStatsValue4).toBe(rollTiers("HP")[2]);
    expect(refreshes.n).toBe(1);

    const log = mount(EchoLabRerollLog, { props: { advices: [advice], view: DEFAULT_VIEW } });
    await log.find(`[data-test-rlog-entry-undo]`).trigger("click");
    expect(inventory.getEchoById("e1").echoSubStatsType3).toBe("HP");
    expect(inventory.getEchoById("e1").echoSubStatsValue4).toBe(50);
    expect(log.find("[data-test-rlog-entry-result]").text()).toContain("undone");
    expect(log.find("[data-test-rlog-entry-undo]").exists()).toBe(false);
    log.unmount();
    w.unmount();
  });

  it("measures with the Energy Regen need the advice was read on, and says the figure counts it", async () => {
    const w = mount(EchoLabRerollLogButton, { props: { advice: { ...advice, erNeed: 111.22 }, plan }, attachTo: document.body });
    await w.find("[data-test-rlog-open]").trigger("click");
    await choose(w, "[data-test-rlog-stat='3']", "EnergyRegen");
    await choose(w, "[data-test-rlog-value='3']", rollTiers("EnergyRegen")[0]);
    await choose(w, "[data-test-rlog-stat='4']", "HP");
    await choose(w, "[data-test-rlog-value='4']", rollTiers("HP")[2]);
    await w.find("[data-test-rlog-save='discarded']").trigger("click");
    await flush();
    expect(jobs.at(-1)).toMatchObject({ kind: "rerollOutcome", erNeed: 111.22 });
    expect(w.find("[data-test-rlog-measured]").text()).toContain("counting their Energy Regen need of 111.2%");
    expect(JSON.parse(localStorage.getItem(REROLL_LOG_KEY)!).entries.at(-1).erNeed).toBe(111.22);
    w.unmount();
  });

  it("Undo leaves an echo edited since alone, and says so", async () => {
    const w = mountSheet();
    await w.find("[data-test-rlog-open]").trigger("click");
    await choose(w, "[data-test-rlog-stat='3']", "EnergyRegen");
    await choose(w, "[data-test-rlog-value='3']", rollTiers("EnergyRegen")[0]);
    await choose(w, "[data-test-rlog-stat='4']", "HP");
    await choose(w, "[data-test-rlog-value='4']", rollTiers("HP")[0]);
    await w.find("[data-test-rlog-save='kept']").trigger("click");
    await flush();
    (w.find("[data-test-rlog-sheet]").element as HTMLDialogElement).close();
    await flush();
    // the player edits the echo by hand afterwards
    inventory.patchEcho("e1", { echoSubStatsType1: "ATK_FLAT", echoSubStatsValue1: 40 });
    const log = mount(EchoLabRerollLog, { props: { advices: [advice], view: DEFAULT_VIEW } });
    await log.find("[data-test-rlog-entry-undo]").trigger("click");
    expect(log.text()).toContain("edited since");
    expect(inventory.getEchoById("e1")).toMatchObject({ echoSubStatsType1: "ATK_FLAT", echoSubStatsType3: "EnergyRegen" });
    log.unmount();
    w.unmount();
  });

  it("a kept result the page never wrote (reloaded, or left with Back, before the sheet closed) can still be put on the echo from the log", async () => {
    const after = [BEFORE[0], BEFORE[1], { field: 3, key: "EnergyRegen", value: 6.8 }, { field: 4, key: "HP", value: 7.9 }, BEFORE[4]];
    const entry: RerollLogEntry = { id: "p", at: 1, characterId: "Phrolova", slot: 1, echoId: "e1", echo: "Tambourinist", before: BEFORE, keptFields: [1, 2, 5], after, result: "kept", cost: 2, advice: null, measured: 0.03, written: false };
    localStorage.setItem(REROLL_LOG_KEY, JSON.stringify({ v: 1, entries: [entry] }));
    window.dispatchEvent(new StorageEvent("storage", { key: REROLL_LOG_KEY }));
    const log = mount(EchoLabRerollLog, { props: { advices: [advice], view: DEFAULT_VIEW } });
    await flush();
    expect(log.find("[data-test-rlog-entry-pending='p']").text()).toContain("Not on the echo yet");
    await log.find("[data-test-rlog-entry-write='p']").trigger("click");
    expect(inventory.getEchoById("e1").echoSubStatsType3).toBe("EnergyRegen");
    expect(inventory.getEchoById("e1").echoSubStatsValue4).toBe(7.9);
    expect(log.find("[data-test-rlog-entry-write='p']").exists()).toBe(false);
    expect(log.find("[data-test-rlog-entry-undo]").exists()).toBe(true);
    log.unmount();
  });

  it("a discarded result, or one the player chose not to write, changes nothing but the log", async () => {
    const w = mountSheet();
    for (const result of ["discarded", "kept"] as const) {
      await w.find("[data-test-rlog-open]").trigger("click");
      await choose(w, "[data-test-rlog-stat='3']", "EnergyRegen");
      await choose(w, "[data-test-rlog-value='3']", rollTiers("EnergyRegen")[0]);
      await choose(w, "[data-test-rlog-stat='4']", "HP_FLAT");
      await choose(w, "[data-test-rlog-value='4']", rollTiers("HP_FLAT")[0]);
      await w.find(`[data-test-rlog-save='${result}']`).trigger("click");
      await flush();
      if (result === "kept") await w.find("[data-test-rlog-skip]").trigger("click");
      (w.find("[data-test-rlog-sheet]").element as HTMLDialogElement).close();
      await flush();
    }
    expect(inventory.getEchoById("e1")).toMatchObject(echoRecord());
    expect(JSON.parse(localStorage.getItem(REROLL_LOG_KEY)!).entries).toHaveLength(2);
    expect(refreshes.n).toBe(0);
    w.unmount();
  });
});

describe("Your re-rolls", () => {
  const entry = (over: Partial<RerollLogEntry>): RerollLogEntry => ({
    id: "x",
    at: Date.UTC(2026, 10, 27),
    characterId: "Phrolova",
    slot: 1,
    echoId: "e1",
    echo: "Tambourinist",
    before: BEFORE,
    keptFields: [1, 2, 5],
    after: [BEFORE[0], BEFORE[1], { field: 3, key: "EnergyRegen", value: 6.8 }, { field: 4, key: "HP_FLAT", value: 320 }, BEFORE[4]],
    result: "discarded",
    cost: 2,
    advice: { pImprove: 0.25, expectedGain: 0.012, canRepeat: true },
    measured: -0.01,
    written: false,
    ...over,
  });
  const seedLog = (entries: RerollLogEntry[]) => localStorage.setItem(REROLL_LOG_KEY, JSON.stringify({ v: 1, entries }));
  const mountLog = async (entries: RerollLogEntry[], view = DEFAULT_VIEW) => {
    seedLog(entries);
    window.dispatchEvent(new StorageEvent("storage", { key: REROLL_LOG_KEY }));
    const w = mount(EchoLabRerollLog, { props: { advices: [advice], view } });
    await flush();
    return w;
  };

  it("says what logging gives when the log is empty", async () => {
    const w = await mountLog([]);
    expect(w.find("[data-test-rlog-empty]").text()).toContain("I re-rolled this");
    expect(w.find("[data-test-rlog-list]").exists()).toBe(false);
  });

  it("shows the totals and, with one line back, that the game lets it come back", async () => {
    const w = await mountLog([entry({ id: "a" }), entry({ id: "b", at: Date.UTC(2026, 10, 28), after: [BEFORE[0], BEFORE[1], { field: 3, key: "HP", value: 7.1 }, { field: 4, key: "HP_FLAT", value: 320 }, BEFORE[4]] })]);
    expect(w.find("[data-test-rlog-spent]").text()).toBe("4 over 2 tries");
    expect(w.find("[data-test-rlog-beat]").text()).toContain("0 of 2");
    expect(w.find("[data-test-rlog-beat]").text()).toContain("expect about 0.5");
    expect(w.find("[data-test-rlog-rule-seen]").text()).toContain("seen 1 time in your 2 tries");
    expect(w.find("[data-test-rlog-rule-none]").exists()).toBe(false);
    // newest first
    expect(w.findAll("[data-test-rlog-entry]").map((e) => e.attributes("data-test-rlog-entry"))).toEqual(["b", "a"]);
    await w.find("[data-test-rlog-entry-remove='b']").trigger("click");
    expect(w.findAll("[data-test-rlog-entry]")).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(REROLL_LOG_KEY)!).entries.map((e: RerollLogEntry) => e.id)).toEqual(["a"]);
  });

  it("with none back over enough tries, suggests the switch with its address, never flips it; and not when it is off", async () => {
    const many = Array.from({ length: 7 }, (_, i) => entry({ id: String(i) }));
    const w = await mountLog(many);
    expect(w.find("[data-test-rlog-rule-none]").text()).toMatch(/seeing none would happen by luck 3\.\d% of the time/);
    expect(w.find("[data-test-rlog-rule-suggest]").exists()).toBe(true);
    w.unmount();
    const off = await mountLog(many, { ...DEFAULT_VIEW, repeat: false });
    expect(off.find("[data-test-rlog-rule-suggest]").exists()).toBe(false);
    const few = await mountLog(many.slice(0, 2));
    expect(few.find("[data-test-rlog-rule-suggest]").exists()).toBe(false);
  });

  it("with a line seen back while the switch is off, says the ranking reads it the other way and links back", async () => {
    const back = entry({ id: "b", after: [BEFORE[0], BEFORE[1], { field: 3, key: "HP", value: 7.1 }, { field: 4, key: "HP_FLAT", value: 320 }, BEFORE[4]] });
    const off = await mountLog([back], { ...DEFAULT_VIEW, repeat: false });
    expect(off.find("[data-test-rlog-rule-seen]").exists()).toBe(true);
    expect(off.find("[data-test-rlog-rule-back]").text()).toContain("reading it the other way now");
    expect(off.find("[data-test-rlog-rule-none]").exists()).toBe(false);
    off.unmount();
    const on = await mountLog([back]);
    expect(on.find("[data-test-rlog-rule-back]").exists()).toBe(false);
  });

  it("says plainly when a discarded try was better, or a kept one worse, and what the expected total is over", async () => {
    const w = await mountLog([
      entry({ id: "gaveUp", measured: 0.021 }),
      entry({ id: "worse", result: "kept", written: true, measured: -0.004 }),
      entry({ id: "fine", measured: -0.01 }),
    ]);
    expect(w.find("[data-test-rlog-entry-note='gaveUp']").text()).toBe("These lines were better than the ones before: discarding them gave up +2.10%.");
    expect(w.find("[data-test-rlog-entry-note='worse']").text()).toBe("These lines are worse than the ones before (−0.40%): Undo puts the old lines back.");
    expect(w.find("[data-test-rlog-entry-note='fine']").exists()).toBe(false);
    expect(w.find("[data-test-rlog-gain]").text()).toContain("over the same 3 measured tries kept or discarded");
  });
});
