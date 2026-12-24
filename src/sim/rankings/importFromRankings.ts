// Wuthering Tools+: "make all of the rotations importable" — turn the team a
// Rankings detail page shows (any team, any solver state, any picks) into a
// Team Rotation in this app, and optionally each member's steady-state loop
// into that character's saved rotations. Riley's engine runs in-page (traced)
// and castMapper.ts maps the executed casts onto this app's attack keys.
//
// Two halves (2026-09-14): `prepareTeamImport()` turns a traced run into plain
// data — name, actions, the enemy settings the run held, each member's loop —
// with no store or page in sight, so the headless CLI (`sync-teams`,
// syncTeamsHeadless.ts) shares it; `importTeamFromRankings()` is the browser
// path that resolves the run from the page model and writes the stores.
import { allCharactersList, getCharByName } from "../../characters/characters";
import { mainEchoesData } from "../../echoes/index";
import { randomString } from "../../utils/strings";
import { DEFAULT_ENEMY_BASE_DEF } from "@wutheringtools/formulas";
import { resolveEnemyBaseDef } from "../../enemies/defenseLevel";
import { wuwaCalcTeamName } from "../presets/presetName";
import { spreadLabel } from "../display/numberBasis";
import { accountKeyOf, sameKit } from "./rileyNames";
import { refinementOf, sequenceOf } from "../myRankings/rankRoster";
import type { TeamOriginFields } from "../syncNotice/teamOrigin";
import { isWrittenTeamName } from "../syncNotice/teamName";
import { openStampOf, stampOrigin } from "../syncNotice/teamState";
import { runTeamOrRefuse } from "../engine/rileyRun";
import {
  OVERRIDES,
  appKeyOf,
  appRowsOf,
  attachRage,
  echoRowsOf,
  emptyReport,
  enemyConfigOf,
  finishTicks,
  fusionBurstCapOf,
  handoffsOf,
  knownRatios,
  toActions,
  type AppRow,
  type Cast,
  type EchoRows,
  type EnemyStacks,
  type MapReport,
  type MappedAction,
  type TickState,
} from "./castMapper";

import { readTracedRun, type TracedTeam } from "./tracedTeam";
export { completeRotations, cutOfHit, loopChangesAt, loopSecondsOf } from "./tracedTeam";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface RankingsMods {
  teamrun: any;
  solver: any;
  model: any;
  /** @skittle/engine/def/stats (engine/stats before c37c7f4) — CAST_NAME / NODE_NAME turn the engine's enum numbers into names */
  stats: any;
}

/** The engine modules a prepared import needs — no page model, so the CLI hands in the fork's engine directly. `subs` /
 *  `model.filters.subs` is the substat spread the run used: the description the import writes names it. */
export type EngineMods = Pick<RankingsMods, "teamrun" | "solver" | "stats"> & { subs?: string | null; model?: any };

export interface ImportOptions {
  /** also append each member's loop to that character's saved rotations (characters set up in this app only) */
  characterRotations?: boolean;
  /** update this saved team in place — actions, enemy settings, and the name while it is one the
   *  site wrote (syncNotice/teamName.ts) — instead of creating a new team ("Sync my teams", syncTeams.ts) */
  replaceTeamId?: string;
}

export interface ImportedAction {
  slot: number;
  key: string;
  count: number;
  mainEcho?: string;
  /** a negative-status tick's stack count */
  stacks?: number;
}

export interface PreparedMember {
  name: string;
  key: string;
  slot: number;
  sequence: number;
  refinement: number;
  weapon: string;
  /** the sequence levels at which this member's loadout switches to another declared loop (Riley's `rotationAt`) */
  loopChangesAt: number[];
  /** the first such level above the sequence this run used — null when no higher sequence changes the loop */
  nextLoopChange: number | null;
}

export type TeamAction = Record<string, unknown> & { slot: number; order: number; key: string; type: string; count: number; mainEcho?: string; negativeStatusStacks?: number };

