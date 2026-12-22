// Wuthering Tools+ Echo Lab: the Transducers tab when one echo's advice fails. The row names the echo and why, and the
// rest of the ranking stands, the resonator's other echo included. No engine: `useEchoLab` is stubbed here.
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import type { BestOwnerResult, LabCharacterSummary, LabSlotSummary } from "./bestOwner";
import EchoLabTransducers from "./EchoLabTransducers.vue";
import type { LockPlan, RerollAdviceResult } from "./rerollAdvice";
import { DEFAULT_VIEW } from "./transducerView";

const answers = vi.hoisted(() => new Map<string, unknown>());
const runs = vi.hoisted(() => ({ n: 0 }));
/** when the oldest answer shown was saved (ms), null when every one was read on this visit; Read again clears it */
const savedAt = vi.hoisted(() => ({ value: null as number | null }));
const rereads = vi.hoisted(() => ({ count: 0 }));
/** when set, only this echo ("id|slot") came from a saved copy */
const savedOnly = vi.hoisted(() => ({ only: null as string | null }));
/** what one ask does besides counting: a test fills the answers here, as the first ask of a visit restores every saved one */
const hooks = vi.hoisted(() => ({ onRun: null as null | (() => void) }));
vi.mock("./useEchoLab", () => ({
  useEchoLab: () => ({
    rerollOf: (id: string, slot: number) => answers.get(`${id}|${slot}`) ?? null,
    // batch 8 (saved-read): nothing here was read on an earlier visit
    rerollSavedAtOf: (id: string, slot: number) => (savedOnly.only && savedOnly.only !== `${id}|${slot}` ? null : savedAt.value),
    rereadRerolls: () => {
      // the real one drops every answer shown, so the tab's next run asks the worker for each again
      rereads.count += 1;
      savedAt.value = null;
      answers.clear();
    },
    runReroll: async () => {
      runs.n += 1;
      hooks.onRun?.();
    },
  }),
}));

const KEYS = ["CritRate", "CritDMG", "ATKPercent", "DEF", "HP"];
const slotOf = (slot: number, echo: string): LabSlotSummary =>
  ({ slot, echoId: `e${slot}`, echo, set: null, cost: 1, main: "CritRate", rank: 1, lines: KEYS.map((key) => ({ key, value: 8.1 })), fromInventory: false }) as LabSlotSummary;
const character = { id: "Phrolova", name: "Phrolova", rotationName: "Loop", rotationSource: "team", base: 1_000_000, complete: true, totalCost: 12, upgrades: 0, bestUpgrade: null, perPoint: {}, slots: [slotOf(0, "Hecate"), slotOf(1, "Tambourinist"), null, null, null] } as LabCharacterSummary;
const result = { fingerprint: "f", characters: [character], skipped: [], echoes: [], counts: {}, scorings: 0, ms: 0 } as unknown as BestOwnerResult;

const plan = (locks: number): LockPlan => ({
  locks,
  lockedFields: [0, 1, 2, 3].slice(0, locks),
  rerolledFields: [0, 1, 2, 3, 4].slice(locks),
  cost: locks <= 2 ? 1 : locks - 1,
  method: "counted",
  pImprove: 0.5,
  expectedGain: 0.01,
  expectedChange: 0,
  gainPerTransducer: 0.01 / (locks <= 2 ? 1 : locks - 1),
  transducersPerSuccess: 2,
  p10: -0.01,
  p50: 0,
  p90: 0.02,
  bestOf: Array.from({ length: 60 }, (_, i) => 0.01 * (1 + Math.log(i + 1))),
  top: { gain: 0.05, lines: [{ key: "CritDMG", value: 21 }], chance: 1e-4 },
});
const advice: RerollAdviceResult = {
  characterId: "Phrolova",
  name: "Phrolova",
  slot: 1,
  echoId: "e1",
  echo: "Tambourinist",
  base: 1_000_000,
  lines: KEYS.map((key, field) => ({ key, value: 8.1, field, worth: 0.01, freshWorth: 0.001, delta: 0, rank: field + 1, advice: "lock" })),
  plans: [4, 3, 2, 1, 0].map(plan),
  recommended: plan(2),
  allPlans: [plan(2)],
  lockCostNote: "",
  assumptions: [],
  scorings: 0,
  erNeed: null,
  erHave: null,
} as unknown as RerollAdviceResult;

