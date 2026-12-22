// Wuthering Tools+ — /matrix across visits and when things go wrong: what is kept, what a failed, cancelled or
// overtaken run leaves behind, and what the stored choices become. The engine is a runner that answers from a table
// (a made-up roster); the packing is Riley's own.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import type { MineSolve, RileyAccount, RileyTeamInfo } from "../engine/rileyRun";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { packerOf } from "./matrixPacker";
import type { Packer, RosterEntry } from "./matrixPlan";
import { FIRST_PORTION, PORTION, type MatrixRunner } from "./matrixRun";
import { PREFS_KEY, emergencyOf, etaSeconds, planOptionsOf, readMatrixPrefs, useMatrix, type MatrixPrefs } from "./useMatrix";
import { decodeMatrixPhase, type MatrixPhaseDetail } from "./matrixPhase";
import phase9 from "./__fixtures__/matrixPhase9.json";

type Member = RileyTeamInfo["members"][number];
const m = (name: string, extra: Partial<Member> = {}): Member => ({ name, appKey: name.replace(/\s+/g, ""), mainDps: false, ...extra });
// five owned resonators (Heal at 2 Vigor) and a free Rover. t1 + t2 fit together (Heal plays twice); t3 takes Main A
// from t1 and Sub B from t2, so it stands alone
const TEAMS: RileyTeamInfo[] = [
  { key: "t1", members: [m("Heal", { vigor: 2 }), m("Sub A"), m("Main A", { mainDps: true })] },
  { key: "t2", members: [m("Heal", { vigor: 2 }), m("Sub B"), m("Main B", { mainDps: true })] },
  { key: "t3", members: [m("Aero Rover", { free: true, appKey: "RoverAeroFemale" }), m("Sub B"), m("Main A", { mainDps: true })] },
];
const DPR: Record<string, number> = { t1: 9_000_000, t2: 7_000_000, t3: 5_000_000 };
const own = { sequence: 0, weapon: null, refine: 1, owned: true };
const accountOf = (key: string): RileyAccount => ({ key, buildsKey: "b0", builds: [], entries: { Heal: own, "Sub A": own, "Sub B": own, "Main A": own, "Main B": own } });

function solveOf(key: string): MineSolve {
  const members = TEAMS.find((t) => t.key === key)!.members;
  return {
    teamKey: key,
    names: members.map((x) => x.name),
    appKeys: members.map((x) => x.appKey),
    status: "ok",
    fieldable: true,
    best: { rowKey: `${key}-row`, picks: [], total: DPR[key]! / 30, bySlot: {}, seconds: 120, dpr: DPR[key]!, members: members.map((x) => ({ name: x.name, appKey: x.appKey, mainDps: x.mainDps, owned: true, sequence: 0, weapon: "W", refinement: 1, weaponApproximated: false, matrix: false, subs: "mine", share: 1 / 3 })) as never },
  };
}

const state = vi.hoisted(() => ({
  account: null as unknown as { value: unknown },
  saved: new Map<string, { value: unknown; savedAt: number }>(),
  cleared: [] as Array<() => void>,
  noStore: false,
}));
vi.mock("../engine/rileyClient", () => ({ rileyClient: () => ({}) }));
// the browser's loader goes through Vite's `@skittle` alias, which vitest does not have: every visit here hands in its own
vi.mock("./loadPacker", () => ({ loadPacker: async () => Promise.reject(new Error("the browser's loader, not in this test")) }));
vi.mock("../engine/useRileyAccount", () => ({ useRileyAccount: () => state.account }));
// this browser's saved results as a map; `noStore`: a browser that keeps nothing (IndexedDB refused)
vi.mock("../persist/savedResults", () => ({
  savedSlot: () => ({
    read: async (key: string) => (state.noStore ? Promise.reject(new Error("no store")) : (state.saved.get(key) ?? null)),
    write: async (key: string, value: unknown) => (state.noStore ? Promise.reject(new Error("no store")) : (state.saved.set(key, { value, savedAt: 1_000 }), true)),
  }),
  onSavedResultsCleared: (forget: () => void) => (state.cleared.push(forget), () => {}),
}));