export interface PreparedTeam {
  teamName: string;
  description: string;
  /** Riley's team DPS for the run (his "adjusted DPR", DPS × 26, before his 7bcbb24) */
  total: number;
  /** app character keys in slot order (main DPS first) */
  keys: string[];
  /** the interleaved steady-state loop, slot-indexed against `keys`, merged and ordered 1..n */
  actions: TeamAction[];
  /** Riley's target (level 100 / 20 % RES) plus the negative-status stacks the run held */
  enemyConfig: Record<string, unknown>;
  /** the stack fields the run set above zero */
  enemySeen: Partial<EnemyStacks>;
  /** who each member hands off to after their Outro (app keys) — what the team-buff derivation reads for
   *  "incoming Resonator" buffs (src/sim/teamContext) */
  handoffs: Record<string, string[]>;
  members: PreparedMember[];
  statuses: string[];
  notPorted: string[];
  /** the loop's length in seconds — Riley's rotation time for the run (the last loop's frames / 60, the "25.1s" his
   *  table shows); the app's DPS reads a rotation's `duration`. Null on an engine before the frame-accurate one */
  duration: number | null;
  /** each member's own loop as a character rotation (no actions when nothing mapped), timed as the team's loop */
  rotations: Array<{ name: string; key: string; rotationName: string; description: string; duration: number | null; actions: MappedAction[] }>;
}

export interface ImportResult {
  teamId: string;
  teamName: string;
  actions: number;
  /** the actions written, slot-indexed against the team's characterIds */
  actionList: ImportedAction[];
  /** true when an existing team was updated in place */
  replaced: boolean;
  members: string[];
  memberDetails: PreparedMember[];
  enemyConfig: Record<string, unknown>;
  enemySeen: Partial<EnemyStacks>;
  characterRotationsSaved: string[];
  characterRotationsSkipped: string[];
  notPorted: string[];
  statuses: string[];
  /** the loop's length in seconds written to the team (`PreparedTeam.duration`) */
  duration: number | null;
}

/** Riley's engine scores against a level-100 target with a flat 20% resistance. */
export const ENEMY = {
  enemyLevel: 100,
  enemyResist: 0.2,
  enemyType: "Calamity",
  enemyBrowserKey: null,
  spectroFrazzleStacks: 0,
  aeroErosionStacks: 0,
  havocBaneStacks: 0,
  fusionBurstStacks: 0,
  electroFlareStacks: 0,
  electroRageStacks: 0,
  glacioChafeStacks: 0,
  strainStacks: 0,
};

/** The run's enemy settings, for a saved team: they replace the enemy the team had, its Defense Level and a resistance
 *  table per attribute included. Ryan's panel (#775) writes that table whenever a mixed team picks an enemy, and it wins over
 *  `enemyResist`: left behind, a synced team kept the old enemy's resistances under "no enemy selected, 20 %". The base
 *  DEF of a picked 4.0 enemy (none at Defense Level 1, 1600 at 3) stays with the team the same way. Both are written only
 *  over a team that has another value: a field added to every team would read as "this team has moved". */
export const enemyConfigForTeam = (run: Record<string, unknown>, had: Record<string, unknown> | null | undefined): Record<string, unknown> => ({
  ...run,
  ...(had?.enemyResistByElement ? { enemyResistByElement: null } : {}),
  ...(resolveEnemyBaseDef(had?.enemyBaseDef) !== DEFAULT_ENEMY_BASE_DEF ? { enemyBaseDef: DEFAULT_ENEMY_BASE_DEF } : {}),
});

/** How the enemy panel names each stack field. */
export const STACK_LABEL: Record<keyof EnemyStacks, string> = {
  spectroFrazzleStacks: "Spectro Frazzle",
  aeroErosionStacks: "Aero Erosion",
  havocBaneStacks: "Havoc Bane",
  fusionBurstStacks: "Fusion Burst",
  electroFlareStacks: "Electro Flare",
  electroRageStacks: "Electro Rage",
  glacioChafeStacks: "Glacio Chafe",
  strainStacks: "Tune Strain",
};

interface Hit {
  member: string;
  enemy: boolean;
  cast: Cast;
}

