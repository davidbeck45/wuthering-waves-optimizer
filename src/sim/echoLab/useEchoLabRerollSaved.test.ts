// Wuthering Tools+ Echo Lab — the re-roll advice kept across visits (batch 8, rerollSaved.ts): useEchoLab `runReroll`
// saves each echo's advice in the saved results and hands it back without a worker job when the same question is asked
// again. Each `visit()` is a fresh page load (module state starts empty) on one shared memory store, which is what a
// reload, a second tab or tomorrow's visit sees.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryResultStore } from "../persist/resultStore";

type Job = { kind: string; characterId: string; slot: number; options: Record<string, unknown> };

const h = vi.hoisted(() => ({
  store: null as unknown as ReturnType<typeof import("../persist/resultStore").memoryResultStore>,
  build: "build-a",
  cap: 20 * 1024 * 1024,
  floors: new Map<string, { need: number }>(),
  /** the characters the energy check answers "no need" for */
  noNeed: [] as string[],
  characters: {} as Record<string, any>,
  echoes: [] as any[],
  run: vi.fn(),
  /** the options of each job, in order */
  jobs: [] as Job[],
  fresh: [] as boolean[],
}));

vi.mock("../../stores/character", () => ({ useCharacterStore: () => ({ characters: h.characters }) }));
vi.mock("../../stores/inventory", () => ({
  useInventoryStore: () => ({
    get echoes() {
      return h.echoes;
    },
    equipped: {},
  }),
}));
vi.mock("../../stores/teamRotations", () => ({ useTeamRotationsStore: () => ({ teams: [] }) }));
vi.mock("./echoLabClient", () => ({ getEchoLabClient: () => ({ run: h.run }), labAccountOf: (source: unknown) => JSON.parse(JSON.stringify(source)) }));
vi.mock("../energy/useEnergyNeeds", () => ({
  useEnergyNeeds: () => ({ ready: async () => undefined, floors: { value: h.floors }, noNeed: { value: h.noNeed }, busy: { value: false }, savedTeams: { value: [] }, needsEpoch: { value: "" } }),
}));
vi.mock("../persist/savedResults", async (importOriginal) => {
  const real = await importOriginal<typeof import("../persist/savedResults")>();
  // vitest keeps a mocked module across resetModules: each page load (useEchoLab's import) makes its own, on this
  // visit's build and cap
  const resultsNow = () => real.createSavedResults({ store: () => h.store, build: h.build, capBytes: h.cap, tabStorage: null });
  return {
    ...real,
    get savedResults() {
      return resultsNow();
    },
    savedSlot: (cache: string, schema: number, isValid: Parameters<typeof real.savedSlot>[2]) => real.savedSlot(cache, schema, isValid, resultsNow()),
    tabCopyStamp: () => `${h.build}|${localStorage.getItem(real.RESULTS_CLEARED_KEY) ?? ""}`,
  };
});

/** an advice the readers accept, carrying the options its job was sent with */
function adviceFor(job: Job) {
  const plan = (locks: number) => ({
    locks,
    lockedFields: [1, 2, 3, 4, 5].slice(0, locks),
    rerolledFields: [1, 2, 3, 4, 5].slice(locks),
    cost: locks >= 3 ? locks - 1 : 1,
    method: "counted",
    pImprove: 0.1,
    expectedGain: 0.01 * (5 - locks),
    expectedChange: 0,
    gainPerTransducer: 0.01,
    transducersPerSuccess: 10,
    p10: 0,
    p50: 0,
    p90: 0,
    bestOf: Array.from({ length: 60 }, (_, i) => i / 1000),
    top: { gain: 0.1, lines: [], chance: 0.01 },
  });
  const plans = [4, 3, 2, 1, 0].map(plan);
  const lines = ["CritRate", "CritDMG", "ATK", "DEF", "HP"].map((key, i) => ({ field: i + 1, key, value: 1, worth: 0, freshWorth: 0, delta: 0, rank: i + 1, advice: "lock" }));
  const allPlans = Array.from({ length: 31 }, (_, mask) => ({ ...plan(0), lockedFields: [1, 2, 3, 4, 5].filter((_, i) => (mask + 1) & (1 << i)) }));
  return { characterId: job.characterId, name: job.characterId, slot: job.slot, echoId: null, echo: null, base: 100, lines, plans, recommended: plans[0], allPlans, lockCostNote: "", assumptions: [JSON.stringify(job.options)], scorings: 90, erNeed: (job.options.erNeed as number) ?? null, erHave: null };
}

