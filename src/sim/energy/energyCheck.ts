// Wuthering Tools+ — the energy check's engine side: measure a composition (three app characters) with Riley's engine at
// the player's own account, through whichever seam front door is handed in — `rileyClient()` in the browser (the solver
// worker), `rileyHeadless()` on the CLI and in tests. Every loadout variant of the composition his list has is solved at
// `mine` and run on the gear worn (`wornOf`), the one the player plays (`wornBestOf`) is run traced on it, and the run is reduced to `TeamEnergy` (energyNeed.ts). Teams its list doesn't
// have, teams with an unreleased member and teams with no build at the account's state come back as `notMeasured`
// with a reason — never a fallback formula (the community outro rule is licence-encumbered; a guess is worse than
// "not measured"). Also: the "have" per team slot (the build the team really runs) and the account-wide summaries.
import type { MineSolve, RileyAccount, RileyPick, RileyTeamInfo, RunError, RunLite } from "../engine/rileyRun";
import { ENGINE_REFUSED, wornBestOf } from "../engine/rileyRun";
import { allCharactersList } from "../../characters/characters";
import { rileyNameOf } from "../rankings/castMapper";
import { accountKeyOf, roverTwinOf } from "../rankings/rileyNames";
import { resolveTeamBuilds } from "../teamContext/resolveTeam";
import { menuEnergyRegen } from "./energyHave";
import { checkOf, compositionKey, OVERCAP_FLAG, overcapWeight, teamEnergyOf, type EnergyCheck, type MemberEnergy, type TeamEnergy } from "./energyNeed";


/** What the energy check needs of the Riley seam — both `rileyClient()` and `rileyHeadless()` fit through `engineOf…`. */
/* eslint-disable no-unused-vars -- the parameters of an interface's method types */
export interface EnergyEngine {
  commit: string;
  teamKeysFor(characterIds: Array<string | null>): Promise<string[]>;
  solveMine(teamKeys: string[]): Promise<MineSolve[]>;
  /** the solves with their `worn` rows: the teams on the gear the account wears */
  wornOf(solves: MineSolve[]): Promise<MineSolve[]>;
  tracedRun(teamKey: string, picks: RileyPick[]): Promise<RunLite>;
}
/* eslint-enable no-unused-vars */

export type NotMeasuredReason = "incomplete" | "notRiley" | "notInApp" | "noBuild" | "error";

export type TeamMeasure =
  | { status: "ok"; energy: TeamEnergy }
  | { status: "notMeasured"; reason: NotMeasuredReason; message: string; notInApp?: string[] };

/** User-facing words for a reason (the chip's tooltip, the CLI). */
export const NOT_MEASURED_TEXT: Record<NotMeasuredReason, string> = {
  incomplete: "a team needs three members",
  notRiley: "not one of wuwa_calc's current compositions",
  notInApp: "has a resonator this app has not released yet",
  noBuild: "wuwa_calc's loop for it needs a higher sequence than your account has",
  error: "wuwa_calc could not run it",
};

/** Measure one composition: solve every variant at `mine`, trace the one the player's gear plays best, reduce it. Never throws for a team the
 *  engine refuses (a `notMeasured` comes back); rejects only when the engine itself fails (worker died, aborted). */
export async function measureComposition(engine: EnergyEngine, characterIds: ReadonlyArray<string | null | undefined>): Promise<TeamMeasure> {
  const ids = characterIds.filter((id): id is string => Boolean(id));
  if (ids.length !== 3) return { status: "notMeasured", reason: "incomplete", message: NOT_MEASURED_TEXT.incomplete };
  const keys = await engine.teamKeysFor(ids);
  if (!keys.length) return { status: "notMeasured", reason: "notRiley", message: NOT_MEASURED_TEXT.notRiley };
  return measureKeys(engine, keys);
}

/** Measure his keys of one composition (the scan already has them grouped). */
export async function measureKeys(engine: EnergyEngine, keys: string[]): Promise<TeamMeasure> {
  const solves = await engine.wornOf(await engine.solveMine(keys));
  const best = wornBestOf(solves);
  if (!best) {
    const hidden = solves.find((s) => s.reason === "notInApp");
    if (hidden) return { status: "notMeasured", reason: "notInApp", message: hidden.message ?? NOT_MEASURED_TEXT.notInApp, notInApp: hidden.notInApp };
    if (solves.length && solves.every((s) => s.reason === "noBuild")) return { status: "notMeasured", reason: "noBuild", message: NOT_MEASURED_TEXT.noBuild };
    const why = solves.find((s) => s.message)?.message;
    return { status: "notMeasured", reason: "error", message: why?.startsWith(ENGINE_REFUSED) ? why : why ? `${NOT_MEASURED_TEXT.error}: ${why}` : NOT_MEASURED_TEXT.error };
  }
  let run: RunLite;
  try {
    run = await engine.tracedRun(best.teamKey, best.worn.picks);
  } catch (e) {
    // the engine stopped this team's run (since Riley's f63d70a a press not valid at the account's state throws):
    // this composition is not measured, worded; a worker that died or an abort still rejects
    if ((e as RunError)?.reason !== "error") throw e;
    return { status: "notMeasured", reason: "error", message: (e as Error).message };
  }
  return { status: "ok", energy: teamEnergyOf(run, keys.length, best.worn.off) };
}

