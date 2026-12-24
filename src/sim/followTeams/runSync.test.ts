// Bringing saved teams up to date from any page (runSync.ts, rankings/syncMyTeams.ts), under every failure that could cost
// a player a team: deleted or edited meanwhile, another tab, an account change, a full browser, no engine, a second sync.
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SYNC_UNDO_KEY } from "../rankings/syncUndo";
import { syncMyTeams, undoLastSync } from "../rankings/syncMyTeams";
import { useConfirm } from "../../composables/useConfirm";
import { syncState } from "../syncNotice/syncState";
import { teamStateOf } from "../syncNotice/teamState";
import { commitStaged, oneAtATime, stageTeams, SyncBusy } from "./runSync";
import { at, characterStore, fakeClient, held, openBrowser, preparedFor, savedTeam, teamStore } from "./testAccount";

vi.mock("../rankings/importFromRankings", async (original) => ({
  ...(await original<typeof import("../rankings/importFromRankings")>()),
  prepareTracedTeam: vi.fn(async (traced: { key: string }) => preparedFor(traced.key, "New")),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
const byId = (id: string): any => teamStore().teams.find((t) => t.id === id);
const keysOf = (id: string): string[] => byId(id).actions.map((a: any) => a.key);
const refuse = (keys: string[]): void => {
  const real = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
    if (keys.some((x) => k.startsWith(x))) throw new DOMException("full", "QuotaExceededError");
    real.call(this, k, v);
  });
};
const reset = (): void => {
  for (const k of ["report", "undone", "undoRecord", "durations", "question", "syncError"] as const) syncState[k].value = null;
};
/** press the question's button with the ticks it opened with */
const agree = async (ids?: string[]): Promise<void> => {
  await vi.waitFor(() => expect(syncState.question.value).not.toBeNull());
  const q = syncState.question.value!;
  q.answer(ids ?? q.teams.filter((t) => !t.edited).map((t) => t.id));
};

beforeEach(() => {
  localStorage.clear();
  reset();
  openBrowser();
});
afterEach(() => vi.restoreAllMocks());

describe("a sync from any page", () => {
  it("rewrites the teams asked for in place, stamps them, and touches nothing else", async () => {
    characterStore().characters.Aemeath = at(5);
    const b = JSON.stringify(byId("b"));
    byId("a").buildIds = ["pin", null, null];
    const report = await commitStaged(await stageTeams({ ids: ["a"], client: fakeClient() }));
    expect(report).toMatchObject({ updated: 1, failed: 0, subs: "mine" });
    expect(keysOf("a")).toEqual(["New"]);
    expect(byId("a").buildIds).toEqual(["pin", null, null]);
    expect(teamStateOf(byId("a"), characterStore().characters)).toBe("current");
    expect(JSON.stringify(byId("b"))).toBe(b);
    await nextTick();
    expect(held().find((t) => t.id === "a")!.actions[0]!.key).toBe("New");
  });

  it("writes nothing until every team is worked out: closing the tab in the middle costs nothing", async () => {
    const seen: string[][] = [];
    await stageTeams({ ids: ["a", "b"], client: fakeClient(() => void seen.push([...keysOf("a"), ...keysOf("b")])) });
    expect(seen).toEqual([["Old", "Old"], ["Old", "Old"]]);
    expect(held().map((t) => t.actions[0]!.key)).toEqual(["Old", "Old"]);
  });

  it("leaves a team deleted, edited here, edited in another tab or whose member moved meanwhile, and says why", async () => {
    for (const [what, act] of Object.entries<() => void>({
      "deleted while": () => void teamStore().$patch((s: any) => void (s.teams = s.teams.filter((t: any) => t.id !== "a"))),
      "changed while": () => void teamStore().$patch(() => void (byId("a").duration = 99)),
      "changed  while": () => localStorage.setItem("teamRotations", JSON.stringify({ teams: teamStore().teams.map((t) => (t.id === "a" ? { ...t, duration: 98 } : t)) })),
      "resonators changed": () => void (characterStore().characters.Aemeath = at(4)),
    })) {
      openBrowser();
      const staged = await stageTeams({ ids: ["a", "b"], client: fakeClient() });
      act();
      const report = await commitStaged(staged);
      expect(report.teams.find((t) => t.id === "a")!.reason).toContain(what.replace("  ", " "));
      expect(report).toMatchObject({ updated: 1, failed: 1 });
      expect(byId("a") ? keysOf("a") : ["Old"], what).toEqual(["Old"]);
      expect(keysOf("b")).toEqual(["New"]);
    }
  });

  it("an engine that does not start, or a stop in the middle, writes nothing", async () => {
    const dead = { ...fakeClient(), teams: async () => { throw new Error("The engine did not start"); } } as any;
    await expect(stageTeams({ ids: ["a"], client: dead })).rejects.toThrow("did not start");
    const stop = new AbortController();
    await expect(stageTeams({ ids: ["a", "b"], signal: stop.signal, client: fakeClient(() => stop.abort()) })).rejects.toThrow();
    expect([...keysOf("a"), ...keysOf("b")]).toEqual(["Old", "Old"]);
  });

  it("a browser that refuses the teams gets them back as they were", async () => {
    const before = JSON.stringify(teamStore().teams);
    const staged = await stageTeams({ ids: ["a", "b"], client: fakeClient() });
    refuse(["teamRotations"]);
    await expect(commitStaged(staged)).rejects.toThrow("storage is full");
    expect(JSON.stringify(teamStore().teams)).toBe(before);
  });

  it("a member the account has no weapon for is still read, and the team is stamped with it", async () => {
    characterStore().characters.Mornye = { ...at(0), weapon: null };
    await commitStaged(await stageTeams({ ids: ["a"], client: fakeClient() }));
    expect(byId("a").accountStamp).toContain("Mornye:-");
  });
});

describe("one sync at a time", () => {
  it("refuses a second one here, and in another tab where the browser has locks", async () => {
    let end = (): void => {};
    const first = oneAtATime(() => new Promise<void>((r) => (end = r)));
    await expect(oneAtATime(async () => 1)).rejects.toBeInstanceOf(SyncBusy);
    end();
    await first;
    await expect(oneAtATime(async () => 1)).resolves.toBe(1);
    vi.stubGlobal("navigator", { locks: { request: async (_n: string, _o: unknown, run: (l: unknown) => unknown) => run(null) } });
    await expect(oneAtATime(async () => 1)).rejects.toBeInstanceOf(SyncBusy);
    vi.unstubAllGlobals();
  });
});

describe("Sync my teams: the question, the outcome and Undo", () => {
  it("an edited team stands unticked, is not rewritten, and the report says why", async () => {
    byId("b").duration = 42;
    const run = syncMyTeams("mine", { client: fakeClient() });
    await vi.waitFor(() => expect(syncState.question.value?.teams.map((t) => [t.id, t.edited])).toEqual([["a", false], ["b", true]]));
    await agree();
    expect(await run).toBe(true);
    expect([keysOf("a"), keysOf("b"), byId("b").duration]).toEqual([["New"], ["Old"], 42]);
    expect(syncState.report.value!.teams.find((t) => t.id === "b")).toMatchObject({ status: "skipped", reason: expect.stringContaining("edited by you") });
  });

  it("no writes nothing; Undo puts the teams back", async () => {
    const before = JSON.parse(JSON.stringify(teamStore().teams));
    const no = syncMyTeams("mine", { client: fakeClient() });
    await vi.waitFor(() => expect(syncState.question.value).not.toBeNull());
    syncState.question.value!.answer(null);
    expect(await no).toBe(false);
    expect(localStorage.getItem(SYNC_UNDO_KEY)).toBeNull();

    const yes = syncMyTeams("mine", { client: fakeClient() });
    await agree();
    await yes;
    expect(keysOf("a")).toEqual(["New"]);
    const undo = undoLastSync();
    useConfirm().settle(true);
    await undo;
    expect(JSON.parse(JSON.stringify(teamStore().teams))).toEqual(before);
    expect(syncState.undone.value).toMatchObject({ restored: 2, kept: [] });
  });

  it("no room for the Undo: nothing is synced", async () => {
    refuse([SYNC_UNDO_KEY]);
    const run = syncMyTeams("mine", { client: fakeClient() });
    await agree();
    expect(await run).toBe(false);
    expect(syncState.syncError.value).toContain("Nothing was synced");
    expect([...keysOf("a"), ...keysOf("b")]).toEqual(["Old", "Old"]);
  });

  it("the player's own teams are never offered", async () => {
    openBrowser([savedTeam("a", "t1")]);
    teamStore().teams.push(savedTeam("own", "t2", { name: "Mine" }));
    const run = syncMyTeams("mine", { client: fakeClient() });
    await vi.waitFor(() => expect(syncState.question.value).toMatchObject({ own: 1, teams: [{ id: "a" }] }));
    await agree();
    await run;
    expect(keysOf("own")).toEqual(["Old"]);
  });
});