const cleanAction = (a: MappedAction): Record<string, unknown> => {
  const out: Record<string, unknown> = { order: a.order, key: a.key, type: a.type, count: a.count, buffs: [], isDisabled: false };
  if (a.mainEcho) {
    out.mainEcho = a.mainEcho;
    out.mainEchoRank = a.mainEchoRank ?? 5;
  }
  if (a.negativeStatusStacks != null) out.negativeStatusStacks = a.negativeStatusStacks;
  if (a.electroRageStacks != null) out.electroRageStacks = a.electroRageStacks;
  if (a.buffs.length) out.buffs = a.buffs.map((b) => ({ ...b }));
  if (a.advancedConfig) out.advancedConfig = { buffs: Object.fromEntries(Object.entries(a.advancedConfig.buffs).map(([k, v]) => [k, { ...v }])) };
  return out;
};

/** the action-level multiplier a row carries, for its identity */
const multOf = (a: { buffs?: unknown }): string => JSON.stringify((Array.isArray(a.buffs) ? a.buffs : []).map((b: any) => [b.modifier, b.modifierValue]));

const investmentTag = (m: { sequence: number; refinement: number }): string => `S${m.sequence}R${m.refinement}`;

/** Is this a team from Team rankings, by its name: does it say wuwa_calc where the importer or a stock team does? A name the
 *  player typed around that still counts; whether a sync may REPLACE the name is syncNotice/teamName.ts. "… (wuwa_calc)"
 *  (`wuwaCalcTeamName`), the older "wuwa_calc …", or a stock team's "… (wuwa_calc t307)". */
export const isGeneratedTeamName = (name: string | null | undefined): boolean =>
  /^wuwa_calc /.test(name ?? "") || /\(wuwa_calc t\d+\)/.test(name ?? "") || /\(wuwa_calc\)\s*$/.test(name ?? "");

/** Two team actions that merge into one row: same slot, attack, main echo and (for a status tick) stack count. */
export const sameAction = (
  a: { slot: number; key: string; mainEcho?: string | null; negativeStatusStacks?: number | null; buffs?: unknown; advancedConfig?: unknown },
  b: { slot: number; key: string; mainEcho?: string | null; negativeStatusStacks?: number | null; buffs?: unknown; advancedConfig?: unknown },
): boolean =>
  a.slot === b.slot && a.key === b.key && (a.mainEcho ?? null) === (b.mainEcho ?? null) && (a.negativeStatusStacks ?? null) === (b.negativeStatusStacks ?? null)
  && multOf(a) === multOf(b) && Boolean(a.advancedConfig) === Boolean(b.advancedConfig);

const stacksLabel = (seen: Partial<EnemyStacks>): string =>
  (Object.keys(STACK_LABEL) as Array<keyof EnemyStacks>).filter((k) => seen[k]).map((k) => `${STACK_LABEL[k]} ${seen[k]}`).join(", ");

/** A traced run (`runTeam(..., true)`) as plain import data (`prepareTracedTeam`). */
export async function prepareTeamImport(mods: EngineMods, traced: any): Promise<PreparedTeam> {
  // a team that cannot be imported is refused before its run is read
  refuseUnreleased((traced.members as any[]).map((m) => appKeyOf(m.name)));
  return prepareTracedTeam(readTracedRun(mods, traced), mods.subs ?? mods.model?.filters?.subs);
}

/** A character the app has not released (Suoming until Ryan's #655, 2026-10-24: her folder loaded, her registry entry was
 *  commented out) would land in a team the app cannot pick for. Names nobody: an unreleased resonator is not said on any
 *  page (the seam's skip reads the same, rileyRun.ts UNRELEASED_MESSAGE). */
function refuseUnreleased(keys: string[]): void {
  if (notInApp(keys).length) throw new Error("This team has a resonator the game has not released yet, so it can't be imported.");
}

/** A read run (tracedTeam.ts) as plain import data: the interleaved loop mapped onto this app's attack keys, the enemy
 *  settings the run held, each member's own loop. `subs`: the substat spread the run used, which the description names.
 *  Nothing here touches a store or the page. */
