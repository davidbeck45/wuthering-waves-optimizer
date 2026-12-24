// Saved teams that keep up by themselves (follow.ts, beta "followTeams"): what follows, what never does, the way back, and
// that nothing at all is written with the switch off.
import { effectScope, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSettingsStore } from "../../stores/settings";
import { isBetaOn, setBeta } from "../beta/useBeta";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { useConfirm } from "../../composables/useConfirm";
import { syncMyTeams, undoLastSync } from "../rankings/syncMyTeams";
import { contentHash } from "../syncNotice/teamOrigin";
import { syncState } from "../syncNotice/syncState";
import { teamStateOf } from "../syncNotice/teamState";
import { answerAsk, followable, followed, followNow, keepFollowing, movedText, SETTLE_MS, takenCareOf, toAskAbout, undoFollow } from "./follow";
import { HISTORY_KEY, KEEP_CHANGES, readHistory } from "./history";
import { holdOpenTeam } from "./openTeams";
import { oneAtATime } from "./runSync";
import { at, characterStore, fakeClient, held, nameOf, openBrowser, preparedFor, savedTeam, teamStore } from "./testAccount";

let mark = "New";
vi.mock("../rankings/importFromRankings", async (original) => ({
  ...(await original<typeof import("../rankings/importFromRankings")>()),
  prepareTracedTeam: vi.fn(async (traced: { key: string }) => preparedFor(traced.key, mark)),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
const byId = (id: string): any => teamStore().teams.find((t) => t.id === id);
const keyOf = (id: string): string => byId(id).actions[0].key;
const chars = (): any => characterStore().characters;
const all = (): string => JSON.stringify(Object.entries(localStorage).sort());
const move = (name: string, sequence: number): void => characterStore().$patch((s: any) => void (s.characters[name] = at(sequence)));
const refuse = (key: string): void => {
  const real = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
    if (k === key) throw new DOMException("full", "QuotaExceededError");
    real.call(this, k, v);
  });
};

beforeEach(() => {
  mark = "New";
  localStorage.clear();
  followed.value = null;
  for (const k of ["report", "undone", "undoRecord", "durations", "question", "syncError"] as const) syncState[k].value = null;
  openBrowser();
  setBeta("followTeams", true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("with the switch off", () => {
  it("nothing is ever written, asked or undone", async () => {
    setBeta("followTeams", false);
    teamStore().teams.push({ ...savedTeam("old", "t1") });
    await nextTick();
    move("Aemeath", 3);
    const before = all();
    const teams = JSON.stringify(teamStore().teams);
    vi.useFakeTimers();
    const stop = keepFollowing(fakeClient());
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 4);
    stop();
    vi.useRealTimers();
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    expect((await answerAsk(["old"], true, fakeClient())).done).toEqual([]);
    expect(JSON.stringify(teamStore().teams)).toBe(teams);
    expect(all()).toBe(before);
    expect(localStorage.getItem(HISTORY_KEY)).toBeNull();
  });

  it("turned off while a team is worked out: it is not written", async () => {
    move("Aemeath", 3);
    expect(await followNow({ client: fakeClient(() => setBeta("followTeams", false)) })).toEqual([]);
    expect(keyOf("a")).toBe("Old");
  });
});

describe("with the switch turned off in another tab", () => {
  const stored = (isEnabled: boolean): void => localStorage.setItem("settings", JSON.stringify({ labs: { "plus:followTeams": { isEnabled } } }));
  it("this one stops: before it starts, and right before it writes", async () => {
    stored(true);
    move("Aemeath", 3);
    expect(await followNow({ client: fakeClient(() => stored(false)) })).toEqual([]);
    expect([keyOf("a"), localStorage.getItem(HISTORY_KEY)]).toEqual(["Old", null]);
    expect(isBetaOn("followTeams"), "and the page says so").toBe(false);
    expect((useSettingsStore() as any).labs["plus:followTeams"].isEnabled, "this tab's next stored setting keeps it off").toBe(false);
    setBeta("followTeams", true);
    const client = fakeClient();
    expect(await followNow({ client })).toEqual([]);
    expect((await answerAsk(["a"], true, client)).done).toEqual([]);
    expect(client.solves).toBe(0);
    setBeta("followTeams", true); // on again, in this tab
    stored(true);
    expect(await followNow({ client })).toEqual(["a"]);
  });
});

describe("a team that is behind follows", () => {
  it("only that one, with its copy stored first, and the numbers log can tell it from a sync by hand", async () => {
    move("Aemeath", 3);
    expect(await followNow({ client: fakeClient() })).toEqual(["a"]);
    expect([keyOf("a"), keyOf("b")]).toEqual(["New", "Old"]);
    expect(teamStateOf(byId("a"), chars())).toBe("current");
    expect(byId("a").followedAt).toBe(byId("a").syncedAt);
    const rec = readHistory().teams.a!;
    expect(rec.changes).toMatchObject([{ cause: "Aemeath is S3 now", moved: "2 actions changed, rotation 20 s to 24 s" }]);
    expect(rec.before!.actions[0]!.key).toBe("Old");
    expect(rec.after).toBe(contentHash(byId("a")));
    expect(followed.value).toEqual({ ids: ["a"], causes: ["Aemeath is S3 now"], left: [] });
    // done: nothing is due any more
    expect(await followNow({ client: fakeClient() })).toEqual([]);
  });

  it("after an engine update too, and names the update", async () => {
    byId("b").wuwaCalcCommit = "e95d4e6";
    expect(await followNow({ client: fakeClient() })).toEqual(["b"]);
    expect(readHistory().teams.b!.changes[0]!.cause).toMatch(/^Team rankings' update/);
  });

  it("a team pinned to a build follows that build: another one opened in the calculator is none of its business", async () => {
    const pin = (sequence: number): void => characterStore().$patch((s: any) => void (s.characters.Aemeath = { ...at(1), activeBuildId: "try", builds: [{ id: "main", name: "Main", ...at(sequence) }, { id: "try", name: "S1 try" }] }));
    byId("a").buildIds = ["main", null, null];
    pin(6);
    const client = fakeClient();
    expect(await followNow({ client })).toEqual([]);
    expect(keyOf("a")).toBe("Old");
    // the build it plays moved, and so did a resonator of the other team: each is asked at its own builds
    pin(5);
    move("Chisa", 2);
    expect(await followNow({ client })).toEqual(["a", "b"]);
    expect(readHistory().teams.a!.changes[0]!.cause).toBe("Aemeath is S5 now");
    expect(client.runs.map((r) => [r.keys, r.account.entries.Aemeath.sequence])).toEqual([[["t1"], 5], [["t2"], 1]]);
    expect(teamStateOf(byId("a"), chars())).toBe("current");
  });

  it("a team whose rotation stays the same is stamped and not spoken of", async () => {
    mark = "Old";
    openBrowser([savedTeam("a", "t1", { ...writtenAs("t1", "Old") })]);
    setBeta("followTeams", true);
    move("Aemeath", 3);
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    expect(teamStateOf(byId("a"), chars())).toBe("current");
    expect([followed.value, localStorage.getItem(HISTORY_KEY)]).toEqual([null, null]);
  });

  it("never an edited one, the one open here, or one open in another tab", async () => {
    move("Aemeath", 3);
    move("Chisa", 1);
    byId("a").duration = 77;
    window.history.replaceState(null, "", "/teams?team=b");
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    window.history.replaceState(null, "", "/teams");
    vi.stubGlobal("navigator", { locks: { query: async () => ({ held: [{ name: "wt-team-open:b" }] }), request: async (_n: string, _o: unknown, run: (l: unknown) => unknown) => run({}) } });
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    vi.unstubAllGlobals();
    expect([keyOf("a"), keyOf("b")]).toEqual(["Old", "Old"]);
    // opened while it is worked out
    expect(await followNow({ client: fakeClient(() => window.history.replaceState(null, "", "/teams?team=b")) })).toEqual([]);
    expect(keyOf("b")).toBe("Old");
  });

  it("never while a sync by hand asks or runs, and stops for one", async () => {
    move("Aemeath", 3);
    syncState.syncing.value = true;
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    syncState.syncing.value = false;
    expect(await followNow({ client: fakeClient(() => syncState.stopFollowing.value!()) })).toEqual([]);
    const other = oneAtATime(() => new Promise((r) => setTimeout(r, 50)));
    expect(await followNow({ client: fakeClient() }), "another sync holds the lock").toEqual([]);
    await other;
    expect(keyOf("a")).toBe("Old");
  });
});

describe("when something goes wrong", () => {
  it("no room for the copy, no room for the teams: neither is written", async () => {
    for (const key of [HISTORY_KEY, "teamRotations"]) {
      openBrowser();
      localStorage.removeItem(HISTORY_KEY);
      setBeta("followTeams", true);
      move("Aemeath", 3);
      const before = JSON.stringify(teamStore().teams);
      refuse(key);
      expect(await followNow({ client: fakeClient() }), key).toEqual([]);
      expect(JSON.stringify(teamStore().teams), key).toBe(before);
      expect(readHistory().teams, key).toEqual({});
      vi.restoreAllMocks();
      expect(held()[0]!.actions[0]!.key, key).toBe("Old");
    }
  });

  it("no engine: nothing is written, and the next pass tries again", async () => {
    move("Aemeath", 3);
    const dead = { ...fakeClient(), solveMine: async () => { throw new Error("no worker"); } } as any;
    expect(await followNow({ client: dead })).toEqual([]);
    expect(keyOf("a")).toBe("Old");
    expect(await followNow({ client: fakeClient() })).toEqual(["a"]);
  });

  it("a team that does not come out is tried once per state, and left to the notice", async () => {
    move("Aemeath", 0);
    const none = { ...fakeClient(), solveMine: async (keys: string[]) => keys.map((teamKey) => ({ teamKey, best: null, reason: "noBuild" })) } as any;
    expect(await followNow({ client: none })).toEqual([]);
    expect(followable(teamStore().teams, chars(), readHistory())).toEqual([]);
    expect(takenCareOf(teamStore().teams, chars(), readHistory()).has("a")).toBe(false);
    move("Aemeath", 1);
    expect(followable(teamStore().teams, chars(), readHistory()).map((t) => t.id)).toEqual(["a"]);
  });

  it("a browser without room, or no engine: the notice speaks of the team until a pass gets through", async () => {
    move("Aemeath", 3);
    const taken = (): boolean => takenCareOf(teamStore().teams, chars(), readHistory()).has("a");
    expect(taken()).toBe(true);
    refuse(HISTORY_KEY);
    await followNow({ client: fakeClient() });
    expect(taken(), "full").toBe(false);
    vi.restoreAllMocks();
    await followNow({ client: { ...fakeClient(), teams: async () => { throw new Error("no worker"); } } as any });
    expect(taken(), "no engine").toBe(false);
    expect(await followNow({ client: fakeClient() })).toEqual(["a"]);
    move("Aemeath", 2);
    expect(taken(), "the next change").toBe(true);
    // another tab at it is no failure
    const other = oneAtATime(() => new Promise((r) => setTimeout(r, 30)));
    await followNow({ client: fakeClient() });
    await other;
    expect(taken(), "busy").toBe(true);
  });

  it("three the engine has no team of any more are tried once, not on every visit", async () => {
    move("Aemeath", 1);
    const without = fakeClient();
    without.teams = async () => [];
    expect(await followNow({ client: without })).toEqual([]);
    expect(followable(teamStore().teams, chars(), readHistory())).toEqual([]);
    expect(takenCareOf(teamStore().teams, chars(), readHistory()).has("a")).toBe(false);
  });

  it("deleted while it is worked out: the others are written, its record is not made", async () => {
    move("Aemeath", 3);
    move("Chisa", 1);
    expect(await followNow({ client: fakeClient((key) => void (key === "t2" && teamStore().$patch((s: any) => void (s.teams = s.teams.filter((t: any) => t.id !== "a"))))) })).toEqual(["b"]);
    expect(Object.keys(readHistory().teams)).toEqual(["b"]);
    expect(teamStore().teams.map((t) => t.id)).toEqual(["b"]);
  });

  it("a member no longer owned is still read, as the solver plays one without a weapon", async () => {
    characterStore().$patch((s: any) => void (s.characters.Aemeath = { ...at(6), weapon: null }));
    expect(await followNow({ client: fakeClient() })).toEqual(["a"]);
    expect(readHistory().teams.a!.changes[0]!.cause).toBe("Aemeath has no weapon now");
  });
});

describe("the way back", () => {
  it("undo puts the team back, and it stays so until a sync by hand", async () => {
    const before = JSON.parse(JSON.stringify(byId("a")));
    move("Aemeath", 3);
    await followNow({ client: fakeClient() });
    byId("a").buildIds = ["pinned since", null, null];
    expect(await undoFollow("a")).toBe("undone");
    expect(JSON.parse(JSON.stringify(byId("a")))).toEqual({ ...before, buildIds: ["pinned since", null, null], held: "undone" });
    expect(readHistory().teams.a).toMatchObject({ changes: [{}] });
    expect(readHistory().teams.a!.before).toBeUndefined();
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    move("Aemeath", 2);
    expect(await followNow({ client: fakeClient() })).toEqual([]);

    const run = syncMyTeams("mine", { client: fakeClient() });
    await vi.waitFor(() => expect(syncState.question.value).not.toBeNull());
    syncState.question.value!.answer(["a"]);
    await run;
    expect("held" in byId("a"), "a sync by hand lifts it").toBe(false);
    move("Aemeath", 1);
    mark = "Newer";
    expect(await followNow({ client: fakeClient() })).toEqual(["a"]);
  });

  it("the player's word goes with the team to another browser: put back or left out, it stays so there", async () => {
    move("Aemeath", 3);
    await followNow({ client: fakeClient() });
    await undoFollow("a");
    teamStore().$patch((s: any) => void s.teams.push(savedTeam("old", "t2", { wuwaCalcCommit: "e95d4e6" })));
    await answerAsk(["old"], false, fakeClient());
    // an account export is the stores' own text; the record of the changes stays behind
    const file = localStorage.getItem("teamRotations")!;
    localStorage.removeItem(HISTORY_KEY);
    openBrowser(JSON.parse(file).teams, false);
    setBeta("followTeams", true);
    move("Aemeath", 3);
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    expect([keyOf("a"), keyOf("old")]).toEqual(["Old", "Old"]);
    expect(toAskAbout(teamStore().teams, chars(), readHistory())).toEqual([]);
    expect(takenCareOf(teamStore().teams, chars(), readHistory()).has("a"), "nobody says it is behind").toBe(true);
  });

  it("Undo of a sync by hand stands too: those teams do not follow a moment later", async () => {
    move("Aemeath", 3);
    const run = syncMyTeams("mine", { client: fakeClient() });
    await vi.waitFor(() => expect(syncState.question.value).not.toBeNull());
    syncState.question.value!.answer(["a"]);
    await run;
    expect(keyOf("a")).toBe("New");
    const undo = undoLastSync();
    useConfirm().settle(true);
    await undo;
    expect(keyOf("a")).toBe("Old");
    expect(teamStateOf(byId("a"), chars())).toBe("behind-account");
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    expect(keyOf("a")).toBe("Old");
  });

  it("still undoes after a later pass that moved nothing, and keeps a name typed since", async () => {
    move("Aemeath", 3);
    await followNow({ client: fakeClient() });
    move("Aemeath", 2);
    expect(await followNow({ client: fakeClient() }), "the same rotation: stamped only").toEqual([]);
    expect(byId("a").accountStamp).toContain("Aemeath:2");
    byId("a").name = "My favourite";
    expect(await undoFollow("a")).toBe("undone");
    expect([keyOf("a"), byId("a").name]).toEqual(["Old", "My favourite"]);
  });

  it("after a slot move: the members stay where they stand, each with their own pin and their own actions", async () => {
    move("Aemeath", 3);
    await followNow({ client: fakeClient() });
    const s = teamStore() as any;
    ["pin A", "pin L", "pin M"].forEach((pin, slot) => s.setTeamCharacterBuild("a", slot, pin));
    s.$patch(() => {
      const t = byId("a");
      [t.characterIds, t.buildIds] = [["Lynae", "Aemeath", "Mornye"], ["pin L", "pin A", "pin M"]];
      t.actions = t.actions.map((x: any) => ({ ...x, slot: [1, 0, 2][x.slot] }));
    });
    expect(await undoFollow("a")).toBe("undone");
    expect([byId("a").characterIds, byId("a").buildIds]).toEqual([["Lynae", "Aemeath", "Mornye"], ["pin L", "pin A", "pin M"]]);
    expect(byId("a").actions).toMatchObject([{ key: "Old", slot: 1 }]); // the carry's, who stands second now
    expect(teamStateOf(byId("a"), chars()), "as it was read, not an edit").toBe("behind-account");
  });

  it("a name the player typed is theirs, also one that still ends like a written one: no pass and no undo replaces it", async () => {
    const typed = "Boss team, fast start (wuwa_calc)";
    byId("a").name = typed;
    move("Aemeath", 3);
    expect(await followNow({ client: fakeClient() })).toEqual(["a"]);
    expect(byId("a").name).toBe(typed);
    expect(await undoFollow("a")).toBe("undone");
    expect(byId("a").name).toBe(typed);
    // typed between the pass and its undo
    move("Chisa", 1);
    await followNow({ client: fakeClient() });
    expect(byId("b").name).toBe(nameOf("t2", "S6R5"));
    byId("b").name = "My main team, Cartethyia · Ciaccona + Chisa (wuwa_calc)";
    expect(await undoFollow("b")).toBe("undone");
    expect(byId("b").name).toBe("My main team, Cartethyia · Ciaccona + Chisa (wuwa_calc)");
    // and by hand
    const run = syncMyTeams("mine", { client: fakeClient() });
    await vi.waitFor(() => expect(syncState.question.value).not.toBeNull());
    syncState.question.value!.answer(["a"]);
    await run;
    expect(byId("a").name).toBe(typed);
    expect(syncState.report.value!.teams.find((t) => t.id === "a")!.newName, "the report does not say it was renamed").toBeNull();
  });

  it("a team changed since, or gone, is left as it is; a full browser undoes nothing", async () => {
    move("Aemeath", 3);
    await followNow({ client: fakeClient() });
    refuse(HISTORY_KEY);
    expect(await undoFollow("a")).toBe("full");
    expect(keyOf("a")).toBe("New");
    vi.restoreAllMocks();
    byId("a").duration = 5;
    expect(await undoFollow("a")).toBe("edited");
    expect(await undoFollow("nobody")).toBe("gone");
  });

  it("keeps the last five changes, and a copy of the newest only", async () => {
    for (let i = 0; i < KEEP_CHANGES + 2; i++) {
      mark = `Run ${i}`;
      move("Aemeath", i % 6);
      await followNow({ client: fakeClient() });
    }
    const rec = readHistory().teams.a!;
    expect(rec.changes).toHaveLength(KEEP_CHANGES);
    expect(rec.before!.actions[0]!.key).toBe(`Run ${KEEP_CHANGES}`);
  });
});

describe("teams from before the stamps, or from a file", () => {
  beforeEach(() => {
    openBrowser([savedTeam("old", "t1", { wuwaCalcCommit: "e95d4e6" })], false);
    setBeta("followTeams", true);
    teamStore().teams.push({ ...savedTeam("friend", "t2"), generatedAs: "x", wuwaCalcCommit: WUWA_CALC_COMMIT, fromFile: true });
  });

  it("are asked about once and never follow unasked", async () => {
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    expect(toAskAbout(teamStore().teams, chars(), readHistory()).map((t) => t.id)).toEqual(["old"]);
    await answerAsk(["old"], false, fakeClient());
    expect(toAskAbout(teamStore().teams, chars(), readHistory())).toEqual([]);
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    expect(takenCareOf(teamStore().teams, chars(), readHistory()).has("old"), "the notice speaks of it again").toBe(false);
  });

  it("a team with a stamp from the first day that fits no build of today is asked about, never rewritten unasked", async () => {
    openBrowser();
    setBeta("followTeams", true);
    byId("a").accountStamp = byId("a").accountStamp.replace(/^2\|/, "").replace("Aemeath:6", "Aemeath:4");
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    expect(toAskAbout(teamStore().teams, chars(), readHistory()).map((t) => t.id)).toEqual(["a"]);
  });

  it("a stock team or a row of another tier is asked about after an update: it is not the player's account", async () => {
    openBrowser([savedTeam("s6", "t1")]);
    setBeta("followTeams", true);
    delete byId("s6").accountStamp;
    move("Aemeath", 3);
    expect(toAskAbout(teamStore().teams, chars(), readHistory()), "today's engine: nothing to ask").toEqual([]);
    byId("s6").wuwaCalcCommit = "e95d4e6";
    expect(await followNow({ client: fakeClient() })).toEqual([]);
    expect(keyOf("s6")).toBe("Old");
    expect(toAskAbout(teamStore().teams, chars(), readHistory()).map((t) => t.id)).toEqual(["s6"]);
    expect((await answerAsk(["s6"], true, fakeClient())).done).toEqual(["s6"]);
  });

  it("yes brings them up to date and they follow from then on", async () => {
    expect((await answerAsk(["old"], true, fakeClient())).done).toEqual(["old"]);
    expect(teamStateOf(byId("old"), chars())).toBe("current");
    move("Aemeath", 3);
    mark = "Newer";
    expect(await followNow({ client: fakeClient() })).toEqual(["old"]);
  });
});

describe("when it works", () => {
  it("five seconds after the last change of the account, not after an echo swap, and only in view", async () => {
    vi.useFakeTimers();
    const client = fakeClient();
    const stop = keepFollowing(client);
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2);
    expect(client.solves).toBe(0);
    characterStore().$patch((s: any) => void (s.characters.Aemeath.echoes = { 0: { echoId: "e1" } }));
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2);
    expect(client.solves, "an echo swap").toBe(0);
    move("Aemeath", 3);
    await vi.advanceTimersByTimeAsync(SETTLE_MS - 1000);
    move("Aemeath", 4);
    await vi.advanceTimersByTimeAsync(SETTLE_MS - 1000);
    expect(client.solves, "still changing").toBe(0);
    const view = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2);
    expect(client.solves, "out of view").toBe(0);
    view.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(2000);
    expect(client.solves).toBe(1);
    stop();
  });

  it("a team left out because it was open has its turn once it is closed", async () => {
    vi.useFakeTimers();
    const client = fakeClient();
    let open = ["wt-team-open:a"];
    vi.stubGlobal("navigator", { locks: { query: async () => ({ held: open.map((name) => ({ name })) }), request: async (_n: string, _o: unknown, run: (l: unknown) => unknown) => run({}) } });
    const stop = keepFollowing(client);
    move("Aemeath", 3);
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 4);
    expect(client.solves, "open in another tab").toBe(0);
    open = [];
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2);
    expect(keyOf("a")).toBe("New");
    const solves = client.solves;
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 4);
    expect(client.solves, "done: no more passes").toBe(solves);
    stop();
    vi.unstubAllGlobals();
  });

  it("an open team's lock goes with the page, also one the browser keeps for Back", () => {
    const held = new Set<string>();
    vi.stubGlobal("navigator", { locks: { request: (name: string, _o: unknown, run: () => Promise<void>) => (held.add(name), run().then(() => void held.delete(name))) } });
    const scope = effectScope();
    scope.run(() => holdOpenTeam(ref<string | null>("a")));
    expect([...held]).toEqual(["wt-team-open:a"]);
    window.dispatchEvent(new Event("pagehide"));
    return nextTick().then(() => {
      expect([...held]).toEqual([]);
      window.dispatchEvent(new Event("pageshow"));
      expect([...held]).toEqual(["wt-team-open:a"]);
      scope.stop();
      vi.unstubAllGlobals();
    });
  });

  it("a change made while a sync asks or runs has its turn afterwards", async () => {
    vi.useFakeTimers();
    const client = fakeClient();
    const stop = keepFollowing(client);
    syncState.question.value = { teams: [], own: 0, spread: "", answer: () => {} };
    move("Aemeath", 3);
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 3);
    expect(client.solves).toBe(0);
    syncState.question.value = null;
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2);
    expect(client.solves).toBe(1);
    stop();
  });

  it("says what moved in words", () => {
    const row = { deltas: [{}], durationDelta: null, enemyDeltas: [{}] } as any;
    expect(movedText(row)).toBe("1 action changed, enemy settings changed");
    expect(movedText({ deltas: [], durationDelta: { from: null, to: 24 }, enemyDeltas: [] } as any)).toBe("rotation time set to 24 s");
  });
});

/** a team already as the run writes it */
function writtenAs(key: "t1" | "t2", as: string): any {
  const p = preparedFor(key, as);
  return { name: p.teamName, actions: p.actions.map((a, i) => ({ ...a, id: `i${i}` })), duration: p.duration, enemyConfig: { ...p.enemyConfig }, handoffs: p.handoffs, description: p.description };
}
