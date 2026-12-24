// Wuthering Tools+ Echo Lab: the spare echoes section of the Transducers tab, with a stubbed Echo Lab client. Nothing
// runs until asked; the first press reads the candidates one job at a time; rows that do not pay are counted, not shown;
// the tab's filters apply; leaving the tab cancels the run. No engine.
import { flushPromises, mount, RouterLinkStub } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WORTH_EQUIPPING, type BestOwnerResult, type EchoVerdict } from "./bestOwner";
import EchoLabTransducersSpare from "./EchoLabTransducersSpare.vue";
import type { LockPlan, RerollAdviceResult } from "./rerollAdvice";
import { resetSpareRun } from "./spareRun";
import type { SpareRerollResult } from "./spareTransducers";
import { DEFAULT_VIEW } from "./transducerView";

const h = vi.hoisted(() => ({
  jobs: [] as Array<{ job: any; signal?: AbortSignal }>,
  gate: null as null | Promise<void>,
  answer: (job: any): any => job,
}));
vi.mock("./echoLabClient", () => ({
  getEchoLabClient: () => ({
    run: async (job: any, _account: unknown, options: { signal?: AbortSignal } = {}) => {
      h.jobs.push({ job, signal: options.signal });
      if (h.gate) await h.gate;
      if (options.signal?.aborted) {
        const err = new Error("cancelled");
        err.name = "EchoLabCancelled";
        throw err;
      }
      return h.answer(job);
    },
  }),
  labAccountOf: (s: unknown) => s,
}));
vi.mock("./useEchoLab", () => ({ useEchoLab: () => ({ snapshot: () => ({ account: { characters: {}, echoes: [] }, fingerprint: "f" }) }) }));
vi.mock("../energy/useEnergyNeeds", () => ({ useEnergyNeeds: () => ({ needsEpoch: { value: "" } }) }));
vi.mock("../energy/energySubstats", () => ({ erNeedsOf: async () => ({}) }));

const plan = (gain: number): LockPlan => ({
  locks: 2,
  lockedFields: [1, 2],
  rerolledFields: [3, 4, 5],
  cost: 1,
  method: "counted",
  pImprove: 0.12,
  expectedGain: gain,
  expectedChange: -0.04,
  gainPerTransducer: gain,
  transducersPerSuccess: 8,
  p10: -0.06,
  p50: -0.03,
  p90: 0.002,
  bestOf: [gain],
  top: { gain: 0.03, lines: [], chance: 0.001 },
});
const KEYS = ["CritRate", "CritDMG", "HP", "DEF", "DEF_FLAT"];
const spareOf = (echoId: string, characterId: string, slot: number, gain: number): SpareRerollResult => ({
  echoId,
  target: { characterId, slot },
  replacedEchoId: "worn",
  replacedEcho: "Hecate",
  asIs: -0.03,
  erLoss: null,
  advice: {
    characterId,
    name: characterId,
    slot,
    echoId,
    echo: "Sacerdos",
    base: 1_000_000,
    lines: KEYS.map((key, i) => ({ key, value: 8.1, field: i + 1, worth: 0, freshWorth: 0, delta: 0, rank: i + 1, advice: "lock" })),
    plans: [plan(gain)],
    recommended: gain >= 0.0005 ? plan(gain) : null,
    allPlans: [plan(gain)],
    lockCostNote: "",
    assumptions: [],
    scorings: 0,
    erNeed: null,
    erHave: null,
  } as RerollAdviceResult,
});
const verdict = (echoId: string, characterId: string, gain: number, patch: Partial<EchoVerdict> = {}): EchoVerdict =>
  ({
    echoId,
    echo: "Sacerdos",
    cost: 1,
    rank: 5,
    lines: 5,
    subs: [],
    wornBy: [],
    best: { characterId, name: characterId, slot: 1, replacedEchoId: "worn", replacedEcho: "Hecate", gain },
    upgradeFor: gain > WORTH_EQUIPPING ? [characterId] : [],
    ...patch,
  }) as unknown as EchoVerdict;