/** the engine: how often it solved, and a gate a test can hold a solve at */
const engine = { solves: 0, fail: null as string | null, refuse: [] as string[], gate: null as Promise<void> | null };
const runner: MatrixRunner = {
  commit: "abc1234",
  teams: async () => TEAMS,
  blocked: async () => [],
  solveMine: async (keys, opts) => {
    engine.solves++;
    if (engine.gate) await engine.gate;
    if (opts?.signal?.aborted) throw new DOMException("The operation was aborted.", "AbortError");
    if (engine.fail) throw new Error(engine.fail);
    keys.forEach((_, i) => opts?.onProgress?.(i + 1, keys.length));
    return keys.map((k) =>
      engine.refuse.includes(k) ? ({ ...solveOf(k), status: "skipped", reason: "error", message: `wuwa_calc could not run this team at this account's state (${k})`, best: null } as unknown as MineSolve) : solveOf(k),
    );
  },
};
// his packing off the submodule, by path: under this test's DOM environment `import.meta.url` is no file address
const nodePacker = async (): Promise<Packer> => packerOf(await import(/* @vite-ignore */ pathToFileURL(resolve(process.cwd(), "vendor/wuwa_calc/src/solve/packing.ts")).href));
const packer = nodePacker;

function open(options: Parameters<typeof useMatrix>[0] = { runner, packer }) {
  let page!: ReturnType<typeof useMatrix>;
  const wrapper = mount(defineComponent({ setup: () => ((page = useMatrix(options)), () => h("div")) }));
  return { page, wrapper };
}
const settled = (page: ReturnType<typeof useMatrix>) => vi.waitFor(() => expect(!!page.plan.value && !page.running.value).toBe(true));
const gate = () => {
  let release!: () => void;
  engine.gate = new Promise<void>((r) => (release = r));
  return () => {
    engine.gate = null;
    release();
  };
};
const ids = (page: ReturnType<typeof useMatrix>): string[] => page.plan.value!.teams.map((t) => t.teamKey);
let accounts = 0;

beforeEach(() => {
  localStorage.clear();
  state.saved.clear();
  state.noStore = false;
  state.account = ref(accountOf(`acc${++accounts}`)); // an account of its own per test: the module keeps this tab's check
  Object.assign(engine, { solves: 0, fail: null, refuse: [], gate: null });
});

describe("the check across visits", () => {
  it("solves on the first visit, keeps it, and the next visits read it: this tab's copy, then the saved one", async () => {
    const first = open();
    await settled(first.page);
    expect(engine.solves).toBe(1);
    expect(ids(first.page)).toEqual(["t1", "t2"]);
    expect(first.page.plan.value!.total).toBe(16_000_000);
    expect(first.page.savedAt.value).toBeNull();
    expect(state.saved.size).toBe(1);
    first.wrapper.unmount();

    const again = open();
    await settled(again.page);
    expect(engine.solves).toBe(1);
    again.wrapper.unmount();

    // Settings › Clear saved results forgets this tab's copy; here the saved one is put back, as another tab's write
    const kept = [...state.saved];
    state.cleared.forEach((forget) => forget());
    for (const [k, v] of kept) state.saved.set(k, v);
    const third = open();
    await settled(third.page);
    expect(engine.solves).toBe(1);
    expect(third.page.savedAt.value).toBe(1_000);
    third.wrapper.unmount();

    // and with nothing kept anywhere it solves again
    state.cleared.forEach((forget) => forget());
    state.saved.clear();
    const fourth = open();
    await settled(fourth.page);
    expect(engine.solves).toBe(2);
    fourth.wrapper.unmount();
  });

  it("works in a browser that keeps nothing: the plan shows, and every new tab solves", async () => {
    state.noStore = true;
    const first = open();
    await settled(first.page);
    expect(first.page.error.value).toBeNull();
    expect(first.page.plan.value!.teams.length).toBe(2);
    first.wrapper.unmount();
  });

  it("keeps a check with a team wuwa_calc refuses (the same on every try), and names it", async () => {
    engine.refuse = ["t3"];
    const first = open();
    await settled(first.page);
    expect(first.page.check.value!.skipped).toEqual({ error: 1 });
    expect(first.page.check.value!.stopped[0]!.message).toContain("could not run this team");
    expect(ids(first.page)).toEqual(["t1", "t2"]);
    expect(state.saved.size).toBe(1);
    first.wrapper.unmount();
  });
});

