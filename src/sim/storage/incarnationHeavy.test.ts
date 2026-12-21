// Wuthering Tools+: Jinhsi's Incarnation heavy attack (Ryan's migration 11) in what plus keeps beside his stores.
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { createPersistedState } from "pinia-plugin-persistedstate";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { runMigrations } from "../../migrations";
import { resolveRotationActionToAttackData } from "../../calculator/resolveRotationAction";
import { forteCircuitAttacks } from "../../characters/Jinhsi/forteCircuitAttacks";
import { applyBuildTeam, readStoredUndo, undoBuildTeam, UNDO_KEY } from "../buildTeam/apply";
import { applyAccountPlan, readStoredAccountUndo, undoAccountPlan } from "../buildTeam/account/accountApply";
import { readHistory, recordVersion } from "../buildHistory/history";
import { buildPayload, parseSharePayload } from "../share/buildCodec";
import { applySyncUndo, makeSyncUndo, readSyncUndo, saveSyncUndo } from "../rankings/syncUndo";
import { installCrossTabSync, type SyncedStore } from "./crossTabSync";
import { incarnationHeavyInRecord, withIncarnationHeavy } from "./incarnationHeavy";
import { persistStorage } from "./persistGuard";

/* eslint-disable @typescript-eslint/no-explicit-any */

const OLD = "HeavyAttackDMG";
const NEW = "IncarnationHeavyAttackDMG";
const forte = (id: string, extra: object = {}) => ({ id, order: 0, key: OLD, type: "forteCircuit", count: 1, buffs: [], isDisabled: false, ...extra });
const basic = (id: string, extra: object = {}) => ({ ...forte(id, extra), type: "basic" });
const jinhsi = (): Record<string, any> => ({
  characterLevel: "90",
  weapon: "AgesOfHarvest",
  echoes: {},
  rotations: [{ id: "r1", order: 0, name: "Loop", duration: 20, actions: [forte("a"), basic("b")] }],
  optimizer: { optimizationTarget: `Attack:forteCircuitAttacks|${OLD}` },
});
const store = () => ({ characters: { Jinhsi: jinhsi(), Changli: { rotations: [{ id: "r2", actions: [forte("c")] }] } }, activeCharacter: "Jinhsi", favoriteCharacters: [] });
const keys = (actions: any[]) => actions.map((a) => a.key);
const parse = (key: string) => JSON.parse(localStorage.getItem(key)!);

function freshStores() {
  const pinia = createPinia();
  createApp({}).use(pinia);
  pinia.use(createPersistedState({ auto: true, storage: persistStorage }));
  setActivePinia(pinia);
  return { character: useCharacterStore() as any, inventory: useInventoryStore() as any, team: useTeamRotationsStore() as any };
}

beforeEach(() => localStorage.clear());

describe("why it matters", () => {
  it("an action under the old key resolves to no attack, the new one does", () => {
    const char = { forteCircuitAttacks };
    expect(resolveRotationActionToAttackData(forte("a"), char, 90)).toBeNull();
    expect(resolveRotationActionToAttackData(forte("a", { key: NEW }), char, 90)).not.toBeNull();
  });
});

describe("a tab on the build from before migration 11", () => {
  it("wrote the old key back over migrated stores: the next start reads and stores the new one", () => {
    localStorage.setItem("dataVersion", "11");
    localStorage.setItem("character", JSON.stringify(store()));
    runMigrations(); // nothing pending: the version already says 11
    const { character } = freshStores();
    expect(keys(character.characters.Jinhsi.rotations[0].actions)).toEqual([NEW, OLD]);
    expect(character.characters.Jinhsi.optimizer.optimizationTarget).toBe(`Attack:forteCircuitAttacks|${NEW}`);
    expect(keys(character.characters.Changli.rotations[0].actions)).toEqual([OLD]);
    expect(keys(parse("character").characters.Jinhsi.rotations[0].actions)).toEqual([NEW, OLD]);
  });

  it("writes while this tab is open: this tab adopts it under the new key", () => {
    const { character } = freshStores();
    const stop = installCrossTabSync([character as SyncedStore]);
    const raw = JSON.stringify(store());
    window.dispatchEvent(new StorageEvent("storage", { key: "character", newValue: raw, storageArea: localStorage }));
    expect(keys(character.characters.Jinhsi.rotations[0].actions)).toEqual([NEW, OLD]);
    stop();
  });

  it("leaves a store with nothing to rename exactly as it is", () => {
    const raw = JSON.stringify({ characters: { Jinhsi: { rotations: [{ actions: [basic("b")] }] }, Changli: {} } });
    expect(withIncarnationHeavy(raw)).toBe(raw);
    localStorage.setItem("character", raw);
    expect(persistStorage.getItem("character")).toBe(raw);
    expect(persistStorage.getItem("nothing")).toBeNull();
  });
});

