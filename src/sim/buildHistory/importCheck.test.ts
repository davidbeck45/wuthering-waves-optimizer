// Wuthering Tools+: a Settings import is checked whole before its first write, through upstream's own
// `applyImportedDatabase` on the real stores.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { applyImportedDatabase, importEchoesFromRaw } from "../../utils/settingsBackup";
import { PROBE_KEY } from "../storage/persistGuard";
import { checkImport, ImportRefused, importOrExplain } from "./importCheck";
import { CURRENT_DATA_VERSION } from "../../migrations";

/* eslint-disable @typescript-eslint/no-explicit-any */

const backup = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    meta: { version: "8", source: "WutheringTools" },
    data: {
      character: JSON.stringify({ characters: { Chisa: { weapon: "Kumokiri" } }, activeCharacter: "Chisa", favoriteCharacters: [] }),
      inventory: JSON.stringify({ echoes: [{ echoId: "new1" }], equipped: {}, echoPresets: [] }),
      teamRotations: JSON.stringify({ teams: [{ id: "t2" }], favoriteTeamIds: [], favoritePresetNames: [] }),
      ...over,
    },
  });

const account = () => JSON.stringify({ c: useCharacterStore().characters, e: useInventoryStore().echoes, t: useTeamRotationsStore().teams });

describe("a Settings import", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    useCharacterStore().characters = { Aemeath: { weapon: "EverbrightPolestar" } };
    useInventoryStore().echoes = [{ echoId: "old1" }] as never;
    useTeamRotationsStore().teams = [{ id: "t1" }] as never;
  });

  it("replaces all three stores from a good backup", () => {
    applyImportedDatabase(backup());
    expect(Object.keys(useCharacterStore().characters)).toEqual(["Chisa"]);
    expect(useInventoryStore().echoes.map((e: any) => e.echoId)).toEqual(["new1"]);
    expect(useTeamRotationsStore().teams.map((t: any) => t.id)).toEqual(["t2"]);
  });

  it.each(["10", "11"])("brings Jinhsi's Incarnation heavy attack in under its key of today from a file that says version %s", (version) => {
    const action = { id: "a", key: "HeavyAttackDMG", type: "forteCircuit", count: 1, slot: 0 };
    const file = JSON.parse(backup({
      character: JSON.stringify({ characters: { Jinhsi: { rotations: [{ id: "r", actions: [action] }] } } }),
      teamRotations: JSON.stringify({ teams: [{ id: "t", characterIds: ["Jinhsi", null, null], actions: [action] }] }),
    }));
    file.meta.version = version;
    applyImportedDatabase(JSON.stringify(file));
    expect((useCharacterStore().characters as any).Jinhsi.rotations[0].actions[0].key).toBe("IncarnationHeavyAttackDMG");
    expect((useTeamRotationsStore().teams[0] as any).actions[0].key).toBe("IncarnationHeavyAttackDMG");
  });

  it("still takes a version-1 backup (the character store, no meta) and an export from before teams", () => {
    applyImportedDatabase(JSON.stringify({ characters: { Lupa: {} }, activeCharacter: "Lupa" }));
    expect(Object.keys(useCharacterStore().characters)).toEqual(["Lupa"]);
    expect(useInventoryStore().echoes).toEqual([]);
    applyImportedDatabase(backup({ teamRotations: undefined }));
    expect(Object.keys(useCharacterStore().characters)).toEqual(["Chisa"]);
    expect(useTeamRotationsStore().teams).toEqual([]);
  });

  it.each([
    ["a list of echoes, what the box above asks for", JSON.stringify([{ echo: "Sigillum" }])],
    ["an empty object", "{}"],
    ["null", "null"],
    ["a number", "7"],
    ["a meta with no character store", backup({ character: null })],
    ["a character store with no characters", backup({ character: JSON.stringify({ activeCharacter: "x" }) })],
    ["characters as a list", backup({ character: JSON.stringify({ characters: [] }) })],
  ])("refuses %s before the first write", (_what, raw) => {
    const before = account();
    expect(() => applyImportedDatabase(raw)).toThrow(ImportRefused);
    expect(account()).toBe(before);
  });

  it.each([
    ["inventory cut off", { inventory: '{"echoes":[{"echoId":"ne' }, /echo inventory/],
    ["inventory of the wrong shape", { inventory: JSON.stringify({ echoes: "none" }) }, /echo inventory/],
    ["teams cut off", { teamRotations: '{"teams":[' }, /team list/],
    ["characters cut off", { character: '{"characters":{"Ch' }, /character list/],
  ])("a backup with its %s replaces nothing", (_what, over, message) => {
    const before = account();
    expect(() => applyImportedDatabase(backup(over))).toThrow(message as RegExp);
    expect(account()).toBe(before);
  });

  it("a backup that does not fit, stores and versions together, replaces nothing", () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string) {
      if (key === PROBE_KEY) throw new DOMException("full", "QuotaExceededError");
    });
    const before = account();
    expect(() => applyImportedDatabase(backup())).toThrow(/does not fit/);
    expect(account()).toBe(before);
    write.mockRestore();
    expect(localStorage.getItem(PROBE_KEY)).toBeNull();
  });

  it("asks only for what it adds: a backup smaller than what is stored needs no probe", () => {
    const big = JSON.stringify({ characters: { Aemeath: { notes: "x".repeat(20_000) } } });
    const storage = { getItem: (k: string) => (k === "character" ? big : null), setItem: vi.fn(), removeItem: vi.fn() };
    const out = checkImport({ character: { characters: { Aemeath: {} } }, inventory: null, teamRotations: null, dataVersion: 8 }, (p) => p, { characters: {}, echoes: [] }, storage);
    expect(out.character.characters).toEqual({ Aemeath: {} });
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("counts the versions a replaced build needs room for", () => {
    const storage = { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() };
    const replaced = { Aemeath: { notes: "x".repeat(50_000) } };
    checkImport({ character: { characters: {} }, inventory: null, teamRotations: null, dataVersion: 8 }, (p) => p, { characters: replaced, echoes: [] }, storage);
    expect((storage.setItem.mock.calls[0]![1] as string).length).toBeGreaterThan(100_000);
  });

  it("refuses a file made in a newer data version than this build, before anything is replaced", () => {
    const newer = JSON.parse(backup()) as { meta: { version: string } };
    newer.meta.version = String(CURRENT_DATA_VERSION + 1);
    const before = account();
    expect(() => applyImportedDatabase(JSON.stringify(newer))).toThrow(/made by a newer version of this site/);
    expect(account()).toBe(before);
    expect(localStorage.getItem("dataVersion")).toBeNull();
    newer.meta.version = String(CURRENT_DATA_VERSION);
    expect(() => applyImportedDatabase(JSON.stringify(newer))).not.toThrow();
  });

  it("the page tells the player why, and does not go on to say it was overwritten", () => {
    const toasts: string[] = [];
    const say = (t: string) => void toasts.push(t);
    expect(importOrExplain(() => applyImportedDatabase("{}"), say)).toBe(false);
    expect(toasts[0]).toMatch(/^That is not a backup from this site/);
    expect(importOrExplain(() => applyImportedDatabase(backup()), say)).toBe(true);
    expect(toasts).toHaveLength(1);
  });
});

