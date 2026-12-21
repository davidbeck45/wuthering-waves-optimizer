// Wuthering Tools+: what the rename at every start must leave alone (second check, batch 30). `HeavyAttackDMG` is still
// a real key: every resonator's plain Heavy Attack, and Jinhsi's own Basic one since Ryan's #794.
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { createPersistedState } from "pinia-plugin-persistedstate";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { renameJinhsiIncarnationHeavy } from "../../migrations/versions/011_renameJinhsiIncarnationHeavy";
import { applyBuildTeam, readStoredUndo, undoBuildTeam } from "../buildTeam/apply";
import { readHistory, recordVersion } from "../buildHistory/history";
import { buildPayload, parseSharePayload } from "../share/buildCodec";
import { incarnationHeavyInStore, withIncarnationHeavy } from "./incarnationHeavy";
import { persistStorage } from "./persistGuard";

/* eslint-disable @typescript-eslint/no-explicit-any */

const OLD = "HeavyAttackDMG";
const NEW = "IncarnationHeavyAttackDMG";
const act = (id: string, type: string, key: string, extra: object = {}) => ({ id, order: 0, key, type, count: 1, buffs: [], isDisabled: false, ...extra });
/** Jinhsi as the app writes it today: the plain Heavy Attack beside the Incarnation one. */
const today = (): Record<string, any> => ({
  weapon: "AgesOfHarvest",
  echoes: {},
  rotations: [{ id: "r1", order: 0, name: "Loop", duration: 20, actions: [act("a", "basic", OLD), act("b", "forteCircuit", NEW), act("c", "basic", OLD, { isDisabled: true })] }],
  optimizer: { optimizationTarget: `Attack:basicAttacks|${OLD}` },
});
const pick = (actions: any[]) => actions.map((a) => [a.type, a.key]);
const WANT = [["basic", OLD], ["forteCircuit", NEW], ["basic", OLD]];

function stores() {
  const pinia = createPinia();
  createApp({}).use(pinia);
  pinia.use(createPersistedState({ auto: true, storage: persistStorage }));
  setActivePinia(pinia);
  return { character: useCharacterStore() as any, inventory: useInventoryStore() as any, team: useTeamRotationsStore() as any };
}

beforeEach(() => localStorage.clear());

describe("a key that is right is never renamed", () => {
  it("ten starts leave today's account, letter for letter", () => {
    const raw = JSON.stringify({ characters: { Jinhsi: today(), Lumi: { rotations: [{ actions: [act("l", "forteCircuit", OLD)] }] } } });
    const teams = JSON.stringify({ teams: [
      { id: "t", characterIds: ["Lumi", "Jinhsi", null], actions: [act("x", "forteCircuit", OLD, { slot: 0 }), act("y", "basic", OLD, { slot: 1 }), act("z", "forteCircuit", OLD, { slot: 2 })] },
    ] });
    localStorage.setItem("character", raw);
    localStorage.setItem("teamRotations", teams);
    for (let i = 0; i < 10; i++) {
      expect(persistStorage.getItem("character")).toBe(raw);
      expect(persistStorage.getItem("teamRotations")).toBe(teams);
    }
    expect(localStorage.getItem("character")).toBe(raw);
    expect(localStorage.getItem("teamRotations")).toBe(teams);
  });

  it("Build history, a share card and Undo hand the plain one back as it was", () => {
    recordVersion("Jinhsi", today(), [], "manual", { now: 1 });
    const kept = readHistory("Jinhsi")[0]!.payload.members[0]!.config as any;
    expect(pick(kept.rotations[0].actions)).toEqual(WANT);
    expect(kept.optimizer.optimizationTarget).toBe(`Attack:basicAttacks|${OLD}`);

    const card = parseSharePayload(JSON.parse(JSON.stringify(buildPayload("Jinhsi", today(), null, [], { detail: "full" })))) as any;
    expect(pick(card.payload.members[0].config.rotations[0].actions)).toEqual(WANT);

    const s = stores();
    s.character.characters = { Jinhsi: today() };
    applyBuildTeam(s, { team: { id: null, name: "T", characterIds: ["Jinhsi", null, null] }, members: [{ slot: 0, characterId: "Jinhsi", draft: { weapon: "AgesOfHarvest", echoes: {}, rotations: today().rotations } }], makeActive: true, now: 5 });
    expect(undoBuildTeam(s, readStoredUndo()!).kind).toBe("exact");
    expect(pick(s.character.characters.Jinhsi.rotations[0].actions)).toEqual(WANT);
  });
});

describe("the rename where it is due", () => {
  it("follows Jinhsi to the slot a reorder gave, and leaves the slot's old neighbour", () => {
    const { team } = stores();
    team.teams = [{ id: "t", name: "T", characterIds: ["Jinhsi", "Lumi", null], buildIds: [null, null, null], actions: [act("j", "forteCircuit", OLD, { slot: 0 }), act("l", "forteCircuit", OLD, { slot: 1 })] }];
    team.moveTeamCharacter("t", 0, 1);
    const out = JSON.parse(withIncarnationHeavy(JSON.stringify({ teams: team.teams }))).teams[0];
    const byId = Object.fromEntries(out.actions.map((a: any) => [a.id, a.key]));
    expect(out.characterIds).toEqual(["Lumi", "Jinhsi", null]);
    expect(byId).toEqual({ j: NEW, l: OLD });
  });

  it("agrees with Ryan's migration on an action with buffs of its own, and a second pass changes nothing", () => {
    const shapes = [
      { key: OLD, type: "forteCircuit" },
      { type: "forteCircuit", key: OLD },
      { buffs: [{ key: "x", on: true }], key: OLD, type: "forteCircuit", advancedConfig: { buffs: { a: 1 } } },
    ];
    for (const action of shapes) {
      const raw = JSON.stringify({ characters: { Jinhsi: { rotations: [{ actions: [action] }] } } });
      const once = withIncarnationHeavy(raw);
      expect(once, JSON.stringify(action)).toBe(renameJinhsiIncarnationHeavy(raw));
      expect(withIncarnationHeavy(once)).toBe(once);
    }
  });

  it("a store that does not parse stays as it is, never emptied", () => {
    const broken = `{"characters":{"Jinhsi":{"rotations":[{"actions":[{"key":"${OLD}","type":"forteCircuit"}`;
    localStorage.setItem("character", broken);
    expect(persistStorage.getItem("character")).toBe(broken);
    expect(localStorage.getItem("character")).toBe(broken);
    expect(incarnationHeavyInStore(null)).toBeNull();
  });
});
