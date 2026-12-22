// Wuthering Tools+ — /weapons while it works (batch 31 audit, perf-04 and perf-06): the last whole values stay on
// screen until the new ones are whole, and the scoring goes on when the page is left.
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import { clearRankingMemory } from "../myRankings/rankingCache";
import { RESULTS_CLEARED_KEY } from "../persist/savedResults";
import { useWeaponValueData, valueCache } from "./useWeaponValueData";
import { WEAPON_VALUE_CACHE_KEY } from "./valueCache";
import type { CharacterWeaponValue, WeaponValueProgress, WeaponValueResult } from "./weaponValue";

/* eslint-disable no-unused-vars -- the parameters of function types */
interface Call {
  progress: (p: WeaponValueProgress, row?: CharacterWeaponValue) => void;
  finish: (r: WeaponValueResult) => void;
  signal: { cancelled: boolean };
}
/* eslint-enable no-unused-vars */
const h = vi.hoisted(() => ({ runs: [] as unknown[] }));
const runs = h.runs as Call[];
vi.mock("../myRankings/rankRoster", async (real) => ({
  ...(await real<typeof import("../myRankings/rankRoster")>()),
  rankRoster: () => Promise.resolve({ enemy: {}, characters: [{ id: "A" }, { id: "B" }], teams: [], teamsSkipped: 0, computedAt: "2026-12-20T10:00:00.000Z" }),
}));
vi.mock("./weaponValue", async (real) => ({
  ...(await real<typeof import("./weaponValue")>()),
  weaponValue: (_c: unknown, _e: unknown, _t: unknown, _r: unknown, o: { onProgress: Call["progress"]; signal: Call["signal"] }) =>
    new Promise((finish) => h.runs.push({ progress: o.onProgress, finish, signal: o.signal })),
}));

const row = (id: string, tag = ""): CharacterWeaponValue => ({ id, tag }) as unknown as CharacterWeaponValue;
const result = (tag: string, ids = ["A", "B"]): WeaponValueResult => ({ v: 1, rows: ids.map((id) => row(id, tag)), notSetUp: [], errors: [], computedAt: "2026-12-20T10:01:00.000Z", cancelled: false });

let pinia: Pinia;
async function open() {
  let data!: ReturnType<typeof useWeaponValueData>;
  const view = mount(defineComponent({ setup: () => ((data = useWeaponValueData()), () => null) }), { global: { plugins: [pinia] } });
  void data.refresh();
  await flushPromises();
  return { view, data, rows: () => data.rows.value.map((r) => `${r.id}${(r as unknown as { tag: string }).tag}`) };
}
async function account(characters: Record<string, unknown>) {
  const { useCharacterStore } = await import("../../stores/character");
  useCharacterStore().characters = characters as never;
}

beforeEach(async () => {
  h.runs.length = 0;
  sessionStorage.clear();
  localStorage.clear();
  clearRankingMemory();
  valueCache.clearMemory();
  pinia = createPinia();
  setActivePinia(pinia);
  await account({ A: { weapon: "x" }, B: { weapon: "y" } });
});
afterEach(() => vi.restoreAllMocks());

describe("/weapons while it works", () => {
  it("keeps the last values on screen after a change, with no placeholder rows, and swaps when the new ones are whole", async () => {
    const page = await open();
    expect(page.data.pending.value).toBe(2);
    runs[0]!.finish(result("1"));
    await flushPromises();
    await account({ A: { weapon: "x", weaponLevel: 90 }, B: { weapon: "y" } });
    void page.data.refresh();
    await flushPromises();
    runs[1]!.progress({ done: 1, total: 2, label: "B" }, row("A", "2"));
    await flushPromises();
    expect([page.rows(), page.data.pending.value, page.data.earlierAt.value]).toEqual([["A1", "B1"], 0, Date.parse("2026-12-20T10:01:00.000Z")]);
    expect(page.data.result.value).toBe(null);
    runs[1]!.finish(result("2"));
    await flushPromises();
    expect([page.rows(), page.data.earlierAt.value]).toEqual([["A2", "B2"], null]);
    page.view.unmount();
  });

  it("goes on when the page is left, and joins the same run on coming back", async () => {
    const first = await open();
    runs[0]!.progress({ done: 1, total: 2, label: "A" }, row("A", "1"));
    first.view.unmount();
    await flushPromises();
    expect(runs[0]!.signal.cancelled).toBe(false);
    const second = await open();
    expect([runs.length, second.rows(), second.data.pending.value]).toEqual([1, ["A1"], 1]);
    second.view.unmount();
    runs[0]!.finish(result("1"));
    await flushPromises();
    const third = await open();
    expect([runs.length, third.rows(), third.data.status.value.state]).toEqual([1, ["A1", "B1"], "done"]);
    void third.data.refresh(true); // Score again: a new run, not the kept answer
    await flushPromises();
    expect(runs.length).toBe(2);
    third.view.unmount();
    runs[1]!.finish(result("1")); // a run left going would be joined by the next test
    await flushPromises();
  });

  it("keeps nothing of a run that was going when Clear was pressed", async () => {
    const first = await open();
    localStorage.setItem(RESULTS_CLEARED_KEY, "1");
    runs[0]!.finish(result("1"));
    await flushPromises();
    expect(first.rows()).toEqual(["A1", "B1"]); // this page still shows it
    first.view.unmount();
    expect(sessionStorage.getItem(WEAPON_VALUE_CACHE_KEY)).toBe(null);
    const second = await open();
    expect([runs.length, second.data.status.value.state]).toEqual([2, "scoring"]);
    second.view.unmount();
  });
});