vi.mock("vue-router", () => ({ useRouter: () => ({ replace: () => undefined }), useRoute: () => ({ query: {} }) }));
// the tab reads again when the Energy Regen needs change (batch 8): no energy check in a mount test
vi.mock("../energy/useEnergyNeeds", () => ({ useEnergyNeeds: () => ({ needsEpoch: { value: "" } }) }));

describe("Transducers tab: an echo whose advice fails", () => {
  it("names the echo without the worker's words, and ranks the resonator's other echo", async () => {
    answers.clear();
    answers.set("Phrolova|0", { error: "the worker stopped" });
    answers.set("Phrolova|1", advice);
    const view = mount(EchoLabTransducers, { props: { result, view: { ...DEFAULT_VIEW, who: "everyone" } }, global: { stubs: { EchoLabPopover: true } } });
    await nextTick();
    await nextTick();
    const failed = view.find("[data-test-tdx-failed]");
    expect(failed.exists()).toBe(true);
    expect(failed.text()).toContain("Hecate could not be read. The rest of the ranking stands");
    expect(view.findAll("[data-test-tdx-row]").map((r) => r.attributes("data-test-tdx-row"))).toEqual(["Phrolova|1"]);
    expect(view.find("[data-test-tdx-best]").attributes("data-key")).toBe("Phrolova|1");
    view.unmount();
  });

  it("asks again for an echo that failed when the tab is opened again", async () => {
    answers.clear();
    answers.set("Phrolova|0", { error: "the worker stopped" });
    answers.set("Phrolova|1", advice);
    runs.n = 0;
    const view = mount(EchoLabTransducers, { props: { result, view: { ...DEFAULT_VIEW, who: "everyone" } }, global: { stubs: { EchoLabPopover: true } } });
    await nextTick();
    await nextTick();
    expect(runs.n, "the failed echo is asked again").toBeGreaterThanOrEqual(1);
    view.unmount();
  });
});