/* ------------------------------------------------------------------------------------------- have per slot */

export interface SlotHave {
  characterId: string;
  /** the character screen's ER of the build this team runs (%), null when the character is not set up */
  have: number | null;
  /** that build's name when it is not the character's active build (a pin, or a build named after the teammates) */
  buildName: string | null;
  /** the form of a Rover these figures are of, where the team names the other one (with both set up) */
  ownId?: string;
}

/** The ER each member of a saved team has, on the build the team really runs: `resolveTeamBuilds` picks it the way the
 *  team editor does (a pin, a build named after both teammates, else the active one — `auto` off: pins only). The
 *  team's wuwa_calc figures are asked at the same builds (`rileyAccountForTeam`), so the ER and the DPS beside it are
 *  one build's. */
export async function teamHaves(team: { characterIds: Array<string | null>; buildIds?: Array<string | null> }, characters: Record<string, any>, inventoryEchoes: any[], options: { auto?: boolean } = {}): Promise<SlotHave[]> {
  const ids = (team.characterIds ?? []).filter((id): id is string => Boolean(id));
  let resolved: Record<string, any> = characters;
  const names = new Map<string, string | null>();
  try {
    const built = resolveTeamBuilds(team, characters, { auto: options.auto ?? true });
    resolved = built.characters;
    for (const s of built.slots) {
      const active = characters?.[s.characterId]?.activeBuildId ?? null;
      names.set(s.characterId, s.buildId && s.buildId !== active ? (s.buildName ?? null) : null);
    }
  } catch {
    /* an unresolvable team keeps the active builds */
  }
  // a team saved with the other form of a Rover reads the form that counts, with both set up too: wuwa_calc runs that
  // build for the team, and its sequence, weapon and damage stand in the same line
  const out: SlotHave[] = [];
  for (const id of ids) {
    const own = accountKeyOf(id, resolved);
    out.push({ characterId: id, have: await menuEnergyRegen(own, resolved, inventoryEchoes).catch(() => null), buildName: names.get(own) ?? null, ...(own === id ? {} : { ownId: own }) });
  }
  return out;
}

/* --------------------------------------------------------------------------------------------- reading */

/** The app key a member of his run stands for in a team of the app: the team's own id where it names the same resonator
 *  (both Rover genders are his one form), his `appKeyOf` otherwise. */
export function memberIdOf(m: Pick<MemberEnergy, "name" | "appKey">, characterIds: ReadonlyArray<string | null> = []): string {
  return characterIds.find((id): id is string => id != null && (id === m.appKey || rileyNameOf(id) === m.name)) ?? m.appKey;
}

/** One member of a measured team joined with the ER their build has. */
export interface MemberCheck extends EnergyCheck {
  /** the app key in the team asked about (a Rover form as the player has it) */
  characterId: string;
  member: MemberEnergy;
  buildName: string | null;
  /** the form of a Rover the figures are of, where it is not `characterId` (`SlotHave.ownId`) */
  ownId?: string;
}

/** The check whose figures are of this build: of a Rover's two forms the one that plays the team (`ownId`), which is not
 *  always the one the team names. null for the other form: its own build stands in no figure of this team. */
export const checkOfOwn = <C extends Pick<MemberCheck, "characterId" | "ownId">>(checks: ReadonlyArray<C> | null | undefined, id: string): C | null =>
  checks?.find((c) => (c.ownId ?? c.characterId) === id) ?? null;

/** Each member's check, in the team's own slot order when `characterIds` is given. `haves` per slot (`teamHaves`) or
 *  by character id (active builds). */
