// Where a saved team from Team rankings stands (teamState.ts, teamOrigin.ts), on synthetic teams.
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { buildTeamExportPayload, parseTeamImportPayload } from "../../teamRotations/exportImport";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { isWuwaCalcTeam as syncTouches } from "../rankings/syncTeams";
import { loadWuwaCalcTeamPresets } from "../presets";
import { contentHash } from "./teamOrigin";
import { accountMoved, accountMovesOf, accountStampOf, isEdited, keptTeams, stampOrigin, teamStateOf } from "./teamState";

/* eslint-disable @typescript-eslint/no-explicit-any */
const at = (sequence: number, weapon = "EverbrightPolestar", refinement = 1): any => ({
  weapon,
  weapons: { [weapon]: { refinement } },
  resonanceChains: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`SequenceNode${n}`, { isEnabled: n <= sequence }])),
});
const account = (): any => ({ Aemeath: at(6), Lynae: at(2, "SpectrumBlaster"), Mornye: at(0, "StarfieldCalibrator") });
const team = (over: any = {}): any => ({
  id: "t", name: "Aemeath · Lynae + Mornye · S6R1 (wuwa_calc)", characterIds: ["Aemeath", "Lynae", "Mornye"], buildIds: [null, null, null],
  actions: [{ id: "a", order: 1, slot: 0, key: "BasicAttack1", type: "basic", count: 2, buffs: [], isDisabled: false }, { id: "b", order: 2, slot: 1, key: "Skill", type: "skill", count: 1 }],
  duration: 21.5, enemyConfig: { enemyLevel: 100, enemyResist: 0.2, strainStacks: 0 }, ...over,
});
const read = (over: any = {}, characters = account()): any => {
  const t = team(over);
  stampOrigin(t, characters);
  return t;
};
const store = (): any => useTeamRotationsStore();
beforeEach(() => setActivePinia(createPinia()));