const echo = (echoId: string, value = 1) => ({ echoId, echo: "X", echoSubStatsType1: "CritRate", echoSubStatsValue1: value });
const wearing = (...ids: string[]) => ({ weapon: "w", echoes: Object.fromEntries(ids.map((id, i) => [String(i), { echoId: id }])) });

async function visit() {
  vi.resetModules();
  const mod = await import("./useEchoLab");
  const saved = await import("../persist/savedResults");
  return { lab: mod.useEchoLab(), savedResults: saved.savedResults };
}
const signal = () => new AbortController().signal;
/** a save waits a tick before it builds its JSON, then reads the store's index */
const settled = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve));
};
const rerollRecords = () => [...h.store.records.values()].filter((r) => r.meta?.cache === "echoLabReroll");
const jobsFor = (id: string) => h.jobs.filter((j) => j.characterId === id);

beforeEach(async () => {
  // the last test's saves land first (they write to whichever store is current)
  await settled();
  localStorage.clear();
  sessionStorage.clear();
  h.store = memoryResultStore();
  h.build = "build-a";
  h.cap = 20 * 1024 * 1024;
  h.floors.clear();
  h.noNeed = [];
  h.characters = { Aalto: wearing("a0", "a1", "a2", "a3", "a4"), Baizhi: wearing("b0", "b1", "b2", "b3", "b4") };
  h.echoes = ["a0", "a1", "a2", "a3", "a4", "b0", "b1", "b2", "b3", "b4", "spare"].map((id) => echo(id));
  h.jobs = [];
  h.fresh = [];
  h.run.mockReset();
  h.run.mockImplementation(async (job: Job, _account: unknown, options: { fresh?: boolean } = {}) => {
    h.jobs.push(job);
    h.fresh.push(Boolean(options.fresh));
    return adviceFor(job);
  });
});