describe("a run that does not finish", () => {
  it("a worker that fails shows the error and keeps nothing; Try again solves", async () => {
    engine.fail = "The rankings engine worker failed: Uncaught Error: renderer ran out of memory";
    const { page, wrapper } = open();
    await vi.waitFor(() => expect(page.error.value).toContain("ran out of memory"));
    expect(page.running.value).toBe(false);
    expect(page.check.value).toBeNull();
    expect(state.saved.size).toBe(0);
    engine.fail = null;
    await page.retry();
    await settled(page);
    expect(page.error.value).toBeNull();
    expect(state.saved.size).toBe(1);
    wrapper.unmount();
    // nothing of the failed run is in this tab's memory either: the next visit reads the good one
    const again = open();
    await settled(again.page);
    expect(engine.solves).toBe(2);
    again.wrapper.unmount();
  });

  it("Cancel leaves no plan, no spinner and nothing saved, and its late answer is dropped", async () => {
    const release = gate();
    const { page, wrapper } = open();
    await vi.waitFor(() => expect(engine.solves).toBe(1));
    expect(page.running.value).toBe(true);
    page.cancel();
    expect(page.running.value).toBe(false);
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(page.check.value).toBeNull();
    expect(page.error.value).toBeNull();
    expect(state.saved.size).toBe(0);
    await page.compute();
    expect(page.plan.value!.teams.length).toBe(2);
    wrapper.unmount();
  });

  it("an account that changes mid-run is solved afresh, and the old answer never shows", async () => {
    const release = gate();
    const { page, wrapper } = open();
    await vi.waitFor(() => expect(engine.solves).toBe(1));
    const next = accountOf(`acc${++accounts}`);
    delete (next.entries as Record<string, unknown>)["Main A"]; // the new import no longer has them
    state.account.value = next;
    await nextTick();
    release();
    await settled(page);
    expect(engine.solves).toBe(2);
    expect(page.check.value!.key).toContain(next.key);
    expect(page.stale.value).toBe(false);
    expect(ids(page)).toEqual(["t2"]); // t1 and t3 need Main A
    expect([...state.saved.keys()].every((k) => k.includes(next.key))).toBe(true);
    wrapper.unmount();
  });

  it("an account that changes under a finished plan marks it as older until the new one lands", async () => {
    const { page, wrapper } = open();
    await settled(page);
    const release = gate();
    state.account.value = accountOf(`acc${++accounts}`);
    await vi.waitFor(() => expect(page.running.value).toBe(true));
    expect(page.stale.value).toBe(true);
    page.cancel();
    expect(page.stale.value).toBe(true); // the old plan stays on screen, and says so
    release();
    await page.compute();
    expect(page.stale.value).toBe(false);
    wrapper.unmount();
  });

  it("leaving the page mid-run does not stop it: it finishes, is saved, and coming back joins it or reads it", async () => {
    const release = gate();
    const first = open();
    await vi.waitFor(() => expect(engine.solves).toBe(1));
    first.wrapper.unmount();
    // back while it still runs: the same run, not a second one
    const again = open();
    await vi.waitFor(() => expect(again.page.running.value).toBe(true));
    again.wrapper.unmount();
    release();
    await vi.waitFor(() => expect(state.saved.size).toBe(1)); // finished with no page open
    const last = open();
    await settled(last.page);
    expect(engine.solves).toBe(1);
    last.wrapper.unmount();
  });

  it("the account changing while the player is on another page stops the run, and keeps nothing of it", async () => {
    const release = gate();
    const first = open();
    await vi.waitFor(() => expect(engine.solves).toBe(1));
    first.wrapper.unmount();
    state.account.value = accountOf(`acc${++accounts}`);
    await nextTick();
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(state.saved.size).toBe(0);
    const again = open();
    await settled(again.page);
    expect(engine.solves).toBe(2);
    expect(again.page.stale.value).toBe(false);
    again.wrapper.unmount();
  });

  it("goes on after a stop from the teams it had, and shows them strongest first while it works", async () => {
    // the small first portion, a full one the engine is held at, and the rest
    const total = PORTION * 2 + 6;
    const many: RileyTeamInfo[] = Array.from({ length: total }, (_, i) => ({ key: `t${i + 10}`, members: [m("Heal", { vigor: 2 }), m("Sub A"), m(`Main ${i}`, { mainDps: true, free: true })] }));
    const asked: string[][] = [];
    let hold: Promise<void> | null = null;
    const slow: MatrixRunner = {
      commit: "abc1234",
      teams: async () => many,
      blocked: async () => [],
      solveMine: async (keys, opts) => {
        asked.push([...keys]);
        if (asked.length === 2) await hold;
        if (opts?.signal?.aborted) throw new DOMException("The operation was aborted.", "AbortError");
        opts?.onProgress?.(keys.length, keys.length);
        return keys.map((k) => ({ ...solveOf("t1"), teamKey: k, names: many.find((t) => t.key === k)!.members.map((x) => x.name), appKeys: many.find((t) => t.key === k)!.members.map((x) => x.appKey), best: { ...solveOf("t1").best!, rowKey: `${k}-row`, dpr: 1_000_000 + Number(k.slice(1)) } }));
      },
    };
    let release!: () => void;
    hold = new Promise<void>((r) => (release = r));
    const first = open({ runner: slow, packer });
    await vi.waitFor(() => expect(asked.length).toBe(2));
    expect(first.page.progress.value).toMatchObject({ done: FIRST_PORTION, total });
    expect(first.page.soFar.value.length).toBe(FIRST_PORTION);
    expect(first.page.soFar.value[0]!.teamKey).toBe(`t${FIRST_PORTION + 9}`);
    first.page.cancel();
    release();
    await nextTick();
    expect(first.page.running.value).toBe(false);
    await first.page.compute();
    expect(asked.map((a) => a.length)).toEqual([FIRST_PORTION, PORTION, PORTION, total - FIRST_PORTION - PORTION]);
    expect(asked[2]).toEqual(asked[1]); // the portion that was stopped, and never the first one again
    expect(first.page.check.value!.scanned).toBe(total);
    first.wrapper.unmount();
  });

  it("with no account it solves nothing, and an account that arrives is planned", async () => {
    state.account = ref({ ...accountOf(`acc${++accounts}`), entries: {} });
    const { page, wrapper } = open();
    await new Promise((r) => setTimeout(r, 20));
    expect(page.hasAccount.value).toBe(false);
    expect(engine.solves).toBe(0);
    state.account.value = accountOf(`acc${++accounts}`);
    await settled(page);
    expect(engine.solves).toBe(1);
    wrapper.unmount();
  });

  it("packing that does not load says so over the solved teams, and Try again loads it without a second solve", async () => {
    let tries = 0;
    const flaky = async () => {
      if (!tries++) throw new Error("Failed to fetch dynamically imported module");
      return nodePacker();
    };
    const { page, wrapper } = open({ runner, packer: flaky });
    await vi.waitFor(() => expect(page.check.value && !page.running.value).toBeTruthy());
    expect(page.error.value).toContain("packing did not load");
    expect(page.plan.value).toBeNull();
    await page.retry();
    expect(page.error.value).toBeNull();
    expect(page.plan.value!.teams.length).toBe(2);
    expect(engine.solves).toBe(1);
    wrapper.unmount();
  });
});