describe("Transducers tab: answers kept from an earlier visit", () => {
  const open = async () => {
    answers.clear();
    answers.set("Phrolova|0", advice);
    answers.set("Phrolova|1", advice);
    const view = mount(EchoLabTransducers, { props: { result, view: { ...DEFAULT_VIEW, who: "everyone" } }, global: { stubs: { EchoLabPopover: true } } });
    await nextTick();
    await nextTick();
    return view;
  };

  it("says the ranking was read earlier, not that it just read for two seconds, and Read again reads it fresh", async () => {
    savedAt.value = Date.now() - 2 * 3_600_000;
    rereads.count = 0;
    const view = await open();
    const line = view.find("[data-test-tdx-progress]");
    expect(line.find("[data-test-tdx-saved]").text()).toMatch(/read earlier \(.*2 h/);
    // the seconds of this visit's run would time the restore: not shown beside "read earlier"
    expect(line.text()).not.toMatch(/\d s$/);
    runs.n = 0;
    await view.find("[data-test-tdx-reread]").trigger("click");
    expect(rereads.count).toBe(1);
    expect(runs.n, "the tab reads again after dropping what it showed").toBeGreaterThanOrEqual(1);
    view.unmount();
  });

  it("counts the answers that came from an earlier visit when not all did, and calls none 'earlier' that was read on this one", async () => {
    // one of the two echoes was read on an earlier visit, the other just now
    savedAt.value = Date.now() - 2 * 3_600_000;
    savedOnly.only = "Phrolova|0";
    let view = await open();
    expect(view.find("[data-test-tdx-saved]").text()).toMatch(/1 of them read earlier \(.*2 h/);
    view.unmount();
    // both handed back from saved copies written on this very visit (a moment ago): not "earlier"
    savedOnly.only = null;
    savedAt.value = Date.now() + 1000;
    view = await open();
    expect(view.find("[data-test-tdx-saved]").exists()).toBe(false);
    expect(view.find("[data-test-tdx-reread]").exists()).toBe(false);
    view.unmount();
    savedAt.value = null;
  });

  it("asks once when the first ask brings back every saved answer, not once an echo", async () => {
    savedAt.value = null;
    answers.clear();
    runs.n = 0;
    hooks.onRun = () => {
      answers.set("Phrolova|0", advice);
      answers.set("Phrolova|1", advice);
    };
    const view = mount(EchoLabTransducers, { props: { result, view: { ...DEFAULT_VIEW, who: "everyone" } }, global: { stubs: { EchoLabPopover: true } } });
    for (let i = 0; i < 6; i++) await nextTick();
    hooks.onRun = null;
    expect(runs.n).toBe(1);
    view.unmount();
  });

  it("shows no such line for a ranking read on this visit", async () => {
    savedAt.value = null;
    const view = await open();
    expect(view.find("[data-test-tdx-saved]").exists()).toBe(false);
    expect(view.find("[data-test-tdx-reread]").exists()).toBe(false);
    view.unmount();
  });
});

describe("Transducers tab: what a row says beside its plan", () => {
  // a low Crit DMG roll beside a high ATK % roll, and an Energy Regen line on a resonator the app knows no need for
  const lines = [
    { field: 0, key: "CritRate", value: 7.5, worth: 0.0669 },
    { field: 1, key: "CritDMG", value: 12.6, worth: 0.021 },
    { field: 2, key: "ATK", value: 9.4, worth: 0.0263 },
    { field: 3, key: "EnergyRegen", value: 8.4, worth: 0, erFloor: true },
    { field: 4, key: "DEF_FLAT", value: 50, worth: 0 },
  ].map((l, i) => ({ ...l, freshWorth: 0.001, delta: 0, rank: i + 1, advice: "lock" }));
  const keeps = { ...plan(3), lockedFields: [0, 2, 3], rerolledFields: [1, 4] };
  const lowCd = { ...advice, slot: 0, echoId: "e0", echo: "Hecate", lines, plans: [keeps], recommended: keeps, allPlans: [keeps] } as unknown as RerollAdviceResult;

  it("says what a plan that re-rolls a crit line weighed, and why an Energy Regen line with no known need is kept", async () => {
    answers.clear();
    answers.set("Phrolova|0", lowCd);
    answers.set("Phrolova|1", advice);
    const view = mount(EchoLabTransducers, { props: { result, view: { ...DEFAULT_VIEW, who: "everyone" } }, global: { stubs: { EchoLabPopover: true } } });
    await nextTick();
    await nextTick();
    const row = view.find('[data-test-tdx-row="Phrolova|0"]');
    expect(row.exists()).toBe(true);
    const crit = row.find("[data-test-tdx-row-crit]").text();
    // the crit line that goes, where it sits among its rolls, and the lines kept instead, each with what it is worth
    expect(crit).toContain("Re-rolls CD 12.6% (+2.10%, the lowest of its 8 rolls)");
    expect(crit).toContain("keeps CR 7.5% (+6.69%) and ATK% 9.4% (+2.63%) and ER 8.4% (±0.00%)");
    // the Energy Regen line is worth nothing to the damage engine, so no "worth most" claim is made
    expect(crit).toContain("of every way to keep this many lines, this one is expected to gain most");
    expect(crit).toContain("can come back as Crit DMG");
    const kept = row.find("[data-test-tdx-row-er-kept]").text();
    expect(kept).toMatch(/^Keeps ER 8\.4%: the app knows no Energy Regen need for Phrolova \(in no saved team and no team you play\)/);
    expect(row.find("[data-test-tdx-row-er]").exists()).toBe(false);
    // the other echo re-rolls no crit line and holds no Energy Regen: neither note
    const other = view.find('[data-test-tdx-row="Phrolova|1"]');
    expect(other.find("[data-test-tdx-row-crit]").exists()).toBe(false);
    expect(other.find("[data-test-tdx-row-er-kept]").exists()).toBe(false);
    view.unmount();
  });

  it("does not promise the stat back when a re-rolled line cannot come back as the stat it was", async () => {
    answers.clear();
    answers.set("Phrolova|0", lowCd);
    answers.set("Phrolova|1", advice);
    const view = mount(EchoLabTransducers, { props: { result, view: { ...DEFAULT_VIEW, who: "everyone", repeat: false } }, global: { stubs: { EchoLabPopover: true } } });
    await nextTick();
    await nextTick();
    const crit = view.find('[data-test-tdx-row="Phrolova|0"] [data-test-tdx-row-crit]').text();
    expect(crit).toContain("Re-rolls CD 12.6%");
    expect(crit).not.toContain("can come back");
    view.unmount();
  });
});

