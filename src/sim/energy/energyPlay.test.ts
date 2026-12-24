// Wuthering Tools+ batch 8: "Teams I play". A played team counts for the Energy Regen needs as a saved team does, and
// `needsEpoch` moves when the played list or one of its measurements changes, and at no other time (each move makes the
// Echo Lab read every echo again). The page's shared state over the fake client of useEnergyNeeds.test.ts.
import { wornAsSolved } from "../engine/__fixtures__/wornAsSolved";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed, nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";
import runFixture from "../engine/__fixtures__/runLite.json";
import type { MineSolve, RileyAccount, RunLite } from "../engine/rileyRun";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { captureAccount } from "../backup/backupFile";
import { restorePlusKeys } from "../backup/plusRestore";
import { STORAGE_RULES } from "../storage/deleteAccount";
import { countsFor, encodePlayTeams, isPlayed, isPlayedWhole, loadPlayTeams, parsePlayTeams, PLAY_TEAMS_KEY, playTeamsFor, savePlayTeams, withoutPlayed, withPlayed } from "./energyPlay";

const engine = vi.hoisted(() => ({ asked: 0 }));
const IDS = ["Shorekeeper", "Lynae", "Iuno"];
const base: RileyAccount = { key: "k", buildsKey: "active", builds: [], entries: {} };

vi.mock("../engine/rileyClient", () => {
  const client = {
    commit: "test",
    teamKeysFor: async () => ["t404"],
    wornOf: wornAsSolved,
    solveMine: async (keys: string[]) => {
      engine.asked += 1;
      return keys.map((teamKey) => ({ teamKey, names: IDS, appKeys: IDS, status: "ok", fieldable: true, best: { rowKey: `${teamKey}-x`, picks: [], total: 367_567, bySlot: {}, seconds: 25, members: [] } }) as unknown as MineSolve);
    },
    tracedRun: async () => runFixture as unknown as RunLite,
    clear: () => undefined,
  };
  return { rileyClient: () => client, createRileyClient: () => client };
});
vi.mock("../engine/useRileyAccount", () => ({
  useRileyTeamAccounts: () => {
    const b = computed(() => base);
    return { base: b, ofTeam: () => base, ofComposition: () => base, key: computed(() => "") };
  },
}));

async function needsOf() {
  vi.resetModules();
  const { useEnergyNeeds } = await import("./useEnergyNeeds");
  return useEnergyNeeds();
}
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  await nextTick();
};

describe("the played-teams store", () => {
  it("reads back what it wrote, and drops what it cannot read", () => {
    const list = withPlayed([], ["Iuno", "Lynae", "Shorekeeper"], 5);
    expect(parsePlayTeams(encodePlayTeams(list))).toEqual([{ characterIds: ["Iuno", "Lynae", "Shorekeeper"], at: 5 }]);
    expect(parsePlayTeams("not json")).toEqual([]);
    expect(parsePlayTeams(JSON.stringify({ teams: [{ characterIds: ["A"] }, { characterIds: ["A", "A", "B"] }, { characterIds: ["A", "B", 3] }, "x"] }))).toEqual([{ characterIds: ["A", "B"], at: 0 }]);
    // the same three in another order are one team
    expect(withPlayed(list, ["Shorekeeper", "Iuno", "Lynae"], 9)).toHaveLength(1);
    expect(withoutPlayed(list, ["Shorekeeper", "Lynae", "Iuno"])).toEqual([]);
  });

  it("says so when the browser refuses the write", () => {
    const full = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); } };
    expect(savePlayTeams([{ characterIds: ["A", "B", "C"], at: 1 }], full)).toBe(false);
    expect(loadPlayTeams({ getItem: () => { throw new Error("blocked"); }, setItem: () => undefined })).toEqual([]);
  });
});