describe("a saved team's state", () => {
  it("is current as it was read, and falls behind with the account or the engine", () => {
    const t = read();
    expect(teamStateOf(t, account())).toBe("current");
    expect(teamStateOf(t, { ...account(), Aemeath: at(5) })).toBe("behind-account");
    expect(teamStateOf(t, { ...account(), Lynae: at(2, "SpectrumBlaster", 2) })).toBe("behind-account");
    expect(teamStateOf(t, { ...account(), Lynae: at(2, "OtherGun") })).toBe("behind-account");
    expect(teamStateOf({ ...t, wuwaCalcCommit: "e95d4e6" }, account())).toBe("behind-engine");
    // another resonator's change is not this team's
    expect(teamStateOf(t, { ...account(), Chisa: at(3) })).toBe("current");
  });

  it("is edited after a changed enemy, action or time, whatever else moved; a rename and a slot swap are no edit", () => {
    const t = read();
    for (const over of [{ enemyConfig: { ...t.enemyConfig, enemyResist: 0.1 } }, { actions: t.actions.slice(1) }, { duration: 30 }]) {
      expect(teamStateOf({ ...t, ...over, wuwaCalcCommit: "e95d4e6" }, { ...account(), Aemeath: at(5) }), JSON.stringify(over).slice(0, 40)).toBe("edited");
    }
    expect(teamStateOf({ ...t, name: "My favourite", buildIds: ["b1", null, null] }, account())).toBe("current");
    expect(syncTouches({ ...t, name: "My favourite" }), "a sync still knows it").toBe(true);
    const swapped = { ...t, characterIds: ["Lynae", "Aemeath", "Mornye"], actions: t.actions.map((a: any) => ({ ...a, slot: [1, 0, 2][a.slot] })) };
    expect(teamStateOf(swapped, account())).toBe("current");
  });

  it("reads the same after the browser stored it, and a field a screen writes out empty is no edit", () => {
    const t = read({ actions: [{ slot: 0, key: "BasicAttack1", count: 1, isDisabled: undefined, mainEcho: undefined }] });
    expect(isEdited(JSON.parse(JSON.stringify(t)))).toBe(false);
    expect(isEdited({ ...t, actions: [{ ...t.actions[0], isDisabled: false, buffs: [], note: null }], enemyConfig: { ...t.enemyConfig, enemyResistByElement: null } })).toBe(false);
  });

  it("is unknown for a team saved before the stamps, and nothing for the player's own", () => {
    expect(teamStateOf(team({ wuwaCalcCommit: WUWA_CALC_COMMIT }), account())).toBe("unknown");
    expect(teamStateOf(team(), account())).toBe("behind-engine");
    expect(teamStateOf(team({ name: "Mine" }), account())).toBeNull();
  });

  it("never falls behind the account when it was read at another tier", () => {
    const t = team();
    stampOrigin(t, account(), false);
    expect(teamStateOf(t, { ...account(), Aemeath: at(0) })).toBe("current");
  });

  it("is judged by the build it plays: the open one says nothing about a team pinned to another", () => {
    const { builds: _b, ...open } = at(1);
    const two = (pinned: any): any => ({ ...account(), Aemeath: { ...open, activeBuildId: "try", builds: [{ id: "main", name: "Main", ...pinned }, { id: "try", name: "S1 try" }] } });
    const t = read({ buildIds: ["main", null, null] }, two(at(6)));
    expect(t.accountStamp).toContain("Aemeath:6:");
    expect(teamStateOf(t, two(at(6)))).toBe("current");
    expect(teamStateOf({ ...t, buildIds: [null, null, null] }, two(at(6))), "without the pin it plays the open one").toBe("behind-account");
    expect(teamStateOf(t, two(at(5)))).toBe("behind-account");
    expect(accountMovesOf([t], two(at(5)))).toEqual([{ name: "Aemeath", text: "is S5 now" }]);
  });

  it("a stamp from the first day, off the open builds: it holds while it fits either, and else nobody can say", () => {
    const first = (t: any): any => ({ ...t, accountStamp: t.accountStamp.replace(/^2\|/, "") });
    const two = (open: any): any => ({ ...account(), Aemeath: { ...open, activeBuildId: "try", builds: [{ id: "main", name: "Main", ...at(6) }, { id: "try", name: "S1 try" }] } });
    const t = first(read({}, two(at(1)))); // written off the open S1 build
    const pinned = { ...t, buildIds: ["main", null, null] };
    expect([teamStateOf(t, two(at(1))), teamStateOf(pinned, two(at(1)))]).toEqual(["current", "current"]);
    // S6 for a resonator who stood at S1 was the reader's fault, not a change of the account
    expect([teamStateOf(pinned, two(at(2))), accountMoved(pinned, two(at(2)))]).toEqual(["unknown", "unsure"]);
    expect(teamStateOf(first(read({}, account())), { ...account(), Aemeath: at(1) })).toBe("unknown");
  });

  it("says what moved, each resonator once", () => {
    const now = { ...account(), Aemeath: at(5), Lynae: at(2, "SpectrumBlaster", 3), Mornye: { ...at(0), weapon: null } };
    expect(accountMovesOf([read(), read({ id: "u" })], now)).toEqual([
      { name: "Aemeath", text: "is S5 now" },
      { name: "Lynae", text: "has the weapon at R3 now" },
      { name: "Mornye", text: "has no weapon now" },
    ]);
  });

  it("reads a Rover the same in either form", () => {
    const f = { RoverHavoc: at(6) }, m = { RoverHavocMale: at(6) };
    expect(accountStampOf({ characterIds: ["RoverHavoc"] }, f)).toMatch(/:6:/);
    expect(accountStampOf({ characterIds: ["RoverHavoc"] }, m).split(":")[0]).toBe(accountStampOf({ characterIds: ["RoverHavoc"] }, f).split(":")[0]);
  });

  it("sorts the saved teams by where they stand", () => {
    const now = { ...account(), Aemeath: at(5) };
    const kept = keptTeams([read({ id: "acc" }), { ...read({ id: "eng" }), wuwaCalcCommit: "old" }, { ...read({ id: "ed" }), duration: 1 }, team({ id: "own", name: "Mine" })], now);
    expect([kept.account, kept.engine, kept.edited].map((l) => l.map((t) => t.id))).toEqual([["acc"], ["eng"], ["ed"]]);
    expect(kept.teams).toHaveLength(3);
  });
});

describe("the stamps travel with the team", () => {
  it("through an export and an import, which marks it as from a file", () => {
    const t = read();
    const back = store().importTeam(parseTeamImportPayload(JSON.stringify(buildTeamExportPayload(t))));
    expect(back).toMatchObject({ wuwaCalcCommit: t.wuwaCalcCommit, generatedAs: contentHash(back), accountStamp: t.accountStamp, fromFile: true });
    expect(teamStateOf(back, account())).toBe("current");
    // an edited one stays edited
    expect(teamStateOf(store().importTeam(parseTeamImportPayload(JSON.stringify(buildTeamExportPayload({ ...t, duration: 3 })))), account())).toBe("edited");
    // the player's own team gains no field
    const own = store().importTeam(parseTeamImportPayload(JSON.stringify(buildTeamExportPayload(team({ name: "Mine" })))));
    expect(Object.keys(own)).not.toEqual(expect.arrayContaining(["fromFile"]));
  });

  it("through a rename and a slot move in the store, and an edit there is seen", () => {
    const s = store();
    const t = s.importTeam({ ...team(), wuwaCalcCommit: WUWA_CALC_COMMIT, generatedAs: true });
    s.renameTeam(t.id, "My favourite");
    expect(teamStateOf(t, account())).toBe("current");
    s.setTeamEnemyConfig(t.id, { enemyResist: 0.4 });
    expect(teamStateOf(t, account())).toBe("edited");
  });

  it("a stock team is hashed as the store saves it", async () => {
    const [preset] = await loadWuwaCalcTeamPresets();
    const t = store().importTeam((preset as any).data);
    expect(t.generatedAs).toBe(contentHash(t));
    expect(isEdited(JSON.parse(JSON.stringify(t)))).toBe(false);
  });
});
