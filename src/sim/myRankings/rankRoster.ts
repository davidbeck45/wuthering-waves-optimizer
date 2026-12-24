// Wuthering Tools+ phase E: rank YOUR roster — every character and team you
// have set up, scored with this app's own damage engine on your real builds
// (weapon, echoes, chains, buffs), the way Riley's comparison table ranks
// his solved picks. Pure/async; the page (MyRankingsView.vue) only renders.
import { getCharByName } from "../../characters/characters";
import { getWeaponsByType } from "../../weapons/weapons";
import { calcCharacterRotationDamage, type CharacterRotationInput } from "../../calculator/characterRotation";
import { calcTeamRotationDamage, type TeamRotationAction } from "../../calculator/teamRotation";
import { resolveTeamEnemyConfig, type TeamEnemyConfig } from "../../calculator/buildCharacterContext";
import { teamRotationPresets } from "../../teamRotations/presets";
import { loadWuwaCalcRotationPresets, loadWuwaCalcTeamPresets, teamPresetForAccount } from "../presets";
import { resolveTeamCharacters } from "../teamContext/resolveTeam";
import { characterDisplayName, isRosterCharacter, weaponDisplayName } from "../display/names";
import { parsePresetName } from "../presets/presetName";
import { hitsOfAttacks } from "../critLuck/appHits";
import { damageRange, type RangeMethod } from "../critLuck/spread";

export type RotationSource = "yours" | "curated" | "wuwa_calc";

export interface RotationScore {
  name: string;
  source: RotationSource;
  avgDamage: number;
  normalDamage: number;
  critDamage: number;
  /** average damage per second when the rotation carries a duration */
  dps: number | null;
  /** crit luck (src/sim/critLuck/): where one run of this rotation lands — 8 runs in 10 between p10 and p90. Kept for a
   *  character's best rotation only (what /account's drawer headlines) */
  range?: { p10: number; p50: number; p90: number; sd: number; method: RangeMethod };
}

export interface InvestmentDelta {
  label: string;
  avgDamage: number;
  /** relative gain over the current best, e.g. 0.12 for +12 % */
  gain: number;
}

export interface CharacterRank {
  id: string;
  name: string;
  sequence: number;
  refinement: number;
  weapon: string | null;
  rotationsEvaluated: number;
  best: RotationScore | null;
  /** the rotation behind `best`, for what-if builds */
  bestRotation: CharacterRotationInput | null;
  rotations: RotationScore[];
  nextSequence: InvestmentDelta | null;
  refineFive: InvestmentDelta | null;
  errors: string[];
}

export interface TeamRank {
  id: string;
  name: string;
  source: RotationSource;
  characterIds: string[];
  avgDamage: number;
  perSlot: number[];
  dps: number | null;
  /** members ranked without a weapon (their slot understates) */
  unarmed: string[];
}

export interface RosterRanking {
  enemy: TeamEnemyConfig;
  characters: CharacterRank[];
  teams: TeamRank[];
  teamsSkipped: number;
  computedAt: string;
  /** set when something that should have scored did not: a kit that failed to load (the phone lost its signal mid-run:
   *  it reads like an unknown character, dropped with no error), or a rotation or team the engine threw on. Fine to show
   *  on this visit; not kept past the tab, where it would repeat as "data unchanged" (rankingCache.ts). */
  incomplete?: boolean;
}

/** What `onProgress` hands over as each character / team finishes, so a page can draw rows as they are scored. */
export type RankProgressItem = { kind: "character"; rank: CharacterRank } | { kind: "team"; rank: TeamRank };

export interface RankOptions {
  /** called before each item with what is about to be scored, and again after it with the finished rank */
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  onProgress?: (done: number, total: number, label: string, finished?: RankProgressItem) => void;
  /** also estimate the next sequence node and R5 for each character's best rotation (slower) */
  investment?: boolean;
  /** keep the UI responsive between calculations */
  yieldToUi?: boolean;
  /** score the teams before the resonators: /account's headline is a team, and it waited for every resonator first. The
   *  finished ranking is the same either way: neither loop reads the other. */
  teamsFirst?: boolean;
  /** teams: builds by name + team buffs from the real members (src/sim/teamContext); default true */
  autoTeamBuffs?: boolean;
}