describe("a mark for some members (only)", () => {
  const T = ["Verina", "Lynae", "Aemeath"];
  it("a mark for one resonator counts for them alone, and grows into a whole team when it names everyone", () => {
    const one = withPlayed([], T, 1, ["Verina"]);
    expect(one).toEqual([{ characterIds: T, at: 1, only: ["Verina"] }]);
    expect(isPlayed(one, T)).toBe(true);
    expect(isPlayed(one, T, "Verina")).toBe(true);
    expect(isPlayed(one, T, "Aemeath")).toBe(false);
    expect(isPlayedWhole(one, T)).toBe(false);
    const two = withPlayed(one, ["Aemeath", "Lynae", "Verina"], 2, ["Aemeath"]);
    expect(two).toEqual([{ characterIds: T, at: 1, only: ["Verina", "Aemeath"] }]);
    expect(withPlayed(two, T, 3, ["Lynae"])).toEqual([{ characterIds: T, at: 1 }]);
    // a name outside the team marks nothing
    expect(withPlayed([], T, 1, ["Galbrena"])).toEqual([]);
  });

  it("a whole-team mark drops only; a mark for one of a team already marked whole changes nothing", () => {
    const one = withPlayed([], T, 1, ["Verina"]);
    expect(withPlayed(one, T, 2)).toEqual([{ characterIds: T, at: 1 }]);
    const whole = withPlayed([], T, 1);
    expect(withPlayed(whole, T, 2, ["Verina"])).toEqual(whole);
    expect(countsFor(whole[0]!)).toEqual(T);
  });

  it("taking a mark off for one resonator: they leave only, the last one out removes the entry, a whole team keeps the others", () => {
    const two = withPlayed(withPlayed([], T, 1, ["Verina"]), T, 1, ["Aemeath"]);
    const one = withoutPlayed(two, T, ["Aemeath"]);
    expect(one).toEqual([{ characterIds: T, at: 1, only: ["Verina"] }]);
    expect(withoutPlayed(one, T, ["Verina"])).toEqual([]);
    expect(withoutPlayed(withPlayed([], T, 1), T, ["Verina"])).toEqual([{ characterIds: T, at: 1, only: ["Lynae", "Aemeath"] }]);
    // taking it off for someone it does not count for changes nothing; without only the whole entry goes
    expect(withoutPlayed(one, T, ["Lynae"])).toEqual(one);
    expect(withoutPlayed(two, T)).toEqual([]);
  });

  it("reads a stored only narrowly: names outside the team dropped, nothing left drops the entry, never widened", () => {
    const raw = (only: unknown) => JSON.stringify({ v: 1, teams: [{ characterIds: T, at: 1, only }] });
    expect(parsePlayTeams(raw(["Verina", "Galbrena", 3]))).toEqual([{ characterIds: T, at: 1, only: ["Verina"] }]);
    expect(parsePlayTeams(raw([]))).toEqual([]);
    expect(parsePlayTeams(raw(["Galbrena"]))).toEqual([]);
    expect(parsePlayTeams(raw("Verina"))).toEqual([]);
    expect(parsePlayTeams(raw(["Aemeath", "Verina", "Lynae", "Verina"]))).toEqual([{ characterIds: T, at: 1 }]);
    // a list with only survives a write and a read
    const list = withPlayed([], T, 1, ["Lynae"]);
    expect(parsePlayTeams(encodePlayTeams(list))).toEqual(list);
  });
});

describe("a mark that names the other form of a Rover", () => {
  const own = (id: string): string => (id === "RoverAeroFemale" ? "RoverAeroMale" : id);

  it("is read under the one the account plays, the members it counts for with it", () => {
    expect(playTeamsFor([{ characterIds: ["Sigrika", "Mornye", "RoverAeroFemale"], at: 1, only: ["RoverAeroFemale"] }], own)).toEqual([{ characterIds: ["Sigrika", "Mornye", "RoverAeroMale"], at: 1, only: ["RoverAeroMale"] }]);
  });

  it("one team marked under both forms is one mark, for everyone either was made for", () => {
    const both = (only?: string[]) => [
      { characterIds: ["Sigrika", "Mornye", "RoverAeroMale"], at: 1, only: ["Sigrika"] },
      { characterIds: ["Sigrika", "Mornye", "RoverAeroFemale"], at: 2, ...(only ? { only } : {}) },
    ];
    expect(playTeamsFor(both(["RoverAeroFemale"]), own)).toEqual([{ characterIds: ["Sigrika", "Mornye", "RoverAeroMale"], at: 1, only: ["Sigrika", "RoverAeroMale"] }]);
    expect(playTeamsFor(both(), own)).toEqual([{ characterIds: ["Sigrika", "Mornye", "RoverAeroMale"], at: 1 }]);
  });
});