describe("Settings › Import echoes (2026-11-08 hunt M6)", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    useInventoryStore().echoes = [{ echoId: "owned1", echo: "Sigillum", echoSubStatsValue1: "8.7" }] as any;
  });

  it("adds a pasted echo under a fresh id: one that carries the id of an echo you own leaves yours alone", async () => {
    const inv = useInventoryStore();
    const amount = await importEchoesFromRaw(JSON.stringify([{ echoId: "owned1", echo: "Sigillum", echoSubStatsValue1: "0.1" }]), inv);
    expect(amount).toBe(1);
    expect(inv.echoes).toHaveLength(2);
    expect((inv.echoes as any[]).find((e) => e.echoId === "owned1")?.echoSubStatsValue1).toBe("8.7");
    expect((inv.echoes as any[])[1]).toMatchObject({ echo: "Sigillum", echoSubStatsValue1: "0.1" });
    expect((inv.echoes as any[])[1].echoId).not.toBe("owned1");
  });

  it("takes only echo objects from the list: numbers and words are not echoes", async () => {
    const inv = useInventoryStore();
    expect(await importEchoesFromRaw("[1, 2, 3]", inv)).toBe(0);
    expect(await importEchoesFromRaw('["hello", null, [1]]', inv)).toBe(0);
    expect(inv.echoes).toHaveLength(1);
  });
});