export async function prepareTracedTeam(traced: TracedTeam, subs?: string | null): Promise<PreparedTeam> {
  const members = traced.members;
  const names: string[] = members.map((m) => m.name);
  const keys = names.map(appKeyOf);

  refuseUnreleased(keys);
  const rowsByKey = new Map<string, AppRow[]>();
  for (const k of new Set(keys)) {
    let data: Record<string, unknown> | null = null;
    try {
      data = (await getCharByName(k)) as Record<string, unknown>;
    } catch {
      data = null;
    }
    if (!data) throw new Error(`${names[keys.indexOf(k)]} is not in this app yet, so this team can't be imported.`);
    rowsByKey.set(k, appRowsOf(data));
  }
  const echoRows: Record<string, EchoRows> = echoRowsOf(mainEchoesData as never);
  // per-hit mapping below: give each Flare tick its Rage count first (attachRage works on a whole loop)
  const loopCasts = attachRage(traced.loop.map((h) => traced.casts[h.cast]!));
  const loop: Hit[] = traced.loop.map((h, i) => ({ member: h.member, enemy: h.enemy, cast: loopCasts[i]! }));

  // kit multipliers per member, pooled over every cast of this run (what map_rotations does per resonator)
  const ratiosByName = new Map<string, Set<number>>();
  for (const name of names) {
    const casts = (traced.own[name] ?? []).map((i) => traced.casts[i]!);
    ratiosByName.set(name, knownRatios(casts, rowsByKey.get(appKeyOf(name))!, OVERRIDES[name] ?? {}));
  }

  // slot 0 is the carry, like the curated presets
  const mainIndex = Math.max(0, members.findIndex((m) => m.mainDps));
  const slotOrder = [mainIndex, ...members.map((_, i) => i).filter((i) => i !== mainIndex)];
  const slotOf = (name: string): number => slotOrder.indexOf(names.indexOf(name));

  // one hit at a time so the slots interleave as the engine ran them; one report + tick state per member across
  // those calls, so a row that stands for N ticks is settled once the whole loop has been seen (finishTicks)
  const raw: Array<{ slot: number; action: MappedAction }> = [];
  const reports = new Map<string, { report: MapReport; ticks: TickState }>();
  const fbCap = fusionBurstCapOf(loop.map((h) => h.cast));
  for (const h of loop) {
    if (h.enemy) continue;
    const r = reports.get(h.member) ?? { report: emptyReport(), ticks: new Map() };
    reports.set(h.member, r);
    const acts = toActions([h.cast], rowsByKey.get(appKeyOf(h.member))!, echoRows, OVERRIDES[h.member] ?? {}, r.report, ratiosByName.get(h.member), r.ticks, fbCap);
    for (const a of acts) raw.push({ slot: slotOf(h.member), action: a });
  }
  const notPorted = new Set<string>();
  const statuses = new Set<string>();
  for (const [member, r] of reports) {
    finishTicks(r.ticks, r.report);
    for (const u of r.report.unmatched) notPorted.add(`${member}: ${u.replace(/ \(.*\)$/, "")}`);
    for (const s of r.report.status) statuses.add(s.replace(/^\d+x /, ""));
  }
  const teamActions: TeamAction[] = raw.map(({ slot, action }) => ({ slot, ...cleanAction(action) }) as TeamAction);
  const merged: TeamAction[] = [];
  for (const a of teamActions) {
    const last = merged[merged.length - 1];
    if (last && sameAction(last, a)) last.count += a.count;
    else merged.push({ ...a });
  }
  merged.forEach((a, i) => (a.order = i + 1));

  // the enemy settings the loop ran under: every member's casts in execution order, with the debuffs held
  const enemyStacks = enemyConfigOf(loop.filter((h) => !h.enemy).map((h) => h.cast));
  const enemySeen: Partial<EnemyStacks> = {};
  for (const k of Object.keys(enemyStacks) as Array<keyof EnemyStacks>) if (enemyStacks[k]) enemySeen[k] = enemyStacks[k];
  const enemyConfig = { ...ENEMY, ...enemyStacks };
  const handoffs = handoffsOf(loop);

  const tags = members.map(investmentTag);
  const dpsTag = tags[mainIndex];
  const otherTags = [...new Set(tags.filter((_, i) => i !== mainIndex))];
  const tag = otherTags.every((t) => t === dpsTag) ? dpsTag : `${dpsTag} DPS · ${otherTags.join("/")} team`;
  const ordered = slotOrder.map((i) => names[i]);
  const teamName = wuwaCalcTeamName(ordered[0]!, ordered.slice(1), tag);
  const spec = slotOrder
    .map((i) => `${names[i]} ${tags[i]} ${members[i].weapon}, ${members[i].echo}, ${members[i].mainStats}`)
    .join("; ");
  // the spread the run used, named: a team DPS on ChemX32 reads 16 % under the same team on the player's echoes
  const spread = spreadLabel(subs);
  let description = `Imported from the Team Rankings page (Riley31415/wuwa_calc): ${Math.round(traced.total).toLocaleString()} team DPS on ${spread} against a level 100 target with 20% RES. Slots: ${spec}. One steady-state loop, the three rotations interleaved as the engine ran them. Tune Breaks are not actions here.`;
  if (Object.keys(enemySeen).length) description += ` Enemy settings from the run: ${stacksLabel(enemySeen)}.`;
  if (statuses.size) description += ` Negative-status ticks in the loop (pressed as negative-status actions at the tick's stack count): ${[...statuses].join(", ")}.`;
  if (notPorted.size) description += ` Not ported (no matching action in this app): ${[...notPorted].join(", ")}.`;

  const memberDetails: PreparedMember[] = members.map((m, i) => {
    const changes = m.loopChangesAt;
    return {
      name: names[i],
      key: keys[i],
      slot: slotOf(names[i]),
      sequence: m.sequence,
      refinement: m.refinement,
      weapon: m.weapon,
      loopChangesAt: changes,
      nextLoopChange: changes.find((n) => n > m.sequence) ?? null,
    };
  });

  const { duration } = traced;
  const rotations: PreparedTeam["rotations"] = [];
  for (let i = 0; i < members.length; i++) {
    const name = names[i];
    const k = keys[i];
    const casts: Cast[] = [];
    for (const h of loop) {
      if (h.member !== name || h.enemy) continue;
      const last = casts[casts.length - 1];
      if (last && last.name === h.cast.name) last.count += 1;
      else casts.push({ ...h.cast, count: 1 });
    }
    const report = emptyReport();
    const actions = toActions(casts, rowsByKey.get(k)!, echoRows, OVERRIDES[name] ?? {}, report, ratiosByName.get(name));
    const others = names.filter((n) => n !== name);
    rotations.push({
      name,
      key: k,
      rotationName: `${name} ${tags[i]} ${members[i].weapon} · ${others.join(" + ")} · ${tag} (wuwa_calc)`,
      description: `Steady-state loop from the Team Rankings page (Riley31415/wuwa_calc): ${tags[i]}, ${members[i].weapon}, ${members[i].echo}, main stats ${members[i].mainStats}; team ${ordered.join(" + ")}, ${Math.round(traced.total).toLocaleString()} team DPS on ${spread}.${report.unmatched.length ? ` Not ported: ${report.unmatched.map((u) => u.replace(/ \(.*\)$/, "")).join(", ")}.` : ""}`,
      duration,
      actions,
    });
  }

  return {
    teamName,
    description,
    total: traced.total,
    keys: slotOrder.map((i) => keys[i]),
    actions: merged,
    enemyConfig,
    enemySeen,
    handoffs,
    members: memberDetails,
    statuses: [...statuses],
    notPorted: [...notPorted],
    duration,
    rotations,
  };
}

