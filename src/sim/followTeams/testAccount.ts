// A made-up account of two saved teams, and a solver that answers for it, for this folder's tests: what a sync writes is
// decided by the mapper (tested in rankings/), here it is a rotation that says which run it came from.
import { createPinia, setActivePinia } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { wuwaCalcTeamName } from "../presets/presetName";
import type { PreparedTeam } from "../rankings/importFromRankings";
import type { TeamLike } from "../rankings/syncTeams";
import { persistStorage } from "../storage/persistGuard";
import { stampOrigin } from "../syncNotice/teamState";
import type { SyncClient } from "./runSync";

/* eslint-disable @typescript-eslint/no-explicit-any */
export const at = (sequence: number, weapon = "W", refinement = 1): any => ({
  weapon, weapons: { [weapon]: { refinement } }, echoes: {}, builds: [], rotations: [],
  resonanceChains: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`SequenceNode${n}`, { isEnabled: n <= sequence }])),
});

const TEAMS: Record<string, string[]> = { t1: ["Aemeath", "Lynae", "Mornye"], t2: ["Cartethyia", "Ciaccona", "Chisa"] };
/** the team's name as the site writes it */
export const nameOf = (key: string, tag: string): string => wuwaCalcTeamName(TEAMS[key]![0]!, TEAMS[key]!.slice(1), tag);
export const savedTeam = (id: string, key: "t1" | "t2", over: any = {}): any => ({
  id, name: nameOf(key, "S6R1"), characterIds: TEAMS[key], buildIds: [null, null, null],
  actions: [{ id: "x", order: 1, slot: 0, key: "Old", type: "basic", count: 1, buffs: [], isDisabled: false }],
  duration: 20, enemyConfig: { enemyLevel: 100, enemyResist: 0.2 }, ...over,
});

/** What the mapper would hand on: `mark` tells the runs apart. */
export const preparedFor = (key: string, mark: string): PreparedTeam => ({
  teamName: nameOf(key, "S6R5"), description: mark, total: 1000, keys: TEAMS[key]!,
  actions: [{ slot: 0, order: 1, key: mark, type: "basic", count: 3, buffs: [], isDisabled: false } as any],
  enemyConfig: { enemyLevel: 100, enemyResist: 0.2 }, enemySeen: {}, handoffs: {},
  members: TEAMS[key]!.map((k, slot) => ({ name: k, key: k, slot, sequence: 0, refinement: 1, weapon: "W", loopChangesAt: [], nextLoopChange: null })),
  statuses: [], notPorted: [], duration: 24, rotations: [],
} as unknown as PreparedTeam);

/** A solver for the two compositions; `hook` runs while a team is worked out. */
export function fakeClient(hook: (key: string) => void | Promise<void> = () => {}): SyncClient & { solves: number; runs: any[] } {
  return {
    solves: 0,
    /** what it was asked at: the compositions and the account */
    runs: [],
    teams: async () => Object.entries(TEAMS).map(([key, m]) => ({ key, members: m.map((name) => ({ name, appKey: name, mainDps: false })) })) as any,
    async solveMine(keys: string[], run: any) {
      this.solves += 1;
      this.runs.push({ keys, account: run.account });
      return keys.map((teamKey) => ({ teamKey, best: { total: 1000, dpr: 900, picks: [] } })) as any;
    },
    async importRun(key: string) {
      await hook(key);
      return { key } as any;
    },
  } as any;
}

export const teamStore = (): { teams: any[]; $patch: any; $subscribe: any; $state: any } => useTeamRotationsStore() as any;
export const characterStore = (): any => useCharacterStore();
export const held = (): TeamLike[] => JSON.parse(localStorage.getItem("teamRotations")!).teams;

/** A browser with both teams saved as read today, its writes going through the site's own guard. */
export function openBrowser(teams: any[] = [savedTeam("a", "t1"), savedTeam("b", "t2")], stamped = true): void {
  setActivePinia(createPinia());
  const characters: any = Object.fromEntries(Object.values(TEAMS).flat().map((k) => [k, at(6)]));
  characterStore().$patch((s: any) => void (s.characters = characters));
  if (stamped) for (const t of teams) stampOrigin(t, characters);
  teamStore().$patch((s: any) => void (s.teams = teams));
  const write = (state: any): void => {
    try {
      persistStorage.setItem("teamRotations", JSON.stringify(state));
    } catch {
      /* as the plugin: the guard remembers it */
    }
  };
  teamStore().$subscribe((_m: any, state: any) => write(state));
  write(teamStore().$state);
}
