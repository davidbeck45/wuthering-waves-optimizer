// Wuthering Tools+: when the live line asks, what it says and when it goes, on an engine the test answers for. The
// engine's own figures: liveTeam.test.ts. Undo itself: gear.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick, ref } from "vue";
import fixture from "../ai/__fixtures__/aiAccount.json";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { LAST_TEAM_KEY } from "../buildTeam/useBuildTeam";
import type { RileyClient } from "../engine/rileyClient";
import type { RileyAccount } from "../engine/rileyRun";
import { accountAdoptions } from "../storage/crossTabSync";
import { forgetSaid, OPENED_TEAM_KEYS, SETTLE_MS, useLiveLink } from "./useLiveLink";

/* eslint-disable @typescript-eslint/no-explicit-any */
const data = fixture.data as any;
const MAIN = ["Aemeath", "Mornye", "Lynae"];
const SECOND = ["Aemeath", "Lynae", "Augusta"];

/** Teams are worth 100 per sequence of Aemeath's; the main team ten times that. At S0 another rotation is the best. */
class FakeEngine {
  asked: Array<{ keys: string[]; sequence: number; answer: () => void; refuse: () => void; aborted: () => boolean }> = [];
  /** answers wait for `answer()` when true */
  hold = false;
  broken = false;
  hasRotation = true;
  client = {
    teamKeysFor: async (ids: string[]) => {
      if (this.broken) throw new Error("the worker would not load");
      return this.hasRotation ? [ids.join("+")] : [];
    },
    solveMine: (keys: string[], opts: { account: RileyAccount; signal: AbortSignal }) =>
      new Promise((resolve, reject) => {
        const sequence = opts.account.entries.Aemeath!.sequence;
        const total = (sequence + 1) * (keys[0]!.includes("Mornye") ? 1000 : 100);
        const answer = () => resolve(keys.map((k) => ({ teamKey: sequence ? k : `${k}, another loop`, worn: { total, off: [[], [], []], members: [] } })));
        const refuse = () => reject(new DOMException("stopped", "AbortError"));
        opts.signal.addEventListener("abort", refuse);
        this.asked.push({ keys, sequence, answer, refuse, aborted: () => opts.signal.aborted });
        if (!this.hold) answer();
      }),
    wornOf: async (solves: any) => solves,
  } as unknown as RileyClient;
}

let engine: FakeEngine;
let mounted: VueWrapper | null = null;
const character = ref("Aemeath");

function open() {
  let live!: ReturnType<typeof useLiveLink>;
  mounted = mount({ template: "<i/>", setup: () => ((live = useLiveLink(() => character.value, { client: engine.client })), {}) });
  return live;
}
const nodes = (): Record<string, any> => useCharacterStore().characters.Aemeath!.resonanceChains as any;
const setSequence = (n: number): void =>
  useCharacterStore().$patch(() => Object.keys(nodes()).forEach((k) => (nodes()[k].isEnabled = Number(/Node(\d)/.exec(k)![1]) <= n)));
const rest = async (ms = SETTLE_MS + 10): Promise<void> => {
  await nextTick();
  await vi.advanceTimersByTimeAsync(ms);
  await flushPromises();
};
const teams = (...list: string[][]): void => void (useTeamRotationsStore().teams = list.map((characterIds, i) => ({ ...data.teamRotations.teams[0], id: `team${i}`, characterIds })) as never);

beforeEach(() => {
  vi.useFakeTimers();
  setActivePinia(createPinia());
  sessionStorage.clear();
  forgetSaid();
  engine = new FakeEngine();
  character.value = "Aemeath";
  const copy = structuredClone(data);
  useCharacterStore().$patch({ characters: copy.character.characters });
  useInventoryStore().$patch({ echoes: copy.inventory.echoes, equipped: copy.inventory.equipped });
  teams(MAIN);
  setSequence(6);
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
  vi.useRealTimers();
});

describe("before an edit", () => {
  it("asks nothing and says nothing, whatever else is written meanwhile", async () => {
    const live = open();
    await rest(5000);
    useCharacterStore().$patch(() => void ((useCharacterStore().characters.Aemeath as any).customBuffs = { ATK: 5 }));
    useInventoryStore().$patch((s: any) => void s.echoes.push({ echoId: "new", stat: "ATK" }));
    await rest(5000);
    expect([engine.asked.length, live.line.value]).toEqual([0, null]);
  });
});