/** A prepared team's actions re-pointed at the slots an existing team holds those characters in; null when the
 *  existing team does not hold the same three resonators. A Rover is matched in either gender (`sameKit`): the run
 *  names her by the female key, and a male Rover's team holds him under his own. */
export function reslotActions(prepared: PreparedTeam, characterIds: Array<string | null>): TeamAction[] | null {
  const slotIn = prepared.keys.map((k) => characterIds.findIndex((id) => !!id && sameKit(id, k)));
  if (slotIn.some((s) => s < 0) || new Set(slotIn).size !== slotIn.length) return null;
  return prepared.actions.map((a) => ({ ...a, slot: slotIn[a.slot] }));
}

/**
 * A prepared team under other keys for the same three: `keyFor` gives each of its keys the one to write, and the
 * members, the handoffs (keyed by character) and each member's own loop follow. The actions name slots, so they are
 * untouched. The prepared team itself when nothing changes; never mutated.
 *
 * Why (2026-11-16, second check of 52cdb575): Riley has one Rover per element and everything read off his run names her
 * by the female key, while an account holds one form. A male Rover's team could not be synced ("does not hold the same
 * three characters as the rankings row") and a fresh import made a team of the form the account does not have.
 */
export function rekeyPrepared(prepared: PreparedTeam, keyFor: (key: string) => string): PreparedTeam { // eslint-disable-line no-unused-vars -- the parameter of a function type
  const renamed = new Map(prepared.keys.map((k) => [k, keyFor(k)]));
  if ([...renamed].every(([from, to]) => from === to)) return prepared;
  const re = (k: string): string => renamed.get(k) ?? k;
  return {
    ...prepared,
    keys: prepared.keys.map(re),
    handoffs: Object.fromEntries(Object.entries(prepared.handoffs).map(([from, to]) => [re(from), (to ?? []).map(re)])),
    members: prepared.members.map((m) => ({ ...m, key: re(m.key) })),
    rotations: prepared.rotations.map((r) => ({ ...r, key: re(r.key) })),
  };
}