describe("the player's choices", () => {
  it("are stored as they are made, replan at once, and a pin and a ruling-out of one team undo each other", async () => {
    const { page, wrapper } = open();
    await settled(page);
    const [t1, t3] = ["t1", "t3"].map((k) => page.check.value!.teams.find((t) => t.teamKey === k)!.id) as [string, string];
    page.togglePin(t3);
    await nextTick();
    expect(ids(page)).toEqual(["t3"]);
    expect(page.cost.value).toMatchObject({ dpr: 11_000_000 }); // 16.0M without the pin
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)!).pinned).toEqual([t3]);
    page.toggleBan(t3);
    await nextTick();
    expect(page.prefs.pinned).toEqual([]);
    expect(page.prefs.banned).toEqual([t3]);
    expect(page.cost.value).toMatchObject({ dpr: 0 }); // ruling out a team the plan never fielded costs nothing
    page.togglePin(t3);
    expect(page.prefs.banned).toEqual([]);
    page.resetChoices();
    page.toggleBan(t1);
    page.toggleExclude("RoverAeroFemale");
    await nextTick();
    expect(ids(page)).toEqual(["t2"]);
    expect(page.others.value.map((t) => t.id).sort()).toEqual([t1, t3].sort());
    page.resetChoices();
    await nextTick();
    expect(page.cost.value).toBeNull();
    expect(ids(page)).toEqual(["t1", "t2"]);
    wrapper.unmount();

    // the next visit starts from the stored choices
    localStorage.setItem(PREFS_KEY, JSON.stringify({ v: 1, emergency: "Heal", maxTeams: 3, exclude: [], pinned: [t3], banned: [] } satisfies MatrixPrefs));
    const again = open();
    await settled(again.page);
    expect(again.page.plan.value!.maxTeams).toBe(3);
    expect(again.page.plan.value!.vigor.of).toBe(8); // six pools, Heal at 2, +1 for the Emergency Agent
    expect(ids(again.page)).toEqual(["t3"]);
    expect(again.page.plan.value!.teams.find((t) => t.id === t3)!.pinned).toBe(true);
    again.wrapper.unmount();
  });
});

