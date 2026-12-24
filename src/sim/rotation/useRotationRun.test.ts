// Wuthering Tools+: /rotation runs a team the player saved at the builds it pins — the figure Teams and /energy show
// for it — and every other team at the active builds (2026-11-09 hunt 2, item 2: "Your teams" read 367,567 for a team
// whose pins run 362,854). The loader over a fake client; no engine.
import { wornAsSolved } from "../engine/__fixtures__/wornAsSolved";
import { describe, expect, it } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import type { RileyClient } from "../engine/rileyClient";
import type { MineSolve, RileyAccount, RileyPick, RunLite } from "../engine/rileyRun";
import type { RotationTarget } from "./hash";
import { useRotationRun } from "./useRotationRun";
import { warningLine } from "../engine/rileyRun";

const base: RileyAccount = { key: "k", buildsKey: "active", builds: [], entries: {} };
const pins: RileyAccount = { key: "k", buildsKey: "pins", builds: [], entries: {} };
const members = ["Aemeath", "Mornye", "Lynae"];
const pick: RileyPick = { weapon: 0, echo: 0, mainstat: 0, sequence: 0, refine: 1, matrix: false, highSubs: false, mySubs: true };

function fakeClient() {
  const asked: Array<[string, string]> = [];
  const total = (a: RileyAccount | null | undefined): number => (a?.buildsKey === "pins" ? 362_854 : 367_567);
  const client = {
    commit: "test",
    teams: async () => [{ key: "t269", members: members.map((n) => ({ name: n, appKey: n, mainDps: n === "Aemeath" })) }],
    blocked: async () => [],
    teamKeysFor: async (ids: Array<string | null>) => (ids.filter(Boolean).slice().sort().join() === members.slice().sort().join() ? ["t269"] : []),
    wornOf: wornAsSolved,
    solveMine: async (keys: string[], o: { account?: RileyAccount | null } = {}) => {
      asked.push(["solve", o.account?.buildsKey ?? "-"]);
      return keys.map((teamKey) => ({ teamKey, names: members, appKeys: members, status: "ok", fieldable: true, best: { rowKey: `${teamKey}-x`, picks: [pick, pick, pick], total: total(o.account), bySlot: {}, seconds: 25, members: [] } }) as unknown as MineSolve);
    },
    tracedRun: async (teamKey: string, _picks: RileyPick[] | null, o: { account?: RileyAccount | null } = {}) => {
      asked.push(["trace", o.account?.buildsKey ?? "-"]);
      return { teamKey, total: total(o.account), members: [] } as unknown as RunLite;
    },
  } as unknown as RileyClient;
  return { client, asked };
}

/** the page's loader on `target`, with the saved team's own account where `saved` */
async function open(target: RotationTarget, saved: boolean, withAccounts = true) {
  const { client, asked } = fakeClient();
  const key = ref(saved ? "k.pins" : "");
  const accounts = { ofComposition: (ids: ReadonlyArray<string | null | undefined>) => (saved && ids.length === 3 ? pins : base), key };
  let run!: ReturnType<typeof useRotationRun>;
  const wrapper = mount(defineComponent({ setup: () => ((run = useRotationRun(ref(target), ref("mine" as const), ref(base), client, withAccounts ? accounts : null)), () => h("div")) }));
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 50 && run.phase.value !== "ready" && run.phase.value !== "error"; i++) await new Promise((r) => setTimeout(r, 2));
    await nextTick();
  };
  await settle();
  return { run, asked, key, settle, wrapper };
}

describe("/rotation on a team the player saved", () => {
  it("solves and traces it at the builds the team pins", async () => {
    const { run, asked } = await open({ kind: "chars", chars: ["Aemeath", "Mornye", "Lynae"] }, true);
    expect(run.phase.value).toBe("ready");
    expect(asked).toEqual([["solve", "pins"], ["trace", "pins"]]);
    expect((run.run.value as unknown as { total: number }).total).toBe(362_854);
    // his team key names the same three: the same account
    const byKey = await open({ kind: "team", teamKey: "t269", rowKey: null, picks: null }, true);
    expect(byKey.asked).toEqual([["solve", "pins"], ["trace", "pins"]]);
  });

  it("keeps the active builds for a team nobody saved, and for a caller with no saved teams to read", async () => {
    const unsaved = await open({ kind: "chars", chars: ["Aemeath", "Mornye", "Lynae"] }, false);
    expect(unsaved.asked).toEqual([["solve", "active"], ["trace", "active"]]);
    expect((unsaved.run.run.value as unknown as { total: number }).total).toBe(367_567);
    const plain = await open({ kind: "chars", chars: ["Aemeath", "Mornye", "Lynae"] }, true, false);
    expect(plain.asked).toEqual([["solve", "active"], ["trace", "active"]]);
  });

  it("leaves a Team rankings row with its own picks at the account Team rankings showed it at", async () => {
    const row = await open({ kind: "team", teamKey: "t269", rowKey: "t269-0.0.0.s0.r1", picks: [pick, pick, pick] }, true);
    expect(row.asked).toEqual([["solve", "active"], ["trace", "active"]]);
  });

  it("asks for the saved team the link names, where one trio is saved twice", async () => {
    const { client } = fakeClient();
    const asked: Array<string | null | undefined> = [];
    const accounts = { ofComposition: (_: unknown, id?: string | null) => (asked.push(id), id === "second" ? pins : base), key: ref("") };
    for (const target of [{ kind: "chars", chars: members, saved: "second" }, { kind: "team", teamKey: "t269", rowKey: null, picks: null, saved: "second" }] as RotationTarget[]) {
      let run!: ReturnType<typeof useRotationRun>;
      mount(defineComponent({ setup: () => ((run = useRotationRun(ref(target), ref("mine" as const), ref(base), client, accounts)), () => h("div")) }));
      for (let i = 0; i < 50 && run.phase.value !== "ready" && run.phase.value !== "error"; i++) await new Promise((r) => setTimeout(r, 2));
      expect((run.run.value as unknown as { total: number }).total).toBe(362_854);
    }
    expect(asked).toEqual(["second", "second"]);
  });

  it("runs again when a saved team's account moves (a pin changed, a pinned build's echoes did)", async () => {
    const { asked, key, settle, run } = await open({ kind: "chars", chars: ["Aemeath", "Mornye", "Lynae"] }, true);
    asked.length = 0;
    key.value = "k.pins2";
    await nextTick();
    await settle();
    expect(run.phase.value).toBe("ready");
    expect(asked).toEqual([["solve", "pins"], ["trace", "pins"]]);
  });
});