describe("the played teams in a backup and under Delete your data", () => {
  it("a backup carries them, a restore puts them back, and Delete takes them with the account", () => {
    expect(STORAGE_RULES.find((r) => r.key === PLAY_TEAMS_KEY)).toMatchObject({ area: "local", fate: "goes", backup: "account" });
    const raw = encodePlayTeams([{ characterIds: IDS, at: 1 }, { characterIds: ["Verina", "Lynae", "Aemeath"], at: 2, only: ["Verina"] }]);
    const capture = captureAccount(() => ({ meta: {}, data: {} }) as never, { getItem: (k) => (k === PLAY_TEAMS_KEY ? raw : null) });
    expect(capture.keys[PLAY_TEAMS_KEY]).toBe(raw);
    const area = new Map<string, string>();
    const storage = { getItem: (k: string) => area.get(k) ?? null, setItem: (k: string, v: string) => void area.set(k, v), removeItem: (k: string) => void area.delete(k) };
    restorePlusKeys(capture.keys, storage);
    expect(loadPlayTeams(storage)).toEqual([{ characterIds: IDS, at: 1 }, { characterIds: ["Verina", "Lynae", "Aemeath"], at: 2, only: ["Verina"] }]);
  });
});

describe("a played team in the needs", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    engine.asked = 0;
    useTeamRotationsStore().teams = [] as never;
  });

  it("raises its members' floors, says a played team set them, and removing it lowers them again", async () => {
    const needs = await needsOf();
    await needs.ready();
    expect(needs.floors.value.size).toBe(0);
    needs.markPlayed(IDS);
    expect(JSON.parse(localStorage.getItem(PLAY_TEAMS_KEY)!).teams[0].characterIds).toEqual(IDS);
    await needs.ready();
    expect(needs.playedTeams.value.map((t) => t.source)).toEqual(["played"]);
    // named as on every other page, its main damage dealer first once it is measured
    expect(needs.playedTeams.value.map((t) => t.name)).toEqual(["Iuno · Shorekeeper + Lynae"]);
    expect(needs.viewOf(["Sanhua", "RoverAeroFemale", "Cartethyia"]).name).toBe("Sanhua · Aero Rover · Cartethyia");
    expect(needs.floors.value.size).toBeGreaterThan(0);
    for (const floor of needs.floors.value.values()) expect(floor.team.source).toBe("played");
    needs.unmarkPlayed(IDS);
    expect(needs.floors.value.size).toBe(0);
    expect(loadPlayTeams()).toEqual([]);
  });

  // a mark is no saved team, which keeps the form it names: it was read with the weaker form's Energy Regen, and the row of
  // the same three on the page, under the form that counts, did not say it was played
  it("with both forms of a Rover set up a mark counts for the one wuwa_calc is told", async () => {
    useCharacterStore().characters = { RoverAeroMale: { weapon: "BloodpactsPledge", echoes: { 0: { echoId: "e1" } } }, RoverAeroFemale: { weapon: "EmeraldOfGenesis" } } as never;
    localStorage.setItem(PLAY_TEAMS_KEY, encodePlayTeams([{ characterIds: ["Sigrika", "Mornye", "RoverAeroFemale"], at: 1 }]));
    const needs = await needsOf();
    expect(needs.playedTeams.value.map((t) => t.characterIds)).toEqual([["Sigrika", "Mornye", "RoverAeroMale"]]);
    expect(needs.isPlayed(["Sigrika", "Mornye", "RoverAeroMale"])).toBe(true);
  });

  it("a mark for one member counts for them alone: the others keep their floor, and the epoch moves when only changes", async () => {
    const needs = await needsOf();
    await needs.ready();
    needs.markPlayed(IDS);
    await needs.ready();
    await settle();
    const whole = new Map([...needs.floors.value].map(([id, f]) => [id, f.need]));
    const asked = [...whole.keys()];
    expect(asked.length).toBeGreaterThan(1);
    const [one, other] = asked as [string, string];
    const wholeEpoch = needs.needsEpoch.value;
    needs.unmarkPlayed(IDS);
    needs.markPlayed(IDS, { only: [one] });
    await needs.ready();
    await settle();
    expect(needs.isPlayed(IDS, one)).toBe(true);
    expect(needs.isPlayed(IDS, other)).toBe(false);
    expect(needs.playedTeams.value[0]!.only).toEqual([one]);
    // measured whole, counted for one
    expect(needs.playedTeams.value[0]!.energy!.members.length).toBe(3);
    expect([...needs.floors.value.keys()]).toEqual([one]);
    expect(needs.floors.value.get(one)!.need).toBe(whole.get(one));
    expect(needs.noNeed.value).not.toContain(other);
    const oneEpoch = needs.needsEpoch.value;
    expect(oneEpoch).not.toBe(wholeEpoch);
    expect(oneEpoch).toContain(`[${one}]`);
    // a second member joins the mark: the epoch moves, both count
    needs.markPlayed(IDS, { only: [other] });
    await settle();
    expect(needs.needsEpoch.value).not.toBe(oneEpoch);
    expect(new Set(needs.floors.value.keys())).toEqual(new Set([one, other]));
    // taken off for one: the other stays counted
    needs.unmarkPlayed(IDS, { only: [one] });
    await settle();
    expect([...needs.floors.value.keys()]).toEqual([other]);
  });

  it("follows a mark made in another tab", async () => {
    const needs = await needsOf();
    await needs.ready();
    expect(needs.isPlayed(IDS)).toBe(false);
    savePlayTeams([{ characterIds: IDS, at: 1 }]);
    window.dispatchEvent(new StorageEvent("storage", { key: PLAY_TEAMS_KEY }));
    expect(needs.isPlayed(IDS)).toBe(true);
    await needs.ready();
    expect(needs.needsEpoch.value).toContain("Iuno");
  });

  it("is kept across visits", async () => {
    savePlayTeams([{ characterIds: IDS, at: 1 }]);
    const needs = await needsOf();
    await needs.ready();
    expect(needs.isPlayed(["Iuno", "Shorekeeper", "Lynae"])).toBe(true);
    expect(needs.floors.value.size).toBeGreaterThan(0);
  });

  it("a team marked before the Rover was set up counts for the form that is set up later, and can be unmarked", async () => {
    savePlayTeams([{ characterIds: ["Cartethyia", "Ciaccona", "RoverAeroFemale"], at: 1 }]);
    const store = useCharacterStore() as unknown as { characters: Record<string, unknown> };
    store.characters = {};
    const needs = await needsOf();
    await needs.ready();
    expect(needs.playedTeams.value[0]!.characterIds).toContain("RoverAeroFemale");
    store.characters = { RoverAeroMale: { weapon: "BloodpactsPledge" } };
    await nextTick();
    const team = needs.playedTeams.value[0]!.characterIds;
    expect(team).toEqual(["Cartethyia", "Ciaccona", "RoverAeroMale"]);
    expect(needs.isPlayedWhole(team)).toBe(true);
    needs.unmarkPlayed(team);
    expect(loadPlayTeams()).toEqual([]);
    store.characters = {};
  });

  it("a saved team still counts, and the same three marked as played add no second team", async () => {
    useTeamRotationsStore().teams = [{ id: "mine", name: "saved", characterIds: IDS, buildIds: [null, null, null] }] as never;
    const needs = await needsOf();
    await needs.ready();
    const before = [...needs.floors.value.values()].map((f) => [f.characterId, f.need, f.team.source]);
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((f) => f[2] === "saved")).toBe(true);
    needs.markPlayed(IDS);
    await needs.ready();
    expect(needs.playedTeams.value).toEqual([]);
    expect([...needs.floors.value.values()].map((f) => [f.characterId, f.need, f.team.source])).toEqual(before);
    expect(needs.needsEpoch.value).toBe("");
  });

  it("the epoch moves when a played team is marked and measured or removed, and not on a recheck that gives the same needs", async () => {
    const needs = await needsOf();
    await needs.ready();
    const seen: string[] = [];
    const { watch } = await import("vue");
    watch(needs.needsEpoch, (v) => seen.push(v));
    expect(needs.needsEpoch.value).toBe("");
    needs.markPlayed(IDS);
    await needs.ready();
    await settle();
    const measured = needs.needsEpoch.value;
    expect(measured).toContain("Iuno");
    expect(measured).not.toMatch(/=-$/);
    expect(seen.length).toBeGreaterThanOrEqual(1);
    seen.length = 0;
    // a recheck measures again (through "loading") and gives the same needs: the epoch never moves
    const rechecked = needs.recheck();
    await nextTick();
    await rechecked;
    await settle();
    expect(needs.needsEpoch.value).toBe(measured);
    expect(seen).toEqual([]);
    // marking it again changes nothing
    needs.markPlayed(["Iuno", "Lynae", "Shorekeeper"]);
    await settle();
    expect(needs.needsEpoch.value).toBe(measured);
    needs.unmarkPlayed(IDS);
    await settle();
    expect(needs.needsEpoch.value).toBe("");
  });
});