describe("two tabs", () => {
  it("a choice made in another tab is taken over, and this tab's next one keeps it", async () => {
    const { page, wrapper } = open();
    await settled(page);
    const theirs = JSON.stringify({ v: 1, emergency: null, maxTeams: 0, exclude: ["SubA"], pinned: [], banned: [] } satisfies MatrixPrefs);
    localStorage.setItem(PREFS_KEY, theirs);
    window.dispatchEvent(new StorageEvent("storage", { key: PREFS_KEY, newValue: theirs }));
    expect(page.prefs.exclude).toEqual(["SubA"]);
    page.toggleExclude("SubB");
    await nextTick();
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)!).exclude).toEqual(["SubA", "SubB"]);
    wrapper.unmount();
    localStorage.removeItem(PREFS_KEY);
  });
});

describe("the stored choices, read back", () => {
  const stored = (value: unknown) => ({ getItem: () => (typeof value === "string" ? value : JSON.stringify(value)) });
  const none: MatrixPrefs = { v: 1, emergency: null, maxTeams: 0, exclude: [], pinned: [], banned: [] };

  it("anything that is not this version's shape reads as no choices", () => {
    expect(readMatrixPrefs(null)).toEqual(none);
    expect(readMatrixPrefs(stored("{not json"))).toEqual(none);
    expect(readMatrixPrefs(stored(null))).toEqual(none);
    expect(readMatrixPrefs(stored({ v: 2, maxTeams: 3 }))).toEqual(none);
    expect(readMatrixPrefs(stored([1, 2]))).toEqual(none);
  });

  it("keeps what is well-formed and drops the rest, field by field", () => {
    expect(readMatrixPrefs(stored({ v: 1, emergency: "Lynae", maxTeams: 3, exclude: ["A", "A", 4, ""], pinned: "x", banned: ["a+b+c"] }))).toEqual({ v: 1, emergency: "Lynae", maxTeams: 3, exclude: ["A"], pinned: [], banned: ["a+b+c"] });
    expect(readMatrixPrefs(stored({ v: 1, emergency: 7, maxTeams: 5 }))).toEqual(none);
  });

  it("against a roster: someone gone is no Emergency Agent and is left out of nothing, a Rover counts by any form", () => {
    const roster: RosterEntry[] = [
      { name: "Lynae", appKey: "Lynae", vigor: 1 },
      { name: "Aero Rover", appKey: "RoverAeroFemale", vigor: 1 },
    ];
    const prefs: MatrixPrefs = { v: 1, emergency: "Gone", maxTeams: 3, exclude: ["Gone", "Lynae"], pinned: ["p"], banned: ["b"] };
    expect(planOptionsOf(prefs, roster)).toEqual({ emergency: null, maxTeams: 3, exclude: ["Lynae"], pinned: ["p"], banned: ["b"] });
    expect(planOptionsOf({ ...prefs, emergency: "RoverHavocFemale", maxTeams: 0 }, roster)).toMatchObject({ emergency: "RoverHavocFemale", maxTeams: null });
  });

  it("an old pref reads back without a phase; the phase a choice was made in reads back with it", () => {
    expect(readMatrixPrefs(stored({ v: 1, emergency: "Lynae", maxTeams: 0, exclude: [], pinned: [], banned: [] }))).not.toHaveProperty("emergencyPhase");
    expect(readMatrixPrefs(stored({ v: 1, emergency: null, emergencyPhase: 9, maxTeams: 0 })).emergencyPhase).toBe(9);
    expect(readMatrixPrefs(stored({ v: 1, emergency: "Lynae", emergencyPhase: "9", maxTeams: 0 }))).not.toHaveProperty("emergencyPhase");
  });

  it("against the running phase: the game's agent where the player has not chosen for this phase, theirs where they have", () => {
    const p9 = decodeMatrixPhase(phase9)!;
    const roster: RosterEntry[] = [
      { name: "Lucilla", appKey: "Lucilla", vigor: 1 },
      { name: "Lynae", appKey: "Lynae", vigor: 1 },
    ];
    const prefs: MatrixPrefs = { v: 1, emergency: "Lynae", maxTeams: 0, exclude: [], pinned: [], banned: [] };
    expect(planOptionsOf(prefs, roster, p9).emergency).toBe("Lucilla");
    expect(emergencyOf(prefs, roster, p9)).toEqual({ appKey: "Lucilla", source: "game" });
    expect(emergencyOf({ ...prefs, emergencyPhase: 9 }, roster, p9)).toEqual({ appKey: "Lynae", source: "player" });
    expect(emergencyOf({ ...prefs, emergency: null, emergencyPhase: 9 }, roster, p9)).toEqual({ appKey: null, source: "none" });
    // Lucilla not on the account: nobody, not the stale pick
    expect(emergencyOf(prefs, roster.slice(1), p9)).toEqual({ appKey: null, source: "none" });
    // no phase known: as before
    expect(emergencyOf(prefs, roster, null)).toEqual({ appKey: "Lynae", source: "player" });
  });

  it("the time left: nothing before five solves, then the pace so far", () => {
    expect(etaSeconds(4, 100, 4_000)).toBeNull();
    expect(etaSeconds(100, 100, 9_000)).toBeNull();
    expect(etaSeconds(10, 0, 9_000)).toBeNull();
    expect(etaSeconds(10, 110, 5_000)).toBe(50);
    expect(etaSeconds(99, 100, 99)).toBe(1);
  });
});