describe("Re-roll advice kept across visits", { timeout: 60_000 }, () => {
  it("is saved, and the next visit shows it without a worker job, saying when it was read", async () => {
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(1);
    expect(first.lab.rerollSavedAtOf("Aalto", 0)).toBeNull(); // read on this visit
    await settled();
    expect(rerollRecords()).toHaveLength(1);

    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(1);
    const shown = second.lab.rerollOf("Aalto", 0) as ReturnType<typeof adviceFor>;
    expect(shown.plans).toHaveLength(5);
    expect(shown.recommended?.locks).toBe(4);
    // every way to lock comes back (the re-roll log's sheet reads the plan for exactly the lines kept)
    expect(shown.allPlans).toHaveLength(31);
    expect(second.lab.rerollSavedAtOf("Aalto", 0)).toEqual(expect.any(Number));
    expect(second.lab.rerollsSavedAt([{ characterId: "Aalto", slot: 0 }])).toEqual(expect.any(Number));
  });

  it("asks with the energy check's answer: a need, no need, or unknown; and a saved answer is not handed back when it changes", async () => {
    h.floors.set("Aalto", { need: 120 });
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    await first.lab.runReroll("Baizhi", 0, signal());
    expect(jobsFor("Aalto")[0].options).toEqual({ erNeed: 120 });
    // in no measured team: the lines are kept
    expect(jobsFor("Baizhi")[0].options).toEqual({ keepUnknownEr: true });
    await settled();

    // a team Baizhi is marked as played in is measured and asks no Energy Regen of them
    h.noNeed = ["Baizhi"];
    const second = await visit();
    await second.lab.runReroll("Baizhi", 0, signal());
    expect(jobsFor("Baizhi")).toHaveLength(2);
    expect(jobsFor("Baizhi")[1].options).toEqual({ erFree: true });
    // the Transducers tab's switch has nothing to lift for them
    await second.lab.runReroll("Baizhi", 0, signal(), { rerollUnknownEr: true });
    expect(jobsFor("Baizhi")[2].options).toEqual({ erFree: true });
    await settled();

    // and that answer is kept under its own options
    const third = await visit();
    await third.lab.runReroll("Baizhi", 0, signal());
    expect(jobsFor("Baizhi")).toHaveLength(3);
  });

  it("fills every saved echo at the first ask, in one go", async () => {
    const first = await visit();
    for (const [id, slot] of [["Aalto", 0], ["Aalto", 1], ["Baizhi", 3]] as const) await first.lab.runReroll(id, slot, signal());
    await settled();
    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal());
    expect(second.lab.rerollOf("Aalto", 1)).not.toBeNull();
    expect(second.lab.rerollOf("Baizhi", 3)).not.toBeNull();
    expect(second.lab.rerollOf("Baizhi", 0)).toBeNull(); // never read: nothing to show
    for (const [id, slot] of [["Aalto", 1], ["Baizhi", 3]] as const) await second.lab.runReroll(id, slot, signal());
    expect(h.jobs).toHaveLength(3);
  });

  it("reads again on another app build", async () => {
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    await settled();
    h.build = "build-b";
    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(2);
    expect(second.lab.rerollSavedAtOf("Aalto", 0)).toBeNull();
  });

  it("after an edit, reads again only the resonator it touched", async () => {
    const first = await visit();
    for (const id of ["Aalto", "Baizhi"]) await first.lab.runReroll(id, 0, signal());
    await settled();
    // one of Baizhi's echoes, and a spare: the whole-account fingerprint moves, Aalto's advice does not
    h.echoes = h.echoes.map((e) => (e.echoId === "b2" ? echo("b2", 2) : e.echoId === "spare" ? echo("spare", 3) : e));
    const second = await visit();
    for (const id of ["Aalto", "Baizhi"]) await second.lab.runReroll(id, 0, signal());
    expect(jobsFor("Aalto")).toHaveLength(1);
    expect(jobsFor("Baizhi")).toHaveLength(2);
    // and within one page load (once the saves have landed, as they do long before a player's next edit): Aalto's own echo now
    await settled();
    h.echoes = h.echoes.map((e) => (e.echoId === "a0" ? echo("a0", 4) : e));
    for (const id of ["Aalto", "Baizhi"]) await second.lab.runReroll(id, 0, signal());
    expect(jobsFor("Aalto")).toHaveLength(2);
    expect(jobsFor("Baizhi")).toHaveLength(2);
  });

  it("reads again when the ER need the job is sent with differs", async () => {
    h.floors.set("Aalto", { need: 120 });
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    await settled();
    h.floors.set("Aalto", { need: 135 });
    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal());
    expect(jobsFor("Aalto").map((j) => j.options)).toEqual([{ erNeed: 120 }, { erNeed: 135 }]);
    // no need known any more: the job keeps unknown Energy Regen, another question again
    h.floors.clear();
    const third = await visit();
    await third.lab.runReroll("Aalto", 0, signal());
    expect(jobsFor("Aalto").map((j) => j.options)).toEqual([{ erNeed: 120 }, { erNeed: 135 }, { keepUnknownEr: true }]);
    // back to 120: the first copy stands
    h.floors.set("Aalto", { need: 120 });
    const fourth = await visit();
    await fourth.lab.runReroll("Aalto", 0, signal());
    expect(jobsFor("Aalto")).toHaveLength(3);
    expect((fourth.lab.rerollOf("Aalto", 0) as ReturnType<typeof adviceFor>).erNeed).toBe(120);
  });

  it("reads again under the tab's switches (a line coming back, Energy Regen free), each its own copy", async () => {
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    await first.lab.runReroll("Aalto", 0, signal(), { canRepeat: false });
    await first.lab.runReroll("Aalto", 0, signal(), { rerollUnknownEr: true });
    expect(h.jobs.map((j) => j.options)).toEqual([{ keepUnknownEr: true }, { keepUnknownEr: true, canRepeat: false }, {}]);
    await settled();
    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal(), { canRepeat: false });
    await second.lab.runReroll("Aalto", 0, signal(), { rerollUnknownEr: true });
    await second.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(3);
    expect(JSON.parse((second.lab.rerollOf("Aalto", 0, { canRepeat: false }) as ReturnType<typeof adviceFor>).assumptions[0])).toEqual({ keepUnknownEr: true, canRepeat: false });
  });

  it("Settings › Clear saved results empties the page and the store, and a job running through the Clear is not kept", async () => {
    const tab = await visit();
    await tab.lab.runReroll("Aalto", 0, signal());
    await settled();
    await tab.savedResults.clear();
    expect(tab.lab.rerollOf("Aalto", 0)).toBeNull();
    expect(rerollRecords()).toHaveLength(0);
    await tab.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(2);

    // a job that started before a Clear (in this tab or another) lands after it: shown, never saved
    await settled();
    await tab.savedResults.clear();
    let release!: () => void;
    h.run.mockImplementationOnce(async (job: Job) => {
      h.jobs.push(job);
      await new Promise<void>((resolve) => (release = resolve));
      return adviceFor(job);
    });
    const running = tab.lab.runReroll("Aalto", 1, signal());
    await settled();
    localStorage.setItem("wtplus:savedResults:clearedAt", "123"); // Clear pressed in another tab
    release();
    await running;
    await settled();
    expect(tab.lab.rerollOf("Aalto", 1)).not.toBeNull();
    expect(rerollRecords()).toHaveLength(0);
  });

  it("a second tab after a Clear in another reads again", async () => {
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    await settled();
    await first.savedResults.clear();
    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(2);
  });

  it("a full browser (the write refused): the advice is shown, nothing says it was saved, and the next visit reads it again", async () => {
    h.store.put = async () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    await settled();
    expect(first.lab.rerollOf("Aalto", 0)).toMatchObject({ characterId: "Aalto", slot: 0 });
    expect(first.lab.rerollSavedAtOf("Aalto", 0)).toBeNull();
    expect(rerollRecords()).toHaveLength(0);
    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal());
    expect(jobsFor("Aalto")).toHaveLength(2);
    expect(second.lab.rerollSavedAtOf("Aalto", 0)).toBeNull();
    expect(second.lab.rerollsSavedAt([{ characterId: "Aalto", slot: 0 }])).toBeNull();
  });

  it("past the store's cap the least recently used go, and that echo is read again", async () => {
    const sizing = await visit();
    await sizing.lab.runReroll("Aalto", 4, signal());
    await settled();
    const bytes = rerollRecords()[0]!.meta!.bytes;
    h.store.records.clear();
    h.cap = Math.floor(bytes * 2.5); // room for two records
    const first = await visit();
    for (const slot of [0, 1, 2]) await first.lab.runReroll("Aalto", slot, signal());
    await settled();
    expect(rerollRecords()).toHaveLength(2);
    const second = await visit();
    for (const slot of [0, 1, 2]) await second.lab.runReroll("Aalto", slot, signal());
    expect(h.jobs.filter((j) => j.slot === 0)).toHaveLength(2);
    expect(h.jobs.filter((j) => j.slot === 2)).toHaveLength(1);
  });

  it("a torn record is read as a miss, dropped, and the echo read again", async () => {
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    await settled();
    const [record] = rerollRecords();
    record.text = record.text!.slice(0, 200);
    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(2);
    expect((second.lab.rerollOf("Aalto", 0) as ReturnType<typeof adviceFor>).plans).toHaveLength(5);
  });

  it("Read again drops what is shown, skips the saved copies and asks the worker to score afresh", async () => {
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    await first.lab.runReroll("Aalto", 1, signal());
    await settled();
    const second = await visit();
    await second.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(2);
    second.lab.rereadRerolls();
    expect(second.lab.rerollOf("Aalto", 0)).toBeNull();
    expect(second.lab.rerollOf("Aalto", 1)).toBeNull();
    await second.lab.runReroll("Aalto", 0, signal());
    await second.lab.runReroll("Aalto", 1, signal());
    expect(h.jobs).toHaveLength(4);
    expect(h.fresh).toEqual([false, false, true, false]);
    expect(second.lab.rerollSavedAtOf("Aalto", 0)).toBeNull();
    expect(second.lab.rerollsSavedAt([{ characterId: "Aalto", slot: 0 }, { characterId: "Aalto", slot: 1 }])).toBeNull();
  });

  it("an answer read while the browser is offline is shown and not saved (a lazy chunk it lost reads as no error)", async () => {
    const offline = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      const first = await visit();
      await first.lab.runReroll("Aalto", 0, signal());
      expect(first.lab.rerollOf("Aalto", 0)).not.toBeNull();
      await settled();
      expect(rerollRecords()).toHaveLength(0);
    } finally {
      offline.mockRestore();
    }
  });

  it("an answer that failed is not saved, and is asked again", async () => {
    h.run.mockImplementationOnce(async (job: Job) => {
      h.jobs.push(job);
      throw new Error("kit failed to load");
    });
    const first = await visit();
    await first.lab.runReroll("Aalto", 0, signal());
    expect(first.lab.rerollOf("Aalto", 0)).toEqual({ error: "kit failed to load" });
    await settled();
    expect(rerollRecords()).toHaveLength(0);
    await first.lab.runReroll("Aalto", 0, signal());
    expect(h.jobs).toHaveLength(2);
  });
});