/** gains of each spare's best plan, by echo id */
const GAINS: Record<string, number> = { s1: 0.004, s2: 0.0001, s3: 0.002 };
const OWNER: Record<string, string> = { s1: "Phrolova", s2: "Phrolova", s3: "Zani" };
const result = {
  fingerprint: "f",
  characters: [],
  skipped: [],
  echoes: [
    verdict("s1", "Phrolova", -0.01),
    verdict("s2", "Phrolova", -0.02),
    verdict("s3", "Zani", -0.03),
    verdict("w", "Zani", -0.01, { wornBy: [{ characterId: "Zani", slot: 0, stale: false }] }),
    verdict("held", "Zani", -0.01, { wornBy: [{ characterId: "Zani", slot: 0, stale: false, build: { id: "b", name: "Plan" } }] }),
  ],
  counts: {},
  scorings: 0,
  ms: 0,
} as unknown as BestOwnerResult;

const mountIt = (view = { ...DEFAULT_VIEW, who: "everyone" as const }, advices: RerollAdviceResult[] = []) =>
  mount(EchoLabTransducersSpare, { props: { result, view, advices } });

beforeEach(() => {
  resetSpareRun();
  h.jobs = [];
  h.gate = null;
  h.answer = (job: any) => spareOf(job.echoId, job.target.characterId, job.target.slot, GAINS[job.echoId]);
});

