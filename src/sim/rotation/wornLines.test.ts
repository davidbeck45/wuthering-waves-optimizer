// The cue card's side: the run is on the gear worn, a quiet line where wuwa_calc has no such build, and a change of a
// main stat alone (no substat, no sequence) runs the team again (batch 36).
import { beforeEach, describe, expect, it } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import runFixture from "../engine/__fixtures__/runLite.json";
import type { RileyClient } from "../engine/rileyClient";
import type { MineSolve, RileyAccount, RunLite } from "../engine/rileyRun";
import { wornOffLines, wornOffNote } from "../engine/wornWords";
import type { WornOff } from "../engine/wornPicks";
import RotationHeader from "./RotationHeader.vue";
import { useRotationRun } from "./useRotationRun";

const run = runFixture as unknown as RunLite;
const none: WornOff[] = [{ what: "echoes", worn: "no echoes", counted: "Havoc Eclipse" }];
const main: WornOff[] = [{ what: "mainEcho", worn: "Hecate as main echo", counted: "Hyvatia as main echo" }];

describe("the words", () => {
  it("name the set as the game does, a line per member, a note for a list's row", () => {
    expect(wornOffLines([{ appKey: "Mornye", off: none }, { appKey: "Lynae", off: [] }, { appKey: "Iuno" }])).toEqual([{ appKey: "Mornye", text: "Mornye wears no echoes: counted with Sun-sinking Eclipse and standard substats." }]);
    expect(wornOffNote([{ appKey: "Mornye", off: none }, { appKey: "Lynae", off: main }])).toBe(" (nearest gear on wuwa_calc's lists for Lynae; Mornye wears none)");
    expect(wornOffNote([{ appKey: "Mornye", off: [{ what: "substats", worn: "no substats", counted: "standard substats" }] }])).toBe(" (standard substats for Mornye)");
    expect(wornOffNote([{ appKey: "Mornye", off: [] }])).toBe("");
    expect(wornOffNote(undefined)).toBe("");
  });
});

describe("the header", () => {
  beforeEach(() => setActivePinia(createPinia()));
  const props = { run, hues: new Map<string, string>(), variants: [], teamKey: run.teamKey, exactRow: false };
  it("says it under the member, and not under one who is not set up", () => {
    const owned = { ...run, members: run.members.map((m, i) => ({ ...m, owned: i !== 0 })) } as RunLite;
    const page = mount(RotationHeader, { props: { ...props, run: owned, subs: "mine", off: [none, main, []] } });
    expect(page.findAll("[data-test-rotation-off]").map((x) => x.text())).toEqual([`Counted with Hyvatia as main echo: wuwa_calc has no ${owned.members[1]!.name} build with Hecate as main echo.`]);
    expect(page.text()).toContain("on the echoes you wear");
  });
  it("claims no worn echoes for another spread or a Team rankings row", () => {
    for (const over of [{ subs: "standard" as const }, { subs: "mine" as const, exactRow: true }]) expect(mount(RotationHeader, { props: { ...props, ...over } }).text()).not.toContain("on the echoes you wear.");
  });
});

describe("the run", () => {
  it("runs again when only the worn gear changed", async () => {
    const asked: string[] = [];
    const client = {
      commit: "test",
      teams: async () => [],
      blocked: async () => [],
      teamKeysFor: async () => ["t1"],
      solveMine: async () => [{ teamKey: "t1", names: [], appKeys: [], status: "ok", fieldable: true, best: { rowKey: "t1-x", picks: ["solver"], total: 2, bySlot: {}, seconds: 1, members: [] } }] as unknown as MineSolve[],
      wornOf: async (s: MineSolve[], o: { account: RileyAccount }) => s.map((x) => ({ ...x, worn: { ...x.best!, picks: [o.account.gearKey], total: 1, off: [main] } })),
      tracedRun: async (_k: string, picks: string[]) => (asked.push(picks[0]!), { ...run, total: 1 }),
    } as unknown as RileyClient;
    const account = ref<RileyAccount>({ key: "k", buildsKey: "b", entries: {}, builds: [], gear: {}, gearKey: "one" });
    const scope = effectScope();
    const page = scope.run(() => useRotationRun(ref({ kind: "chars", chars: ["Mornye", "Lynae", "Iuno"] } as const), ref("mine" as const), account, client))!;
    const settle = async (n: number): Promise<void> => {
      for (let i = 0; i < 100 && (asked.length < n || page.phase.value !== "ready"); i++) await new Promise((r) => setTimeout(r, 5));
      await nextTick();
    };
    await settle(1);
    expect(page.off.value).toEqual([main]);
    account.value = { ...account.value, gearKey: "two" };
    await settle(2);
    expect(asked).toEqual(["one", "two"]);
    scope.stop();
  });
});