describe("an edit", () => {
  it("is answered with the team before and now, and the line leaves when it is taken back by hand", async () => {
    const live = open();
    setSequence(5);
    await rest();
    expect(live.line.value).toMatchObject({ kind: "team", before: 7000, now: 6000, text: "", otherRotation: false, busy: false });
    setSequence(6);
    await rest();
    expect(live.line.value).toBeNull();
    expect(live.canUndo.value).toBe(false);
  });

  it("waits for the last of a run of them, and asks once", async () => {
    const live = open();
    for (const n of [5, 4, 3]) {
      setSequence(n);
      await rest(SETTLE_MS - 50);
    }
    expect(engine.asked).toHaveLength(0);
    await rest();
    expect(engine.asked.map((a) => a.sequence)).toEqual([6, 3]);
    expect(live.line.value).toMatchObject({ before: 7000, now: 4000 });
  });

  it("an older answer never replaces a newer one", async () => {
    const live = open();
    setSequence(5);
    await rest();
    engine.hold = true;
    setSequence(3);
    await rest();
    const old = engine.asked.at(-1)!;
    expect(live.line.value).toMatchObject({ now: 6000, busy: true }); // what stood there stays, marked as not the last word
    setSequence(2);
    await rest();
    expect(old.aborted()).toBe(true);
    for (const a of engine.asked.slice().reverse()) a.answer();
    engine.hold = false;
    await rest();
    // the "before" of the second question was held too
    for (const a of engine.asked) a.answer();
    await rest();
    expect(live.line.value).toMatchObject({ before: 7000, now: 3000, busy: false });
  });

  it("hidden while it works, it stays away until the next edit", async () => {
    const live = open();
    engine.hold = true;
    setSequence(5);
    await rest();
    expect(live.line.value).toMatchObject({ kind: "working" });
    live.hide();
    engine.hold = false;
    for (const a of engine.asked) a.answer();
    await rest();
    expect(live.line.value).toBeNull();
    setSequence(4);
    await rest();
    expect(live.line.value).toMatchObject({ before: 7000, now: 5000 });
  });

  it("says that another rotation is the best one now", async () => {
    const live = open();
    setSequence(0);
    await rest();
    expect(live.line.value).toMatchObject({ kind: "team", now: 1000, otherRotation: true });
  });

  it("goes back one edit per press of Undo, to where the visit began", async () => {
    const live = open();
    setSequence(5);
    await rest();
    setSequence(2);
    await rest();
    live.undo();
    await rest();
    expect(live.line.value).toMatchObject({ before: 7000, now: 6000 });
    live.undo();
    await rest();
    expect(live.line.value).toBeNull();
    expect(Object.values(nodes()).every((n: any) => n.isEnabled)).toBe(true);
  });
});

describe("the team it follows", () => {
  it("is the strongest one, or the one last opened on Teams or in Build my team", async () => {
    expect(OPENED_TEAM_KEYS[1]).toBe(LAST_TEAM_KEY);
    teams(SECOND, MAIN);
    let live = open();
    setSequence(5);
    await rest();
    expect(live.line.value).toMatchObject({ team: { id: "team1" }, now: 6000 });
    mounted!.unmount();
    for (const key of OPENED_TEAM_KEYS) {
      setSequence(6);
      sessionStorage.clear();
      sessionStorage.setItem(key, "team0");
      live = open();
      setSequence(5);
      await rest();
      expect(live.line.value, key).toMatchObject({ team: { id: "team0" }, now: 600 });
      mounted!.unmount();
    }
  });

  it("is another one once the team was deleted, and none after the last of them", async () => {
    teams(SECOND, MAIN);
    const live = open();
    setSequence(5);
    await rest();
    useTeamRotationsStore().teams = useTeamRotationsStore().teams.filter((t: { id: string }) => t.id !== "team1");
    await rest();
    expect(live.line.value).toMatchObject({ team: { id: "team0" }, now: 600 });
    useTeamRotationsStore().teams = [];
    await rest();
    expect(live.line.value).toMatchObject({ kind: "note", note: "noTeam" });
  });

  it("starts over when the calculator opens another resonator", async () => {
    const live = open();
    setSequence(5);
    await rest();
    character.value = "Mornye";
    await rest();
    expect([live.line.value, live.canUndo.value]).toEqual([null, false]);
  });

  it("does not count another tab's edit as one of this visit", async () => {
    const live = open();
    setSequence(5);
    accountAdoptions.value += 1;
    await rest();
    expect([live.line.value, live.canUndo.value, engine.asked.length]).toEqual([null, false, 0]);
    setSequence(4);
    await rest();
    expect(live.line.value).toMatchObject({ before: 6000, now: 5000 });
  });
});

describe("said once, then quiet", () => {
  const editTwice = async (live: ReturnType<typeof useLiveLink>) => {
    setSequence(5);
    await rest();
    const first = live.line.value;
    setSequence(4);
    await rest();
    return [first, live.line.value];
  };
  it.each([
    ["noTeam", (): void => teams(["Lynae", "Mornye", "Augusta"])],
    ["noRotation", (): void => void (engine.hasRotation = false)],
    ["noEngine", (): void => void (engine.broken = true)],
  ] as const)("%s", async (note, given) => {
    given();
    const [first, second] = await editTwice(open());
    expect(first).toMatchObject({ kind: "note", note });
    expect(second).toBeNull();
  });
  it("and an engine that comes back later still answers", async () => {
    engine.broken = true;
    const live = open();
    setSequence(5);
    await rest();
    engine.broken = false;
    setSequence(4);
    await rest();
    expect(live.line.value).toMatchObject({ kind: "team", before: 7000, now: 5000 });
  });
});