describe("Transducers tab: spare echoes", () => {
  it("reads every candidate on one press, not the first 30: the best spare is only known once all are read", async () => {
    const many = {
      ...result,
      echoes: Array.from({ length: 35 }, (_, i) => verdict(`m${String(i).padStart(2, "0")}`, "Zani", -0.001 * (i + 1))),
    } as unknown as BestOwnerResult;
    // the farthest from an upgrade is the best use of a Transducer
    h.answer = (job: any) => spareOf(job.echoId, "Zani", 1, job.echoId === "m34" ? 0.009 : 0.001);
    const view = mount(EchoLabTransducersSpare, { props: { result: many, view: { ...DEFAULT_VIEW, who: "everyone" }, advices: [] } });
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    expect(h.jobs).toHaveLength(35);
    expect(view.find("[data-test-tdx-spare-progress]").text()).toContain("Read 35 of 35 spare echoes");
    expect(view.find("[data-test-tdx-spare-more]").exists()).toBe(false);
    expect(view.findAll("[data-test-tdx-spare-row]")[0].attributes("data-test-tdx-spare-row")).toBe("m34");
    expect(view.find("[data-test-tdx-spare-compare]").text()).toMatch(/^The best spare adds 9,000 damage/);
    view.unmount();
  });

  it("Stop cancels the read, says how far it got and that the best so far is not the answer, and reads the rest on a press", async () => {
    let open!: () => void;
    h.gate = new Promise<void>((resolve) => (open = resolve));
    const equipped = spareOf("e", "Zani", 2, 0.001).advice;
    const view = mountIt({ ...DEFAULT_VIEW, who: "everyone" }, [equipped]);
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    expect(view.find("[data-test-tdx-spare-progress]").text()).toContain("Read 0 of 3 spare echoes");
    // the first answer comes in, the second job waits
    h.gate = new Promise<void>(() => {});
    open();
    await flushPromises();
    expect(view.find("[data-test-tdx-spare-more]").exists()).toBe(false);
    await view.find("[data-test-tdx-spare-stop]").trigger("click");
    await flushPromises();
    expect(view.find("[data-test-tdx-spare-stop]").exists()).toBe(false);
    expect(h.jobs[h.jobs.length - 1].signal?.aborted).toBe(true);
    const read = Number(view.find("[data-test-tdx-spare-progress]").text().match(/Read (\d+) of 3/)?.[1]);
    expect(read).toBeGreaterThan(0);
    expect(read).toBeLessThan(3);
    expect(view.find("[data-test-tdx-spare-compare]").text()).toMatch(new RegExp(`^So far \\(${read} of 3 spare echoes read\\), the best spare`));
    expect(view.find("[data-test-tdx-spare-more]").text()).toBe(`Read the other ${3 - read}`);
    h.gate = null;
    await view.find("[data-test-tdx-spare-more]").trigger("click");
    await flushPromises();
    expect(view.find("[data-test-tdx-spare-progress]").text()).toContain("Read 3 of 3 spare echoes");
    expect(view.find("[data-test-tdx-spare-compare]").text()).toMatch(/^The best spare/);
    expect(view.find("[data-test-tdx-spare-compare]").text()).not.toContain("so far");
    view.unmount();
  });

  it("runs nothing until asked, then reads every candidate one job at a time and shows the rows that pay", async () => {
    const view = mountIt();
    await flushPromises();
    expect(h.jobs).toHaveLength(0);
    const button = view.find("[data-test-tdx-spare-read]");
    expect(button.text()).toBe("Read my 3 spare echoes");
    expect(view.find("[data-test-tdx-spare-why]").text()).toBe("Not read: 1 worn by a resonator, 1 held by a saved build.");
    await button.trigger("click");
    await flushPromises();
    expect(h.jobs.map((j) => j.job.kind)).toEqual(["spareReroll", "spareReroll", "spareReroll"]);
    expect(h.jobs.map((j) => j.job.echoId)).toEqual(["s1", "s2", "s3"]);
    // no need known for the target: its Energy Regen lines are kept
    expect(h.jobs[0].job.options).toEqual({ keepUnknownEr: true });
    expect(view.find("[data-test-tdx-spare-progress]").text()).toContain("Read 3 of 3 spare echoes");
    expect(view.findAll("[data-test-tdx-spare-row]").map((r) => r.attributes("data-test-tdx-spare-row"))).toEqual(["s1", "s3"]);
    expect(view.find("[data-test-tdx-spare-off]").text()).toBe("1 spare read does not pay under these filters: left out.");
    const first = view.find("[data-test-tdx-spare-row='s1']");
    expect(first.find("[data-test-tdx-spare-for]").text()).toBe("for Phrolova, in place of Hecate (Slot 2)");
    expect(first.find("[data-test-tdx-spare-damage]").text()).toBe("4,000 a rotation");
    expect(first.find("[data-test-tdx-spare-chance]").text()).toBe("12%");
    expect(view.find("[data-test-tdx-spare-more]").exists()).toBe(false);
    view.unmount();
  });

  it("lists a spare that already beats the echo worn as it is under 'Equip as it is', not as a Transducer row", async () => {
    h.answer = (job: any) => ({ ...spareOf(job.echoId, job.target.characterId, job.target.slot, GAINS[job.echoId]), ...(job.echoId === "s1" ? { asIs: 0.031 } : {}) });
    const view = mountIt();
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    const equip = view.find("[data-test-tdx-spare-equip]");
    expect(equip.text()).toContain("Equip this one as it is: no Transducer needed");
    expect(equip.find('[data-test-tdx-spare-equip-row="s1"]').text()).toMatch(/for Phrolova, in place of .*\+3\.10%.*about 31,000 damage a rotation/s);
    // it is no row, and the best spare the section reports is the next one
    expect(view.findAll("[data-test-tdx-spare-row]").map((r) => r.attributes("data-test-tdx-spare-row"))).not.toContain("s1");
    expect(view.emitted("best")?.at(-1)?.[0]).toMatchObject({ key: "spare|s3" });
    view.unmount();
  });

  it("tells the tab its best paying spare, and whether every spare was read, so the best use above can point here", async () => {
    const view = mountIt();
    await flushPromises();
    // nothing read yet: nothing to point at
    expect(view.emitted("best")?.at(-1)).toEqual([null]);
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    expect(view.emitted("best")?.at(-1)).toEqual([{ key: "spare|s1", echo: expect.anything(), characterId: "Phrolova", damagePerTransducer: 4000, complete: true }]);
    view.unmount();
  });

  it("applies the tab's resonator filter, and sets the best spare beside the best equipped echo", async () => {
    const equipped = spareOf("e", "Zani", 2, 0.001).advice;
    const view = mountIt({ ...DEFAULT_VIEW, who: "everyone", character: "Zani" }, [equipped]);
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    expect(view.findAll("[data-test-tdx-spare-row]").map((r) => r.attributes("data-test-tdx-spare-row"))).toEqual(["s3"]);
    expect(view.find("[data-test-tdx-spare-compare]").text()).toBe(
      "The best spare adds 2,000 damage a rotation per Transducer (for Zani), the best equipped echo 1,000 (for Zani): the spare is the better place for a Transducer.",
    );
    view.unmount();
  });

  it("cancels the run when the tab is left, and reads on from there when it opens again", async () => {
    let open!: () => void;
    h.gate = new Promise<void>((resolve) => (open = resolve));
    const view = mountIt();
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    expect(h.jobs).toHaveLength(1);
    view.unmount();
    expect(h.jobs[0].signal?.aborted).toBe(true);
    open();
    h.gate = null;
    await flushPromises();
    expect(h.jobs).toHaveLength(1);
    // back on the tab: what was asked for is read without a second press
    const again = mountIt();
    await flushPromises();
    expect(again.find("[data-test-tdx-spare-read]").exists()).toBe(false);
    expect(h.jobs.map((j) => j.job.echoId)).toEqual(["s1", "s1", "s2", "s3"]);
    expect(again.findAll("[data-test-tdx-spare-row]")).toHaveLength(2);
    again.unmount();
  });

  it("reads the same spares again, without a press, when the tab's switch changes the job", async () => {
    const view = mountIt();
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    await view.setProps({ view: { ...DEFAULT_VIEW, who: "everyone", keepEr: false } });
    await flushPromises();
    expect(view.find("[data-test-tdx-spare-read]").exists()).toBe(false);
    expect(h.jobs).toHaveLength(6);
    expect(h.jobs[3].job.options).toEqual({});
    view.unmount();
  });

  it("says that a spare could not be read, and asks again on Read again", async () => {
    h.answer = (job: any) => {
      if (job.echoId === "s2") throw new Error("the worker stopped");
      return spareOf(job.echoId, OWNER[job.echoId], 1, GAINS[job.echoId]);
    };
    const view = mountIt();
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    expect(view.find("[data-test-tdx-spare-failed]").text()).toContain("1 could not be read. Reading again");
    h.answer = (job: any) => spareOf(job.echoId, OWNER[job.echoId], 1, GAINS[job.echoId]);
    await view.find("[data-test-tdx-spare-retry]").trigger("click");
    await flushPromises();
    expect(h.jobs.map((j) => j.job.echoId)).toEqual(["s1", "s2", "s3", "s2"]);
    expect(view.find("[data-test-tdx-spare-failed]").exists()).toBe(false);
    view.unmount();
  });

  it("links the spares that are already better as they are to the Verdicts tab, where they are marked as swaps", async () => {
    const withUpgrade = { ...result, echoes: [...result.echoes, verdict("up", "Zani", 0.012)] } as unknown as BestOwnerResult;
    const view = mount(EchoLabTransducersSpare, {
      props: { result: withUpgrade, view: { ...DEFAULT_VIEW, who: "everyone" }, advices: [] },
      global: { stubs: { RouterLink: RouterLinkStub } },
    });
    await flushPromises();
    expect(view.find("[data-test-tdx-spare-why]").text()).toContain("1 already better than what their best resonator wears (equip it instead)");
    const link = view.findComponent(RouterLinkStub);
    expect(link.props("to")).toEqual({ path: "/echo-lab", query: { tab: "verdicts" } });
    expect(link.text()).toBe("The 1 to equip as they are, in the verdicts ›");
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    expect(view.findComponent(RouterLinkStub).exists()).toBe(true);
    // and a row's "as it is" line says what is true
    expect(view.find("[data-test-tdx-spare-row='s1'] [data-test-tdx-spare-asis]").text()).toBe("As it is, this spare would lower Phrolova's rotation damage by 3.00%: that is why nobody wears it.");
    view.unmount();
  });

  it("counts, in one line that names the switch, the spares every plan of which would cost their resonator Energy Regen the app knows no need for", async () => {
    h.answer = (job: any) => ({ ...spareOf(job.echoId, OWNER[job.echoId], 1, GAINS[job.echoId]), erLoss: job.echoId === "s1" ? 10.8 : 0 });
    const view = mountIt();
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    // s1 would have been the first row: it is no row now
    expect(view.findAll("[data-test-tdx-spare-row]").map((r) => r.attributes("data-test-tdx-spare-row"))).toEqual(["s3"]);
    expect(view.find("[data-test-tdx-spare-er-loss]").text()).toBe(
      '1 spare would cost its resonator Energy Regen the app knows no need for, whatever is locked (Phrolova 10.8 points): mark the team you play that resonator in ("Which team do you play them in?" above) and the app will know, or turn off "Lock Energy Regen where the app knows no need" to see it.',
    );
    view.unmount();
  });

  it("says no spare pays without 'so far' once every spare is read (a resonator picked who has none that pays)", async () => {
    const view = mountIt({ ...DEFAULT_VIEW, who: "everyone", character: "Nobody" });
    await view.find("[data-test-tdx-spare-read]").trigger("click");
    await flushPromises();
    expect(view.find("[data-test-tdx-spare-no-rows]").text()).toBe(
      "No spare is expected to gain even 0.05% of its resonator's rotation damage from a Transducer under these filters.",
    );
    view.unmount();
  });
});