describe("the running phase's Emergency Agent in the plan", () => {
  it("a pick made on this visit before the phase lands stands when it lands (a slow feed), stamped with that phase", async () => {
    localStorage.removeItem(PREFS_KEY);
    const p9 = decodeMatrixPhase(phase9)!;
    const ours: MatrixPhaseDetail = { ...p9, emergency: { ...p9.emergency!, name: "Main A", appKey: "MainA" } };
    const phase = ref<MatrixPhaseDetail | null>(null);
    const { page, wrapper } = open({ runner, packer, phase: () => phase.value });
    await settled(page);
    page.chooseEmergency(null);
    await nextTick();
    phase.value = ours;
    await nextTick();
    expect(page.emergency.value).toEqual({ appKey: null, source: "none" });
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem(PREFS_KEY)!)).toMatchObject({ emergency: null, emergencyPhase: 9 }));
    wrapper.unmount();
    localStorage.removeItem(PREFS_KEY);
  });

  it("fills in the game's agent when the phase arrives, says so, and the player's pick for the phase wins and is kept", async () => {
    localStorage.removeItem(PREFS_KEY);
    const p9 = decodeMatrixPhase(phase9)!;
    const ours: MatrixPhaseDetail = { ...p9, emergency: { ...p9.emergency!, name: "Main A", appKey: "MainA" } };
    const phase = ref<MatrixPhaseDetail | null>(null);
    const { page, wrapper } = open({ runner, packer, phase: () => phase.value });
    await settled(page);
    expect(page.emergency.value).toEqual({ appKey: null, source: "none" });
    const before = page.plan.value!.vigor.of;
    phase.value = ours;
    await nextTick();
    expect(page.emergency.value).toEqual({ appKey: "MainA", source: "game" });
    expect(page.plan.value!.vigor.of).toBe(before + 1);
    // nothing was written for the player: the game's value is not a choice
    expect(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}").emergency ?? null).toBeNull();
    page.chooseEmergency(null);
    await nextTick();
    expect(page.emergency.value).toEqual({ appKey: null, source: "none" });
    expect(page.plan.value!.vigor.of).toBe(before);
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem(PREFS_KEY)!)).toMatchObject({ emergency: null, emergencyPhase: 9 }));
    wrapper.unmount();
    // the next visit with the same phase keeps "none"
    const again = open({ runner, packer, phase: () => ours });
    await settled(again.page);
    expect(again.page.emergency.value).toEqual({ appKey: null, source: "none" });
    again.wrapper.unmount();
    localStorage.removeItem(PREFS_KEY);
  });
});