describe("share cards and Build history from before", () => {
  it("a build card reads under the new key: rotations, optimizer target, headline rotation", () => {
    const payload = buildPayload("Jinhsi", jinhsi(), null, [], { detail: "full", rotation: { name: "Loop", duration: 20, actions: [forte("a"), basic("b")] } } as any);
    const read = parseSharePayload(JSON.parse(JSON.stringify(payload))) as any;
    expect(read.ok).toBe(true);
    const config = read.payload.members[0].config;
    expect(keys(config.rotations[0].actions)).toEqual([NEW, OLD]);
    expect(config.optimizer.optimizationTarget).toBe(`Attack:forteCircuitAttacks|${NEW}`);
    expect(keys(read.payload.rotation.actions)).toEqual([NEW, OLD]);
  });

  it("a team card renames only in Jinhsi's slot", () => {
    const member = (id: string) => JSON.parse(JSON.stringify(buildPayload(id, {}, null, [], { detail: "gear" }).members[0]));
    const card = { ...buildPayload("Jinhsi", {}, null, [], { detail: "full" }), kind: "team", members: [member("Changli"), member("Jinhsi")], team: { name: "T", characterIds: ["Changli", "Jinhsi", null], actions: [forte("x", { slot: 0 }), forte("y", { slot: 1 }), basic("z", { slot: 1 })] } };
    const read = parseSharePayload(JSON.parse(JSON.stringify(card))) as any;
    expect(keys(read.payload.team.actions)).toEqual([OLD, NEW, OLD]);
  });

  it("a version kept before the migration reads under the new key, and the same build is not kept twice", () => {
    expect(recordVersion("Jinhsi", jinhsi(), [], "manual", { now: 1 }).saved).toBe(true);
    const [version] = readHistory("Jinhsi");
    expect(keys((version!.payload.members[0].config as any).rotations[0].actions)).toEqual([NEW, OLD]);
    const migrated = incarnationHeavyInRecord("Jinhsi", jinhsi());
    expect(recordVersion("Jinhsi", migrated, [], "manual", { now: 2 })).toMatchObject({ saved: false, reason: "same-as-latest" });
  });
});

describe("an Undo kept before the migration", () => {
  const draft = () => ({ weapon: "AgesOfHarvest", echoes: {}, rotations: jinhsi().rotations });
  const migrate = () => {
    localStorage.setItem("dataVersion", "10");
    runMigrations();
    return freshStores();
  };
  const persist = (stores: ReturnType<typeof freshStores>) => localStorage.setItem("character", JSON.stringify(stores.character.$state));

  it("Build my team: still exact, and Jinhsi goes back under the new key", () => {
    const before = freshStores();
    before.character.characters = { Jinhsi: jinhsi() };
    applyBuildTeam(before, { team: { id: null, name: "T", characterIds: ["Jinhsi", null, null] }, members: [{ slot: 0, characterId: "Jinhsi", draft: draft() }], makeActive: true, now: 5 });
    persist(before);
    expect(localStorage.getItem(UNDO_KEY)).toContain(OLD);
    const stores = migrate();
    const out = undoBuildTeam(stores, readStoredUndo()!);
    expect(out.kept).toEqual([]);
    expect(out.kind).toBe("exact");
    expect(keys(stores.character.characters.Jinhsi.rotations[0].actions)).toEqual([NEW, OLD]);
    expect(stores.character.characters.Jinhsi.optimizer.optimizationTarget).toBe(`Attack:forteCircuitAttacks|${NEW}`);
  });

  it("Build my team: a real edit since is still an edit", () => {
    const before = freshStores();
    before.character.characters = { Jinhsi: jinhsi() };
    applyBuildTeam(before, { team: { id: null, name: "T", characterIds: ["Jinhsi", null, null] }, members: [{ slot: 0, characterId: "Jinhsi", draft: draft() }], makeActive: true, now: 5 });
    persist(before);
    const stores = migrate();
    stores.character.characters.Jinhsi.weapon = "VerdantSummit";
    expect(undoBuildTeam(stores, readStoredUndo()!).kept).toHaveLength(1);
  });

  it("Whole account: the same", () => {
    const before = freshStores();
    before.character.characters = { Jinhsi: jinhsi() };
    applyAccountPlan(before, { members: [{ characterId: "Jinhsi", draft: draft(), pins: [] }], makeActive: true, now: 5 });
    persist(before);
    const stores = migrate();
    expect(undoAccountPlan(stores, readStoredAccountUndo()!)).toMatchObject({ kind: "exact", kept: [] });
    expect(keys(stores.character.characters.Jinhsi.rotations[0].actions)).toEqual([NEW, OLD]);
  });

  it("Sync my teams: a Jinhsi team the migration renamed goes back, under the new key", () => {
    const team = (count: number) => ({ id: "t", name: "wuwa_calc T", characterIds: ["Changli", "Jinhsi", "X"], actions: [forte("x", { slot: 0, count }), forte("y", { slot: 1, count })], enemyConfig: {}, duration: 20 }) as any;
    const report = { at: "2026-12-19T00:00:00.000Z", teams: [{ id: "t", status: "updated" }] } as any;
    saveSyncUndo(makeSyncUndo([team(1)], [team(2)], report));
    localStorage.setItem("teamRotations", JSON.stringify({ teams: [team(2)] }));
    localStorage.setItem("dataVersion", "10");
    runMigrations();
    const out = applySyncUndo(parse("teamRotations").teams, readSyncUndo()!);
    expect(out.kept).toEqual([]);
    expect(out.teams[0]!.actions.map((a: any) => [a.key, a.count])).toEqual([[OLD, 1], [NEW, 1]]);
  });
});