/** A prepared team as this account fields it: a Rover under the form the account plays (`accountKeyOf`). */
export const preparedForAccount = (prepared: PreparedTeam, characters: Record<string, any> | null | undefined): PreparedTeam => // eslint-disable-line @typescript-eslint/no-explicit-any
  rekeyPrepared(prepared, (k) => accountKeyOf(k, characters));

/** A prepared team under the keys a saved team holds its three by; null when that team does not hold the same three. */
export function preparedForTeam(prepared: PreparedTeam, characterIds: Array<string | null>): PreparedTeam | null {
  const held = (k: string): string | null => characterIds.find((id): id is string => !!id && sameKit(id, k)) ?? null;
  if (!reslotActions(prepared, characterIds)) return null;
  return rekeyPrepared(prepared, (k) => held(k) ?? k);
}

/**
 * The characters a saved team is synced under: a Rover the account holds only in the other gender goes under the form it
 * plays (`accountKeyOf`), everyone else and every slot stays. A team saved before the import knew the two forms
 * (2026-11-16) still names the female Rover on a male Rover's account; the sync kept that key, so the member had no
 * weapon, echoes or buffs to score and the synced team read low (2026-12-20: 214,675 DPS where the worn build gives
 * 250,908).
 */
export function teamIdsForAccount(characterIds: Array<string | null>, characters: Record<string, any> | null | undefined): Array<string | null> { // eslint-disable-line @typescript-eslint/no-explicit-any
  return characterIds.map((id) => {
    const key = id ? accountKeyOf(id, characters) : id;
    return key && characters?.[key] ? key : id;
  });
}

/** The report's view of written actions: slot, attack, count, main echo, a tick's stack count. */
export const toImportedActions = (actions: TeamAction[]): ImportedAction[] =>
  actions.map((a) => ({
    slot: a.slot,
    key: a.key,
    count: a.count,
    ...(a.mainEcho ? { mainEcho: a.mainEcho } : {}),
    ...(a.negativeStatusStacks != null ? { stacks: a.negativeStatusStacks } : {}),
  }));

/** The app keys among `keys` the app does not list (`allCharactersList`) — a kit shipped ahead of its release. */
export function notInApp(keys: string[]): string[] {
  const listed = new Set(allCharactersList.map((c) => c.key));
  return [...new Set(keys.filter((k) => !listed.has(k)))];
}