export function memberChecks(energy: TeamEnergy, haves: ReadonlyArray<SlotHave> | Record<string, number | null>, characterIds: ReadonlyArray<string | null> = []): MemberCheck[] {
  const find = (key: string): SlotHave | null => {
    if (Array.isArray(haves)) return (haves as SlotHave[]).find((h) => h.characterId === key) ?? null;
    const map = haves as Record<string, number | null>;
    return key in map ? { characterId: key, have: map[key] ?? null, buildName: null } : null;
  };
  const checks = energy.members.map((m) => {
    const characterId = memberIdOf(m, characterIds);
    const slot = find(characterId);
    return { ...checkOf(m.need, slot?.have ?? null), characterId, member: m, buildName: slot?.buildName ?? null, ...(slot?.ownId ? { ownId: slot.ownId } : {}) };
  });
  const order = (id: string): number => {
    const i = characterIds.indexOf(id);
    return i < 0 ? 99 : i;
  };
  return characterIds.length ? checks.sort((a, b) => order(a.characterId) - order(b.characterId)) : checks;
}

export interface CharacterFloor {
  characterId: string;
  /** the highest need among the teams given (%), and the team that sets it */
  need: number;
  team: { id: string; name: string; characterIds: string[]; source: FloorSource };
  setBy: MemberEnergy["setBy"];
  /** every team's need for this character, high to low */
  all: Array<{ id: string; name: string; need: number | null }>;
}

/** Where a floor's team comes from: a team rotation the player saved, or a composition marked as played (energyPlay.ts) */
export type FloorSource = "saved" | "played";

/** Two needs that print the same (one decimal): the same floor. */
const SAME_NEED = 0.05;

/** Per character, the worst need across the measured teams — the ER floor their weights respect. Characters with no
 *  energy gate in any of their teams get none.
 *
 *  `haveIn(teamId, characterId)`: the Energy Regen that member's build has in that team (%), null when not read yet. A
 *  saved team runs the builds it pins, so one character can have two figures, and several teams can share the highest
 *  need (a kit's own floor is the same in each). The floor then names the team whose build has the least: its row is
 *  that team's check, and read off whichever team came first it said "ok" over a team that was short (2026-11-16).
 *
 *  A Rover's two forms are one resonator: with a saved team under each there is one floor, the higher need, under the form
 *  the team that sets it names. Two of them were told apart by nobody: the row of the form that plays both teams said
 *  "close" beside the lower one (2026-12-24). Ask with `floorOfKit`. */
export function characterFloors(
  teams: Array<{ id: string; name: string; characterIds: Array<string | null>; energy: TeamEnergy | null; source?: FloorSource }>,
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  haveIn: (teamId: string, characterId: string) => number | null | undefined = () => null,
): Map<string, CharacterFloor> {
  const all = new Map<string, CharacterFloor["all"]>();
  const best = new Map<string, Omit<CharacterFloor, "all">>();
  for (const t of teams) {
    for (const m of t.energy?.members ?? []) {
      const id = memberIdOf(m, t.characterIds);
      const kit = rileyNameOf(id);
      const list = all.get(kit) ?? [];
      list.push({ id: t.id, name: t.name, need: m.need });
      all.set(kit, list);
      const held = best.get(kit);
      if (m.need == null) continue;
      // the highest need sets the floor, the first team on a tie: as it always was
      let takes = !held || m.need > held.need;
      if (held && Math.abs(m.need - held.need) <= SAME_NEED) {
        // the same floor in both: where the two teams' builds differ, the one with less
        const mine = haveIn(t.id, id);
        const theirs = haveIn(held.team.id, held.characterId);
        if (mine != null && theirs != null && Math.abs(mine - theirs) > 1e-9) takes = mine < theirs;
      }
      const need = Math.max(m.need, held?.need ?? m.need);
      if (takes) best.set(kit, { characterId: id, need, setBy: m.setBy, team: { id: t.id, name: t.name, characterIds: t.characterIds.filter((id): id is string => Boolean(id)), source: t.source ?? "saved" } });
      else if (held && need > held.need) best.set(kit, { ...held, need });
    }
  }
  const out = new Map<string, CharacterFloor>();
  for (const [kit, floor] of best) out.set(floor.characterId, { ...floor, all: (all.get(kit) ?? []).sort((a, b) => (b.need ?? -1) - (a.need ?? -1)) });
  return out;
}

/** The need of one resonator. It is the kit's: with both forms of a Rover set up, the one no team names finds it too. */
export const floorOfKit = (floors: ReadonlyMap<string, CharacterFloor>, id: string): CharacterFloor | null =>
  floors.get(id) ?? floors.get(roverTwinOf(id) ?? "") ?? null;

/**
 * The characters the energy check has the answer "no need" for: a member of at least one measured team in `teams` (the
 * saved teams and the ones marked as played) of whom no such team asks Energy Regen (nothing they press there waits on
 * energy). For them the missing floor is an answer, not a gap: the re-roll screens let their Energy Regen lines go on
 * their worth, where a resonator in no measured team keeps them (rerollPick.ts `rerollOptionsFor`).
 */