describe("/rotation on a link from before one of Riley's updates", () => {
  // his team keys are positions in his list: after his 2026-11-22 update the old t279 (Aemeath · Lupa + Lynae, the
  // "Continue" card production had written) named Aemeath · Verina + Lupa, and the card opened that team
  it("reads a key with its members beside it as those members when the key names another team now", async () => {
    const { client } = fakeClient();
    const traced: string[] = [];
    const moved = {
      ...client,
      teams: async () => [
        { key: "t269", members: members.map((n) => ({ name: n, appKey: n, mainDps: n === "Aemeath" })) },
        { key: "t279", members: ["Aemeath", "Verina", "Lupa"].map((n) => ({ name: n, appKey: n, mainDps: n === "Aemeath" })) },
      ],
      tracedRun: async (teamKey: string) => (traced.push(teamKey), { teamKey, total: 1, members: [] } as unknown as RunLite),
    } as unknown as RileyClient;
    let run!: ReturnType<typeof useRotationRun>;
    const target: RotationTarget = { kind: "team", teamKey: "t279", rowKey: null, picks: null, members: ["Lynae", "Aemeath", "Mornye"] };
    mount(defineComponent({ setup: () => ((run = useRotationRun(ref(target), ref("mine" as const), ref(base), moved)), () => h("div")) }));
    for (let i = 0; i < 50 && run.phase.value !== "ready" && run.phase.value !== "error"; i++) await new Promise((r) => setTimeout(r, 2));
    expect(run.phase.value).toBe("ready");
    expect(traced).toEqual(["t269"]);
    expect(run.notice.value).toContain("is another team now");
    // the same key with the members it still holds runs as before, with no notice
    traced.length = 0;
    const same: RotationTarget = { kind: "team", teamKey: "t279", rowKey: null, picks: null, members: ["Lupa", "Verina", "Aemeath"] };
    let run2!: ReturnType<typeof useRotationRun>;
    mount(defineComponent({ setup: () => ((run2 = useRotationRun(ref(same), ref("mine" as const), ref(base), moved)), () => h("div")) }));
    for (let i = 0; i < 50 && run2.phase.value !== "ready" && run2.phase.value !== "error"; i++) await new Promise((r) => setTimeout(r, 2));
    expect(traced).toEqual(["t279"]);
    expect(run2.notice.value).toBeNull();
  });

  // batch 26: Riley's 2aeccb8 renumbered 27 loadouts' main-stat builds (his 20c7af0 appends ER 3-costs last, his kit
  // edits took ER out of their lists), so a row key's index 11 that named "CD Spectro Spectro" names "CR ER ER" now
  it("runs a row made on another wuwa_calc commit as the team's best row, and says why", async () => {
    const stalePick: RileyPick = { ...pick, mainstat: 11 };
    const runWith = async (target: RotationTarget) => {
      const { client } = fakeClient();
      const traced: Array<RileyPick[] | null> = [];
      const c = { ...client, tracedRun: async (teamKey: string, p: RileyPick[] | null) => (traced.push(p), { teamKey, total: 1, members: [] } as unknown as RunLite) } as unknown as RileyClient;
      let run!: ReturnType<typeof useRotationRun>;
      mount(defineComponent({ setup: () => ((run = useRotationRun(ref(target), ref("mine" as const), ref(base), c)), () => h("div")) }));
      for (let i = 0; i < 50 && run.phase.value !== "ready" && run.phase.value !== "error"; i++) await new Promise((r) => setTimeout(r, 2));
      return { run, traced };
    };
    const row = { kind: "team" as const, teamKey: "t269", rowKey: "t269-0.0.11.s0.r1-0.0.11.s0.r1-0.0.11.s0.r1", picks: [stalePick, stalePick, stalePick], members };
    // made on another commit: the best row's picks, with a notice that says so
    const old = await runWith({ ...row, engine: "c89fa3c" });
    expect(old.run.phase.value).toBe("ready");
    expect(old.traced).toEqual([[pick, pick, pick]]);
    expect(old.run.notice.value).toContain("made before wuwa_calc's last update");
    // it is the team at the account, not the row: the page says "on the echoes you wear", not "as in the row you opened"
    expect(old.run.exactRow.value).toBe(false);
    expect(old.run.off.value).toHaveLength(3);
    // made on this commit ("test" is the fake client's): the row's own picks, no notice
    const now = await runWith({ ...row, engine: "test" });
    expect(now.traced).toEqual([[stalePick, stalePick, stalePick]]);
    expect(now.run.notice.value).toBeNull();
    expect(now.run.exactRow.value).toBe(true);
    // no mark (a link from before batch 26): nothing tells, so it runs as written
    const unmarked = await runWith({ ...row, engine: null });
    expect(unmarked.traced).toEqual([[stalePick, stalePick, stalePick]]);
    expect(unmarked.run.notice.value).toBeNull();
  });

  // batch 36's check: such a link fell back to the solver's own pick under "as in the Team rankings row you opened", on
  // the active builds, where the same team on Teams and Energy check reads the gear worn at the builds it pins
  it("runs a row whose picks no longer fit as the team at the account: the gear worn, a saved team's own builds", async () => {
    const { client } = fakeClient();
    const gone: RileyPick = { ...pick, mainstat: 99 };
    const worn: RileyPick = { ...pick, echo: 7 };
    const traced: Array<[RileyPick[] | null, string]> = [];
    const c = {
      ...client,
      wornOf: async (s: MineSolve[]) => (await wornAsSolved(s)).map((x) => ({ ...x, worn: { ...x.worn!, picks: [worn, worn, worn], off: [[], [], []] } })),
      tracedRun: async (teamKey: string, p: RileyPick[] | null, o: { account: RileyAccount }) => {
        if (p?.[0]?.mainstat === 99) throw Object.assign(new Error("these picks no longer fit"), { reason: "stalePicks" });
        traced.push([p, o.account.buildsKey]);
        return { teamKey, total: 1, members: [] } as unknown as RunLite;
      },
    } as unknown as RileyClient;
    const target: RotationTarget = { kind: "team", teamKey: "t269", rowKey: "t269-x", picks: [gone, gone, gone], members, engine: "test" };
    let run!: ReturnType<typeof useRotationRun>;
    mount(defineComponent({ setup: () => ((run = useRotationRun(ref(target), ref("mine" as const), ref(base), c, { ofComposition: () => pins, key: ref("") })), () => h("div")) }));
    for (let i = 0; i < 50 && run.phase.value !== "ready" && run.phase.value !== "error"; i++) await new Promise((r) => setTimeout(r, 2));
    expect(run.phase.value).toBe("ready");
    expect(traced).toEqual([[[worn, worn, worn], "pins"]]);
    expect(run.exactRow.value).toBe(false);
    expect(run.notice.value).toContain("no longer fits");
  });

  // a dead link read "wuwa_calc 64ab416 has no team t9999 — team keys move with his updates"
  it("says what is wrong with a dead link in the player's words: no commit, no key, no em dash, no pronoun", async () => {
    const dead: RotationTarget[] = [{ kind: "team", teamKey: "t9999", rowKey: null, picks: null }, { kind: "code", code: "garbage" }, { kind: "code", code: "bP6aLXA_DWxAO6j7N3SU3NoDaOgx-kZ2" }];
    for (const target of dead) {
      const { run } = await open(target, false);
      expect(run.phase.value).toBe("error");
      expect(run.problem.value!.message).not.toMatch(/—|\bhis\b|\btest\b|t9999|team key/);
    }
  });

  it("has wuwa_calc's warning on the traced run as the pages' line, and nothing for a run without one", async () => {
    const said = "Shorekeeper on 43311 HP ER ER hp hp cannot fill their Energy bar using 5 ER rolls.";
    const floor = { member: "Shorekeeper", minEr: 240, bar: 190.6 };
    const { client } = fakeClient();
    const warned = { ...client, tracedRun: async (teamKey: string) => ({ teamKey, total: 1, members: [], warning: said, warningFloor: floor }) as unknown as RunLite } as unknown as RileyClient;
    let run!: ReturnType<typeof useRotationRun>;
    mount(defineComponent({ setup: () => ((run = useRotationRun(ref({ kind: "chars", chars: members } as RotationTarget), ref("mine" as const), ref(base), warned)), () => h("div")) }));
    for (let i = 0; i < 50 && run.phase.value !== "ready" && run.phase.value !== "error"; i++) await new Promise((r) => setTimeout(r, 2));
    expect(run.warning.value).toBe(warningLine(said, floor));
    const plain = await open({ kind: "chars", chars: members }, false);
    expect(plain.run.warning.value).toBeNull();
  });
});