/** The character rotation record a prepared member loop becomes (ids fresh, order after the existing ones). */
export const toCharacterRotation = (r: PreparedTeam["rotations"][number], order: number): Record<string, unknown> => ({
  id: randomString(),
  name: r.rotationName,
  description: r.description,
  duration: r.duration ?? null,
  order,
  actions: r.actions.map((a) => ({ ...cleanAction(a), id: randomString() })),
});

/** A character's loops with this one in: over the loop of the same name (its id and place kept), else at the end. A
 *  team imported again used to append a second copy of every member's loop. */
export function withLoop(rotations: readonly any[], r: PreparedTeam["rotations"][number]): any[] {
  const at = rotations.findIndex((x) => x?.name === r.rotationName);
  if (at < 0) return [...rotations, toCharacterRotation(r, rotations.length)];
  return rotations.map((x, i) => (i === at ? { ...toCharacterRotation(r, x.order ?? i), id: x.id } : x));
}

/** An action as the engine presses it: what a saved team keeps of it besides the player's own marks (ids, buffs, notes). */
const pressOf = (a: any): string => JSON.stringify([a.slot, a.key, a.count, a.mainEcho ?? null, a.negativeStatusStacks ?? null, a.electroRageStacks ?? null]);

/** The saved team this one would be a second copy of: the same three resonators pressing the same rotation, whatever it is
 *  called now; null where there is none (another tier's or an older engine's rotation of the three is another team). */
export function savedCopyOf<T extends { characterIds?: Array<string | null> | null; actions?: any[] | null }>(prepared: PreparedTeam, teams: readonly T[]): T | null {
  return (
    teams.find((t) => {
      if (t.actions?.length !== prepared.actions.length) return false;
      const own = reslotActions(prepared, t.characterIds ?? []);
      return !!own && own.every((a, i) => pressOf(a) === pressOf(t.actions![i]));
    }) ?? null
  );
}

/** What a Sync rewrites of a saved team, as one string: its members' keys (a Rover's form), its actions (without their ids, fresh on every import), enemy
 *  settings, rotation time and handoffs. */
export const syncedContent = (team: any): string =>
  JSON.stringify([team?.characterIds ?? null, (team?.actions ?? []).map(({ id: _id, ...a }: any) => a), team?.enemyConfig ?? null, team?.duration ?? null, team?.handoffs ?? null]);

/** Did a Sync move what the team scores? (`before` = `syncedContent` ahead of the write) */
export const syncMoved = (before: string, team: any): boolean => before !== syncedContent(team);

/** A run of the page, traced where the table's was not, as plain import data. */
export const preparedOf = async (mods: RankingsMods, run: any): Promise<PreparedTeam> =>
  prepareTeamImport(mods, run.rotationLines ? run : runTeamOrRefuse(mods.teamrun, run.teamKey, run.members, run.combo, true));