export function membersWithoutNeed(teams: ReadonlyArray<{ characterIds: Array<string | null>; energy: TeamEnergy | null }>): string[] {
  const fielded = new Set<string>();
  const asked = new Set<string>();
  for (const t of teams) {
    for (const m of t.energy?.members ?? []) {
      const id = memberIdOf(m, t.characterIds);
      fielded.add(id);
      if (m.need != null) asked.add(rileyNameOf(id)); // the kit: a team may ask it of a Rover's other form
    }
  }
  return [...fielded].filter((id) => !asked.has(rileyNameOf(id))).sort();
}

export interface EnergySummary {
  teams: number;
  measured: number;
  /** places in the measured teams: a resonator of two teams counts twice */
  members: number;
  /** the resonators in them, each once */
  resonators: number;
  /** members whose own build was read (a weapon equipped). The rest are measured on a stand-in, so nothing can be
   *  said of them: no all-clear without a build to compare, and no crit flag on a build that does not exist */
  built: number;
  short: number;
  tight: number;
  ok: number;
  noGate: number;
  /** distinct characters short in at least one team, and overcapping crit on a real part of a team's damage
   *  (`overcapWeight` ≥ OVERCAP_FLAG) */
  shortCharacters: string[];
  overcapCharacters: string[];
}

/** The account-wide count the /account tile and the page header read: "2 characters short on ER · 1 overcapping crit". */
export function energySummary(teams: Array<{ checks: MemberCheck[] | null }>): EnergySummary {
  const s: EnergySummary = { teams: teams.length, measured: 0, members: 0, resonators: 0, built: 0, short: 0, tight: 0, ok: 0, noGate: 0, shortCharacters: [], overcapCharacters: [] };
  const who = new Map<string, string>(); // by kit: a Rover under both forms is one resonator
  const short = new Set<string>();
  const over = new Set<string>();
  for (const t of teams) {
    if (!t.checks) continue;
    s.measured += 1;
    for (const c of t.checks) {
      s.members += 1;
      const kit = rileyNameOf(c.characterId);
      if (!who.has(kit)) who.set(kit, c.characterId);
      const id = who.get(kit)!;
      if (c.have != null) s.built += 1;
      if (c.status === "short") (s.short += 1, short.add(id));
      else if (c.status === "tight") s.tight += 1;
      else if (c.status === "ok") s.ok += 1;
      else if (c.status === "noGate") s.noGate += 1;
      if (c.have != null && overcapWeight(c.member) >= OVERCAP_FLAG) over.add(id);
    }
  }
  s.resonators = who.size;
  s.shortCharacters = [...short].sort();
  s.overcapCharacters = [...over].sort();
  return s;
}

/* ------------------------------------------------------------------------------------------------ scan */

/** A 4-star or a Rover form: free for every account (his `Rarity.FreeS6`, `Tier.Free` before his e7a10a9: run at S6 throughout). */
export const isFreeCharacter = (appKey: string): boolean =>
  appKey.startsWith("Rover") || allCharactersList.some((c) => c.key === appKey && Number(c.rarity) === 4);

export interface ScanCandidate {
  key: string;
  characterIds: string[];
  /** his keys of this composition */
  teamKeys: string[];
}

/** His team list grouped by composition, keeping the ones whose every member the account can field: owned in the
 *  Account State, or free for everyone (`free(appKey)`: a 4-star, a Rover form — the fork's `Tier.Free`). Teams with
 *  a member the app has not released (`blocked`) are left out. The fork re-checks after the solve (`fieldable`).
 *  `memberKey` gives the key a member goes by in the account (`accountKeyOf`): his list names a Rover by the female
 *  key, and filed under it a male Rover's compositions read "not set up" and were never found by his team's own key. */
/* eslint-disable no-unused-vars -- the parameters of function types */
export function scanCandidates(
  teams: RileyTeamInfo[],
  account: Pick<RileyAccount, "entries"> | null,
  blocked: readonly string[],
  free: (appKey: string) => boolean,
  memberKey: (appKey: string) => string = (appKey) => appKey,
): ScanCandidate[] {
  /* eslint-enable no-unused-vars */
  const owned = (name: string, appKey: string): boolean => Boolean(account?.entries?.[name]?.owned) || free(appKey);
  const groups = new Map<string, ScanCandidate>();
  for (const t of teams) {
    if (t.members.length !== 3) continue;
    if (t.members.some((m) => blocked.includes(m.appKey) || !owned(m.name, m.appKey))) continue;
    const ids = t.members.map((m) => memberKey(m.appKey));
    const key = compositionKey(ids);
    const g = groups.get(key);
    if (g) g.teamKeys.push(t.key);
    else groups.set(key, { key, characterIds: ids, teamKeys: [t.key] });
  }
  return [...groups.values()];
}
