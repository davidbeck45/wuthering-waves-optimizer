// Wuthering Tools+ — the save of Build my team, for the members who have nothing to lose and for a team that names the
// other form of the account's Rover. The real stores: what is under test is what the player's account holds afterwards.
import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { contentHash } from "../syncNotice/teamOrigin";
import { applyBuildTeam, freeToOpen, undoBuildTeam, type BuildTeamStores } from "./apply";

/* eslint-disable @typescript-eslint/no-explicit-any */
const slots = (...ids: string[]) => Object.fromEntries(ids.map((echoId, i) => [String(i), { echoId }]));
let stores: BuildTeamStores;
const snapshot = () => JSON.stringify([stores.character.characters, stores.team.teams, stores.inventory.equipped, stores.inventory.equippedPresets]);
const member = (slot: number, characterId: string, echoes: Record<string, any>) => ({ slot, characterId, draft: { weapon: "w", echoes } });

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
  useCharacterStore().characters = {
    Anna: { weapon: "w", echoes: {} },
    Mornye: { weapon: "w", echoes: slots("m0", "m1") },
    RoverAeroMale: { weapon: "w", echoes: slots("r0") },
  };
  useInventoryStore().echoes = ["m0", "m1", "r0", "x0", "x1"].map((echoId) => ({ echoId })) as any;
  useTeamRotationsStore().teams = [
    { id: "t1", name: "Anna", characterIds: ["Anna", "Mornye", null], buildIds: [null, null, null], actions: [] },
    { id: "t2", name: "Rover", characterIds: ["Mornye", "RoverAeroFemale", null], buildIds: [null, null, null], actions: [], handoffs: { RoverAeroFemale: ["Mornye"] } },
  ] as any;
  stores = { character: useCharacterStore(), team: useTeamRotationsStore(), inventory: useInventoryStore() } as unknown as BuildTeamStores;
});

describe("whose new build opens with the save", () => {
  const worn = (...wornBy: string[]) => ({ picks: [{ wornBy }] });

  it("one whose open build wears no echo is free to, unless the new build takes one somebody else wears", () => {
    const chars = stores.character.characters;
    const m = (characterId: string, after: any, draft: any = {}) => ({ characterId, draft, after });
    expect(freeToOpen([m("Anna", worn()), m("Mornye", worn())], chars)).toEqual(["Anna"]);
    expect(freeToOpen([m("Anna", worn("Mornye"))], chars)).toEqual([]);
    expect(freeToOpen([m("Anna", worn(), null)], chars)).toEqual([]); // nothing was built
    chars.Anna.echoes = { 0: { echoId: "", echo: "" }, 1: {} }; // the calculator's empty slots
    expect(freeToOpen([m("Anna", worn())], chars)).toEqual(["Anna"]);
  });

  it("opens the named one alone, leaves the other's open build, and Undo puts back both to the letter", () => {
    const before = snapshot();
    const mornye = JSON.stringify(stores.character.characters.Mornye.echoes);
    const out = applyBuildTeam(stores, { team: stores.team.teams[0] as any, members: [member(0, "Anna", slots("x0")), member(1, "Mornye", slots("x1"))], makeActive: ["Anna"] });
    const { Anna, Mornye } = stores.character.characters;
    expect(out.activated).toEqual(["Anna"]);
    expect(Anna.activeBuildId).toBe(out.created[0]!.buildId);
    expect(Object.values(Anna.echoes as Record<string, any>).map((s) => s?.echoId).filter(Boolean)).toEqual(["x0"]);
    expect(Mornye.activeBuildId).not.toBe(out.created[1]!.buildId);
    expect(JSON.stringify(Mornye.echoes)).toBe(mornye);
    // the build that was open is still among the saved ones
    expect(Anna.builds).toHaveLength(2);
    expect(undoBuildTeam(stores, out.undo).kind).toBe("exact");
    expect(snapshot()).toBe(before);
  });
});

describe("a saved team that names the other form of the account's Rover", () => {
  const request = () => ({ team: { ...stores.team.teams[1], characterIds: ["Mornye", "RoverAeroMale", null] } as any, members: [member(1, "RoverAeroMale", slots("x0"))] });

  it("is written under the form the account plays, or the pin would hold for nobody; Undo gives the old name back", () => {
    const before = snapshot();
    const out = applyBuildTeam(stores, request());
    const team = stores.team.teams[1] as any;
    expect(team.characterIds).toEqual(["Mornye", "RoverAeroMale", null]);
    expect(team.handoffs).toEqual({ RoverAeroMale: ["Mornye"] });
    expect(team.buildIds).toEqual([null, out.created[0]!.buildId, null]);
    undoBuildTeam(stores, out.undo);
    expect(snapshot()).toBe(before);
  });

  it("does not count as an edit of a team Sync my teams made", () => {
    const team = stores.team.teams[1] as any;
    team.generatedAs = contentHash(team);
    applyBuildTeam(stores, request());
    expect(team.generatedAs).toBe(contentHash(stores.team.teams[1] as any));
  });

  it("a team the player changed since keeps what they made of it", () => {
    const out = applyBuildTeam(stores, request());
    (stores.team.teams[1] as any).characterIds = ["Anna", "RoverAeroMale", null];
    undoBuildTeam(stores, out.undo);
    expect((stores.team.teams[1] as any).characterIds).toEqual(["Anna", "RoverAeroMale", null]);
  });

  it("a save that fails half way leaves the team as it was", () => {
    const before = snapshot();
    stores = { ...stores, team: { ...stores.team, teams: stores.team.teams, setTeamCharacterBuild: () => { throw new Error("injected"); } } } as unknown as BuildTeamStores;
    expect(() => applyBuildTeam(stores, request())).toThrow("injected");
    expect(snapshot()).toBe(before);
  });
});