/** The browser path: resolve the run from the page model, prepare it, write the stores. */
export async function importTeamFromRankings(mods: RankingsMods, key: string, options: ImportOptions = {}): Promise<ImportResult> {
  let run = mods.model.results.get(key);
  if (!run) {
    // a row the table solved but never ran (Sync my teams): run it traced here, as the detail page would
    const row = mods.model.rowFromKey(key);
    if (!row) throw new Error("This team has not been run yet — open its detail page first.");
    // a run his engine stops (since his f63d70a: a press not valid at this state) names the team and why
    run = runTeamOrRefuse(mods.teamrun, row.teamKey, row.members, row.combo, true);
    mods.model.results.set(key, run);
  }
  let prepared = await preparedOf(mods, run);

  // the stores load here, not at the top: they pull lodash through a CJS named import that tsx cannot resolve,
  // and the headless CLI shares this module for `prepareTeamImport` (syncTeamsHeadless.ts)
  const [{ useTeamRotationsStore }, { useCharacterStore }] = await Promise.all([import("../../stores/teamRotations"), import("../../stores/character")]);
  const teamStore = useTeamRotationsStore();
  const characterStore = useCharacterStore();
  let team: { id: string; name: string };
  let written: TeamAction[] = prepared.actions;
  if (options.replaceTeamId) {
    const existing = (teamStore.teams as any[]).find((t) => t.id === options.replaceTeamId);
    if (!existing) throw new Error("The team to update no longer exists.");
    const before = syncedContent(existing);
    // the saved team keeps its members' keys (a male Rover's is his own) and its slot order: re-point every action at
    // the slot that character holds there
    const ids = teamIdsForAccount(existing.characterIds as Array<string | null>, characterStore.characters as Record<string, any>);
    const forTeam = preparedForTeam(prepared, ids);
    const reslotted = forTeam && reslotActions(forTeam, ids);
    if (!forTeam || !reslotted) throw new Error(`${existing.name} does not hold the same three resonators as the rankings row.`);
    prepared = forTeam;
    written = reslotted;
    if (ids.some((id, i) => id !== existing.characterIds[i])) existing.characterIds = ids;
    teamStore.setTeamActions(existing.id, written.map((a) => ({ ...a, id: randomString(12) })));
    teamStore.setTeamEnemyConfig(existing.id, enemyConfigForTeam(prepared.enemyConfig, existing.enemyConfig));
    if (prepared.duration != null) teamStore.setTeamDuration(existing.id, prepared.duration);
    if (isWrittenTeamName(existing.name, ids)) teamStore.renameTeam(existing.id, prepared.teamName);
    // the store has no setters for these; the record is the store's own reactive object
    existing.description = prepared.description;
    existing.handoffs = prepared.handoffs;
    // the engine it was read from (src/sim/syncNotice), and when a Sync last moved it ("What moved" says so)
    if (syncMoved(before, existing)) existing.syncedAt = Date.now();
    stampOrigin(existing, characterStore.characters as Record<string, any>);
    team = existing;
  } else {
    // a new team is made of the characters this account has: a Rover in the form it plays
    prepared = preparedForAccount(prepared, characterStore.characters as Record<string, any>);
    team = teamStore.importTeam({
      name: prepared.teamName,
      characterIds: prepared.keys,
      buildIds: [null, null, null],
      actions: prepared.actions,
      duration: prepared.duration,
      enemyConfig: { ...prepared.enemyConfig },
      description: prepared.description,
      handoffs: prepared.handoffs,
    });
    // read at the account: its Team Cost, and each member at the sequence and rank the account has (a picked row is another
    // tier, which no change of the account makes older)
    const chars = characterStore.characters as Record<string, any>;
    const own = (m: PreparedMember): boolean => {
      const c = chars[accountKeyOf(m.key, chars)];
      return c?.weapon ? sequenceOf(c) === m.sequence && refinementOf(c) === m.refinement : true;
    };
    const atAccount = mods.model.filters?.cost === "mine" && prepared.members.every(own);
    stampOrigin(team, chars, atAccount);
    // the page's run is on the open builds; a team that plays another one (named after both teammates) is behind at once
    if (atAccount) (team as TeamOriginFields).accountStamp = openStampOf(prepared.keys, chars);
  }

  const saved: string[] = [];
  const skipped: string[] = [];
  if (options.characterRotations) {
    for (const r of prepared.rotations) {
      // the member's own loop goes on the record the account has for that kit, whichever key the team holds
      const key = accountKeyOf(r.key, characterStore.characters as Record<string, any>);
      const existing = (characterStore.characters as Record<string, any>)[key];
      if (!existing || !r.actions.length) {
        skipped.push(r.name);
        continue;
      }
      characterStore.setCharacterRotations(key, withLoop(existing.rotations ?? [], r));
      saved.push(r.name);
    }
  }

  return {
    teamId: team.id,
    teamName: prepared.teamName,
    actions: prepared.actions.length,
    actionList: toImportedActions(written),
    replaced: Boolean(options.replaceTeamId),
    members: prepared.members.slice().sort((a, b) => a.slot - b.slot).map((m) => m.name),
    memberDetails: prepared.members,
    enemyConfig: prepared.enemyConfig,
    enemySeen: prepared.enemySeen,
    characterRotationsSaved: saved,
    characterRotationsSkipped: skipped,
    notPorted: prepared.notPorted,
    statuses: prepared.statuses,
    duration: prepared.duration,
  };
}