/** Riley's target, so numbers sit beside the /rankings page: a level-100 enemy with 20 % resistance, no stacks. */
export const RANKING_ENEMY: TeamEnemyConfig = resolveTeamEnemyConfig({ enemyLevel: 100, enemyResist: 0.2, enemyType: "Calamity" });

const yieldNow = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** The sequence node a chain entry belongs to: keys read "SequenceNode3…", "Sequence3…" or "S3…" (0 when none). */
export function nodeOf(key: string): number {
  const m = /^(?:SequenceNode|Sequence|S)([1-6])(?![0-9])/.exec(key);
  return m ? Number(m[1]) : 0;
}

/** The highest sequence node with an enabled chain entry (0 when none). */
export function sequenceOf(characterData: Record<string, any> | undefined): number {
  let best = 0;
  for (const [key, value] of Object.entries((characterData?.resonanceChains ?? {}) as Record<string, any>)) {
    const node = nodeOf(key);
    if (node && value?.isEnabled) best = Math.max(best, node);
  }
  return best;
}

export function refinementOf(characterData: Record<string, any> | undefined): number {
  const weapon = characterData?.weapon;
  const r = weapon ? characterData?.weapons?.[weapon]?.refinement : null;
  const n = Number(r ?? 1);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

/** A character counts as set up when it has a weapon equipped — the same bar Riley's loadouts set. */
export const isSetUp = (characterData: Record<string, any> | undefined): boolean => Boolean(characterData?.weapon);

let rotationId = 0;
const withIds = (actions: any[]): any[] => actions.map((a) => ({ ...a, id: a.id ?? `rr-${rotationId++}`, buffs: a.buffs ?? [] }));

export interface RotationCandidate {
  name: string;
  source: RotationSource;
  rotation: CharacterRotationInput;
}

/** A wuwa_calc loop whose name lists a teammate the app has no character for (Lily, until the app shipped her with
 *  3.8: a kit in Riley's engine with no folder here). Its swaps follow a team nobody can field in this app, and as a best rotation it would put her name on
 *  /account, /my-rankings and /weapons — the rankings skip it. Since 2026-11-02 the generator ships no such loop (it
 *  renames one after a team the app can field, or leaves it out; wuwaCalcPresets.test.ts holds it to that), so this is
 *  the guard for a data set made by an older generator. */
export function namesTeammateOutsideApp(name: string | null | undefined): boolean {
  return parsePresetName(name).teammateKeys.some((key) => !isRosterCharacter(key));
}

/** Every rotation a character can be scored on: their own saved ones, the curated presets, wuwa_calc's loops (minus the
 *  ones played beside a teammate the app lacks, `namesTeammateOutsideApp`). A male Rover gets the loops of his kit: they
 *  are filed under the female key and the loader reads them for both (presets/index.ts). */
export async function rotationCandidates(id: string, characterData: Record<string, any>): Promise<RotationCandidate[]> {
  const out: RotationCandidate[] = [];
  for (const r of (characterData.rotations ?? []) as any[]) {
    if (!r?.actions?.length) continue;
    out.push({ name: r.name, source: "yours", rotation: { id: r.id ?? `yours-${out.length}`, name: r.name, description: r.description, duration: r.duration ?? null, actions: withIds(r.actions) } });
  }
  const chosen = (await getCharByName(id)) as Record<string, any> | null;
  for (const p of (chosen?.rotations ?? []) as any[]) {
    const actions = p?.data?.actions;
    if (!actions?.length) continue;
    out.push({ name: p.name, source: "curated", rotation: { id: `curated-${out.length}`, name: p.name, description: p.description, duration: p.data?.duration ?? null, actions: withIds(actions) } });
  }
  for (const p of await loadWuwaCalcRotationPresets(id)) {
    const actions = (p.data as any)?.actions;
    if (!actions?.length || namesTeammateOutsideApp(p.name)) continue;
    out.push({ name: p.name, source: "wuwa_calc", rotation: { id: `wuwa-${out.length}`, name: p.name, description: p.description, duration: null, actions: withIds(actions) } });
  }
  return out;
}

/** One rotation's crit luck on this build: every attack's hits rolled apart (critLuck/appHits.ts). The mean is the
 *  calculator's own average for the rotation. */
export async function rotationRange(rotation: CharacterRotationInput, id: string, characters: Record<string, any>, enemy: TeamEnemyConfig, echoes: any[]): Promise<NonNullable<RotationScore["range"]>> {
  const result = await calcCharacterRotationDamage(rotation, null, id, characters, enemy, echoes);
  const r = damageRange(hitsOfAttacks(result.attacks), { seed: `${id}|${rotation.name}` });
  return { p10: r.p10, p50: r.p50, p90: r.p90, sd: r.sd, method: r.method };
}

export async function scoreRotation(rotation: CharacterRotationInput, id: string, characters: Record<string, any>, enemy: TeamEnemyConfig, echoes: any[]): Promise<Omit<RotationScore, "name" | "source">> {
  const result = await calcCharacterRotationDamage(rotation, null, id, characters, enemy, echoes);
  const agg = result.damageAggregation;
  const seconds = Number(rotation.duration);
  return {
    avgDamage: agg.avgDamage ?? 0,
    normalDamage: agg.normalDamage ?? 0,
    critDamage: agg.critDamage ?? 0,
    dps: Number.isFinite(seconds) && seconds > 0 ? (agg.avgDamage ?? 0) / seconds : null,
  };
}

/** A copy of the character with the next sequence node's chains enabled (first entry of a node when it has variants);
 *  null at S6 or when the kit lists no entry for the next node. */
export async function withNextSequence(id: string, characterData: Record<string, any>, sequence: number): Promise<Record<string, any> | null> {
  if (sequence >= 6) return null;
  const chosen = (await getCharByName(id)) as Record<string, any> | null;
  const defs: any[] = chosen?.resonanceChains ?? [];
  const next = sequence + 1;
  const seen = new Set<number>();
  const chains: Record<string, any> = { ...(characterData.resonanceChains ?? {}) };
  let changed = false;
  for (const def of defs) {
    const node = nodeOf(String(def?.key ?? ""));
    if (node !== next) continue;
    if (seen.has(node)) continue; // variants of the same node: only the base entry
    seen.add(node);
    chains[def.key] = { ...(chains[def.key] ?? {}), isEnabled: true, ...(def.hasStacks ? { stacks: def.maxStacks ?? chains[def.key]?.stacks ?? 1 } : {}) };
    changed = true;
  }
  return changed ? { ...characterData, resonanceChains: chains } : null;
}

/** A copy of the character AT sequence `target`: nodes up to it enabled (the base entry of a node with variants, entries already on kept), nodes above it off. */
export async function withSequence(id: string, characterData: Record<string, any>, target: number): Promise<Record<string, any>> {
  const chosen = (await getCharByName(id)) as Record<string, any> | null;
  const defs: any[] = chosen?.resonanceChains ?? [];
  const chains: Record<string, any> = { ...(characterData.resonanceChains ?? {}) };
  const enabledNodes = new Set<number>();
  for (const [key, value] of Object.entries(chains)) if (value?.isEnabled && nodeOf(key) && nodeOf(key) <= target) enabledNodes.add(nodeOf(key));
  const seen = new Set<number>();
  for (const def of defs) {
    const node = nodeOf(String(def?.key ?? ""));
    if (!node) continue;
    if (node > target) {
      if (chains[def.key]?.isEnabled) chains[def.key] = { ...chains[def.key], isEnabled: false };
      continue;
    }
    if (enabledNodes.has(node) || seen.has(node)) continue;
    seen.add(node);
    chains[def.key] = { ...(chains[def.key] ?? {}), isEnabled: true, ...(def.hasStacks ? { stacks: def.maxStacks ?? chains[def.key]?.stacks ?? 1 } : {}) };
  }
  return { ...characterData, resonanceChains: chains };
}

/** A copy of the character wielding `weaponKey` (default: the equipped one) at `refinement` (default: as stored, else R1). */
export function withWeapon(characterData: Record<string, any>, weaponKey: string | null, refinement?: number): Record<string, any> {
  const key = weaponKey ?? characterData.weapon;
  if (!key) return characterData;
  const prev = characterData.weapons?.[key] ?? {};
  return { ...characterData, weapon: key, weapons: { ...(characterData.weapons ?? {}), [key]: { ...prev, refinement: String(refinement ?? prev.refinement ?? 1) } } };
}

export interface WeaponOption {
  key: string;
  name: string;
  rarity: number;
}

/** Every weapon of the character's type, five-stars first. */
export async function weaponOptionsFor(id: string): Promise<WeaponOption[]> {
  const chosen = (await getCharByName(id)) as Record<string, any> | null;
  const type: string = chosen?.basic?.weapon ?? "Swords";
  const list = getWeaponsByType(type) as unknown as Record<string, Array<{ key: string; name: string }>>;
  const out: WeaponOption[] = [];
  for (const [bucket, rarity] of [["five", 5], ["four", 4], ["three", 3], ["two", 2], ["one", 1]] as const) {
    for (const w of list?.[bucket] ?? []) out.push({ key: w.key, name: w.name, rarity });
  }
  return out;
}

export interface WhatIfOptions {
  sequence?: number;
  /** a weapon key; undefined keeps the equipped weapon */
  weapon?: string;
  refinement?: number;
}

export interface WhatIfResult {
  label: string;
  avgDamage: number;
  /** the same rotation on the build as it is */
  base: number;
  gain: number;
  rotation: string;
}

/** One hypothetical build — sequence, weapon, refinement — scored on the same rotation as the character's real build. */
export async function whatIf(id: string, characters: Record<string, any>, inventoryEchoes: any[], rotation: CharacterRotationInput, options: WhatIfOptions): Promise<WhatIfResult> {
  const data = characters[id] ?? {};
  const base = await scoreRotation(rotation, id, characters, RANKING_ENEMY, inventoryEchoes);
  let hypo = data;
  if (options.sequence !== undefined && options.sequence !== sequenceOf(data)) hypo = await withSequence(id, hypo, options.sequence);
  if (options.weapon !== undefined || options.refinement !== undefined) hypo = withWeapon(hypo, options.weapon ?? null, options.refinement);
  const scored = await scoreRotation(rotation, id, { ...characters, [id]: hypo }, RANKING_ENEMY, inventoryEchoes);
  const label = `S${options.sequence ?? sequenceOf(data)} · ${hypo.weapon ? weaponDisplayName(hypo.weapon) : "no weapon"} R${refinementOf(hypo)}`;
  return { label, avgDamage: scored.avgDamage, base: base.avgDamage, gain: base.avgDamage > 0 ? scored.avgDamage / base.avgDamage - 1 : 0, rotation: rotation.name };
}

export function withRefineFive(characterData: Record<string, any>): Record<string, any> | null {
  const weapon = characterData.weapon;
  if (!weapon || refinementOf(characterData) >= 5) return null;
  return { ...characterData, weapons: { ...(characterData.weapons ?? {}), [weapon]: { ...(characterData.weapons?.[weapon] ?? {}), refinement: "5" } } };
}

export interface TeamCandidate {
  /** your team's id, or `curated:<name>` / `wuwa_calc:<name>` for a preset — the `TeamRank.id` it ranks under */
  id: string;
  name: string;
  source: RotationSource;
  team: { name: string; characterIds: string[]; actions: TeamRotationAction[]; duration: number | string | null; handoffs?: Record<string, string[]> | null; buildIds?: Array<string | null> };
}

/** Every team the roster can be scored on: your saved teams with actions (and their pinned builds: Build my team and
 *  Whole account pin what they save, and a slot's pin decides which build it runs), then the curated and wuwa_calc team
 *  presets, each kept when its three members exist in your data (members without a weapon are flagged by the scorer, not
 *  excluded; a Rover counts in either gender, `teamPresetForAccount`).
 *  `skipped` counts your own teams that could not run. */
export async function teamCandidatesOf(characters: Record<string, any>, teams: any[]): Promise<{ candidates: TeamCandidate[]; skipped: number }> {
  const wuwaTeams = await loadWuwaCalcTeamPresets();
  const candidates: TeamCandidate[] = [];
  let skipped = 0;
  const owned = (cids: Array<string | null>): cids is string[] => cids.length === 3 && cids.every((c) => !!c && !!characters[c]);
  for (const t of teams ?? []) {
    if (!t?.actions?.length || !owned(t.characterIds ?? [])) { skipped += 1; continue; }
    candidates.push({ id: t.id, name: t.name, source: "yours", team: { name: t.name, characterIds: t.characterIds, buildIds: t.buildIds, actions: t.actions, duration: t.duration ?? null, handoffs: t.handoffs ?? null } });
  }
  for (const [source, list] of [["curated", teamRotationPresets], ["wuwa_calc", wuwaTeams]] as const) {
    for (const stock of list) {
      // the presets name a Rover by the female key; the account may play the male form (one kit, two keys)
      const p = teamPresetForAccount(stock, characters);
      const actions = (p.data.actions ?? []) as TeamRotationAction[];
      if (!actions.length || !owned(p.data.characterIds)) continue;
      candidates.push({ id: `${source}:${p.name}`, name: p.name, source, team: { name: p.name, characterIds: p.data.characterIds as string[], actions, duration: p.data.duration ?? null, handoffs: (p.data as { handoffs?: Record<string, string[]> }).handoffs ?? null } });
    }
  }
  return { candidates, skipped };
}

/** One team scored the way the rankings score it: builds and team buffs from its real members (`autoTeamBuffs`), then
 *  `calcTeamRotationDamage` against `enemy`. Throws when the engine cannot run the team. */
export async function scoreTeamCandidate(
  c: TeamCandidate,
  characters: Record<string, any>,
  inventoryEchoes: any[],
  options: { autoTeamBuffs?: boolean; enemy?: TeamEnemyConfig } = {},
): Promise<TeamRank> {
  const enemy = options.enemy ?? RANKING_ENEMY;
  const resolution = await resolveTeamCharacters(c.team, characters, inventoryEchoes, { auto: options.autoTeamBuffs ?? true, enemyConfig: enemy });
  const result = await calcTeamRotationDamage(
    { ...c.team, buildIds: resolution.buildIds }, // auto: baked into the records, so nulls; team buffs off: the team's own pins
    resolution.characters,
    enemy,
    inventoryEchoes,
  );
  const seconds = Number(c.team.duration);
  return {
    id: c.id,
    name: c.name,
    source: c.source,
    characterIds: c.team.characterIds,
    avgDamage: result.total.avgDamage ?? 0,
    perSlot: c.team.characterIds.map((cid) => result.perCharacter[cid]?.damageAggregation?.avgDamage ?? 0),
    dps: Number.isFinite(seconds) && seconds > 0 ? result.dps?.avg ?? null : null,
    unarmed: c.team.characterIds.filter((cid) => !isSetUp(characters[cid])),
  };
}

export async function rankRoster(
  characters: Record<string, any>,
  inventoryEchoes: any[],
  teams: any[],
  options: RankOptions = {},
): Promise<RosterRanking> {
  const enemy = RANKING_ENEMY;
  const ids = Object.keys(characters ?? {}).filter((id) => isSetUp(characters[id])).sort();
  const { candidates: teamCandidates, skipped } = await teamCandidatesOf(characters, teams);
  let teamsSkipped = skipped;
  const total = ids.length + teamCandidates.length;
  let done = 0;
  const progress = (label: string): void => options.onProgress?.(done, total, label);

  const characterRanks: CharacterRank[] = [];
  let kitMissing = false;
  const scoreCharacters = async (): Promise<void> => {
    for (const id of ids) {
      const data = characters[id] ?? {};
      let name: string;
      try {
        // the roster's label ("Rover Aero (Female)"), never the kit's internal name ("RoverAeroFemale" for both genders)
        const kit = (await getCharByName(id)) as any;
        name = characterDisplayName(id) || kit?.basic?.name || id;
      } catch {
        done += 1;
        kitMissing ||= isRosterCharacter(id); // the roster offers them, so the kit failed to load; any other id fails every time
        continue; // not a character this app knows
      }
      progress(name);
      const rank: CharacterRank = {
        id,
        name,
        sequence: sequenceOf(data),
        refinement: refinementOf(data),
        weapon: data.weapon ?? null,
        rotationsEvaluated: 0,
        best: null,
        bestRotation: null,
        rotations: [],
        nextSequence: null,
        refineFive: null,
        errors: [],
      };
      let bestCandidate: RotationCandidate | null = null;
      try {
        const candidates = await rotationCandidates(id, data);
        for (const c of candidates) {
          try {
            const score = await scoreRotation(c.rotation, id, characters, enemy, inventoryEchoes);
            const entry: RotationScore = { name: c.name, source: c.source, ...score };
            rank.rotations.push(entry);
            rank.rotationsEvaluated += 1;
            if (!rank.best || entry.avgDamage > rank.best.avgDamage) { rank.best = entry; rank.bestRotation = c.rotation; bestCandidate = c; }
          } catch (err) {
            rank.errors.push(`${c.name}: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
        rank.rotations.sort((a, b) => b.avgDamage - a.avgDamage);
        if (rank.best && bestCandidate) {
          try {
            rank.best.range = await rotationRange(bestCandidate.rotation, id, characters, enemy, inventoryEchoes);
          } catch { /* the range is extra: the average stands without it */ }
        }
        if (options.investment && rank.best && bestCandidate) {
          const base = rank.best.avgDamage;
          const nextData = await withNextSequence(id, data, rank.sequence);
          if (nextData && base > 0) {
            try {
              const s = await scoreRotation(bestCandidate.rotation, id, { ...characters, [id]: nextData }, enemy, inventoryEchoes);
              rank.nextSequence = { label: `S${rank.sequence + 1}`, avgDamage: s.avgDamage, gain: s.avgDamage / base - 1 };
            } catch { /* estimate only */ }
          }
          const r5Data = withRefineFive(data);
          if (r5Data && base > 0) {
            try {
              const s = await scoreRotation(bestCandidate.rotation, id, { ...characters, [id]: r5Data }, enemy, inventoryEchoes);
              rank.refineFive = { label: "R5", avgDamage: s.avgDamage, gain: s.avgDamage / base - 1 };
            } catch { /* estimate only */ }
          }
        }
      } catch (err) {
        rank.errors.push(err instanceof Error ? err.message : String(err));
      }
      characterRanks.push(rank);
      done += 1;
      options.onProgress?.(done, total, name, { kind: "character", rank });
      if (options.yieldToUi !== false) await yieldNow();
    }
  };

  const teamRanks: TeamRank[] = [];
  const scoreTeams = async (): Promise<void> => {
    for (const c of teamCandidates) {
      progress(c.name);
      let teamRank: TeamRank | null = null;
      try {
        teamRank = await scoreTeamCandidate(c, characters, inventoryEchoes, { autoTeamBuffs: options.autoTeamBuffs, enemy });
        teamRanks.push(teamRank);
      } catch {
        teamsSkipped += 1;
      }
      done += 1;
      if (teamRank) options.onProgress?.(done, total, c.name, { kind: "team", rank: teamRank });
      if (options.yieldToUi !== false) await yieldNow();
    }
  };

  for (const score of options.teamsFirst ? [scoreTeams, scoreCharacters] : [scoreCharacters, scoreTeams]) await score();
  characterRanks.sort((a, b) => (b.best?.avgDamage ?? -1) - (a.best?.avgDamage ?? -1));
  teamRanks.sort((a, b) => b.avgDamage - a.avgDamage);
  progress("done");
  const incomplete = kitMissing || teamsSkipped > skipped || characterRanks.some((c) => c.errors.length > 0);
  return { enemy, characters: characterRanks, teams: teamRanks, teamsSkipped, computedAt: new Date().toISOString(), ...(incomplete ? { incomplete } : {}) };
}
