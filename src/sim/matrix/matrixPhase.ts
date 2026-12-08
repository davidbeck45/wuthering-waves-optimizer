// Wuthering Tools+ — the Endstate Matrix phase the game is running, out of the game-data feed (src/sim/gameData):
// its name and cycle, the Emergency Agent (+1 Vigor), the resonators with a Matrix Buff this phase and what it says,
// each mode's Power Circuits, the score each rank needs and the bosses by round.
//
// Two parts, both pure:
//   1. `matrixPhaseResource(id)` reads one phase (`dpmatrix/<id>`, a day, the newest two kept) and `decodeMatrixPhase`
//      turns the feed's 150 KB answer into the few KB the card shows. Every string is plain text (`plainText`) and
//      bounded, every list bounded; an answer without the phase's name, cycle or two modes is no phase (null).
//   2. `runningMatrixPhase` — the release guard. The feed's Matrix list carries no dates, so the running phase is
//      worked out from what the app already knows: the cycle Kuro's notice names (today/data/rules.json `matrix`)
//      and the newest RELEASED game version (Kuro's news, as /today reads it). Phase k of the cycle runs in the k-th
//      version of its span (3.5 → phase 1 … 3.8 → phase 4: phases reset with version updates), as /today's `matrix`
//      counts it. Anything that does not add up gives null and the page stays as it was.
//
// The Emergency Agent is found by what the text says (a role whose text grants Vigor), never by position: none, or
// more than one, is "not known".
import { DAY_MS, type GameResource } from "../gameData/cache";
import type { MatrixPhase } from "../gameData/seasons";
import { assetUrl, plainText } from "../gameData/text";
import { appKeyOf } from "../rankings/rileyNames";
import { compareVersions } from "../today/durations";

export interface PhaseRole {
  /** the feed's name, "Xiangli Yao" */
  name: string;
  /** the app's character key, as the Matrix code maps Riley's names ("XiangliYao") */
  appKey: string;
  /** the buff as plain text */
  text: string;
  icon: string | null;
}

export interface PhaseCircuit {
  name: string;
  text: string;
}

export interface PhaseRank {
  /** 1 … 7 */
  rank: number;
  /** "B", "A", "S", "SS", "SSS" where the game's icon names it; null for the two crowns (and anything unread) */
  letter: string | null;
  score: number;
}

export interface PhaseWave {
  round: number;
  wave: number;
  name: string;
  level: number;
  /** "Aero", … ; null where the id is not one of the six */
  element: string | null;
  /** the score a kill adds (the Matrix Mimic's 1,000) */
  killScore: number;
  /** the feed's DamegaRate, per mille (1000 = 100%) */
  damageRate: number;
  /** the boss's HP at this level, where the feed gives it */
  hp: number | null;
}

export interface PhaseMode {
  name: string;
  /** 0: no limit */
  teamLimit: number;
  /** how many Power Circuits the player picks */
  circuitPicks: number;
  circuits: PhaseCircuit[];
  ranks: PhaseRank[];
  waves: PhaseWave[];
}

export interface MatrixPhaseDetail {
  id: number;
  name: string;
  cycle: string;
  cycleId: number;
  endVersion: string;
  /** the Emergency Agent, null when the data names none or more than one */
  emergency: PhaseRole | null;
  /** the other roles with a text: this phase's Matrix Buffs */
  buffs: PhaseRole[];
  modes: PhaseMode[];
}

export const ELEMENTS: Record<number, string> = { 1: "Glacio", 2: "Fusion", 3: "Electro", 4: "Aero", 5: "Spectro", 6: "Havoc" };

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max = 80): string => (typeof v === "string" ? plainText(v).slice(0, max) : "");
const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);

/** A role's text grants Vigor: the Emergency Agent's line ("Resonators gain additional Vigor (S2 Phase 4 only).") */
export const grantsVigor = (text: string): boolean => /\bvigor\b/i.test(text);

function roleOf(row: unknown): PhaseRole | null {
  if (!isRecord(row) || !isRecord(row.RoleInfo)) return null;
  const name = str(row.RoleInfo.Name, 40);
  if (!name) return null;
  const text = list(row.EnhanceSkillDesc, 4)
    .map((d) => (isRecord(d) ? plainText(d.Value).slice(0, 400) : ""))
    .filter(Boolean)
    .join(" ");
  return { name, appKey: appKeyOf(name), text, icon: assetUrl(row.RoleInfo.RoleHeadIcon) };
}

const LETTER = /T_MowingTowerScoreLarger(B|A|S|SS|SSS)\.webp$/;

function rankOf(row: unknown): PhaseRank | null {
  if (!isRecord(row)) return null;
  const rank = int(row.Key, 1, 12);
  const score = int(row.Value, 1, 10_000_000);
  if (rank === null || score === null) return null;
  const icon = typeof row.Icon === "string" ? row.Icon : "";
  return { rank, letter: LETTER.exec(icon)?.[1] ?? null, score };
}

/** The boss's HP at this level, where the feed lists its stats (`whiteGreenProps`: [{ key: "LifeMax", value }]) */
function hpOf(props: unknown): number | null {
  for (const p of list(props, 60)) {
    if (!isRecord(p) || p.key !== "LifeMax") continue;
    const v = p.value;
    return typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1e12 ? Math.round(v) : null;
  }
  return null;
}

function waveOf(row: unknown): PhaseWave | null {
  if (!isRecord(row)) return null;
  const round = int(row.Round, 1, 20);
  const wave = int(row.Wave, 1, 100);
  const level = int(row.MonsterLevel, 1, 300);
  const name = str(row.Name, 60);
  if (round === null || wave === null || level === null || !name) return null;
  if (row.IsShowInView === false) return null;
  const el = int(row.ElementId, 0, 99);
  return {
    round,
    wave,
    name,
    level,
    element: el === null ? null : (ELEMENTS[el] ?? null),
    killScore: int(row.KillScore, 0, 10_000_000) ?? 0,
    damageRate: int(row.DamegaRate, 0, 100_000) ?? 0,
    hp: hpOf(row.whiteGreenProps),
  };
}

function modeOf(row: unknown): PhaseMode | null {
  if (!isRecord(row)) return null;
  const name = str(row.Name, 60);
  if (!name) return null;
  const circuits = list(row.NewTowerBuffs, 12)
    .map((b) => (isRecord(b) ? { name: str(b.Name, 60), text: str(b.Desc, 400) } : null))
    .filter((b): b is PhaseCircuit => !!b && !!b.name);
  const ranks = list(row.ScoreLevelRule, 12)
    .map(rankOf)
    .filter((r): r is PhaseRank => !!r)
    .sort((a, b) => a.rank - b.rank);
  const waves = list(row.Waves, 60)
    .map(waveOf)
    .filter((w): w is PhaseWave => !!w)
    .sort((a, b) => a.round - b.round || a.wave - b.wave);
  return {
    name,
    teamLimit: int(row.TeamLimit, 0, 20) ?? 0,
    circuitPicks: int(row.NewTowerBuffCount, 0, 12) ?? 0,
    circuits,
    ranks,
    waves,
  };
}

/** The feed's phase answer → what the card shows; null when it is not a phase. */
export function decodeMatrixPhase(raw: unknown): MatrixPhaseDetail | null {
  if (!isRecord(raw)) return null;
  const id = int(raw.Season, 1, 10_000);
  const name = str(raw.Name, 60) || str(raw.CycleName, 60);
  const cycle = str(raw.SeasonName, 60);
  if (id === null || !name || !cycle) return null;
  const modes = list(raw.Levels, 4)
    .map(modeOf)
    .filter((m): m is PhaseMode => !!m);
  if (!modes.length) return null;
  const roles = list(raw.Roles, 40)
    .map(roleOf)
    .filter((r): r is PhaseRole => !!r);
  const vigor = roles.filter((r) => grantsVigor(r.text));
  return {
    id,
    name,
    cycle,
    cycleId: int(raw.SeasonId, 0, 1000) ?? 0,
    endVersion: typeof raw.EndVersion === "string" && /^\d+\.\d+$/.test(raw.EndVersion) ? raw.EndVersion : "",
    emergency: vigor.length === 1 ? vigor[0]! : null,
    buffs: roles.filter((r) => r.text && !grantsVigor(r.text)),
    modes,
  };
}

/* ------------------------------------------------------------------ the stored form, read back checked */

const isStr = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isRole = (r: unknown): r is PhaseRole => isRecord(r) && isStr(r.name, 40) && !!r.name && isStr(r.appKey, 60) && isStr(r.text, 2000) && (r.icon === null || isStr(r.icon, 400));

export function reviveMatrixPhase(stored: unknown): MatrixPhaseDetail | null {
  if (!isRecord(stored) || !isNum(stored.id) || !isStr(stored.name, 60) || !stored.name || !isStr(stored.cycle, 60) || !isNum(stored.cycleId) || !isStr(stored.endVersion, 10)) return null;
  if (!(stored.emergency === null || isRole(stored.emergency))) return null;
  if (!Array.isArray(stored.buffs) || stored.buffs.length > 40 || !stored.buffs.every(isRole)) return null;
  if (!Array.isArray(stored.modes) || !stored.modes.length || stored.modes.length > 4) return null;
  for (const m of stored.modes) {
    if (!isRecord(m) || !isStr(m.name, 60) || !isNum(m.teamLimit) || !isNum(m.circuitPicks)) return null;
    if (!Array.isArray(m.circuits) || !m.circuits.every((c) => isRecord(c) && isStr(c.name, 60) && isStr(c.text, 400))) return null;
    if (!Array.isArray(m.ranks) || !m.ranks.every((r) => isRecord(r) && isNum(r.rank) && isNum(r.score) && (r.letter === null || isStr(r.letter, 3)))) return null;
    if (
      !Array.isArray(m.waves) ||
      !m.waves.every(
        (w) => isRecord(w) && isNum(w.round) && isNum(w.wave) && isStr(w.name, 60) && isNum(w.level) && (w.element === null || isStr(w.element, 10)) && isNum(w.killScore) && isNum(w.damageRate) && (w.hp === null || isNum(w.hp)),
      )
    )
      return null;
  }
  return stored as unknown as MatrixPhaseDetail;
}

/** One phase's answer as a cached resource: a day, the newest two phases kept. */
export function matrixPhaseResource(id: number): GameResource<MatrixPhaseDetail> {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`not a Matrix phase: ${id}`);
  return {
    name: `matrix:${id}`,
    path: `dpmatrix/${id}`,
    ttlMs: DAY_MS,
    family: "matrix",
    keep: 2,
    // an answer for another phase than the one asked for is no answer
    decode: (raw) => {
      const d = decodeMatrixPhase(raw);
      return d && d.id === id ? d : null;
    },
    revive: (stored) => {
      const d = reviveMatrixPhase(stored);
      return d && d.id === id ? d : null;
    },
  };
}

/* ------------------------------------------------------------------ the release guard */

export interface MatrixCycleRule {
  cycle: string;
  fromVersion: string;
  toVersion: string;
}

/** "3.7" → 307, the way /today counts a cycle's phases (today/useToday.ts `versionIndex`) */
const versionIndex = (v: string): number => {
  const [a = 0, b = 0] = v.split(".").map(Number);
  return a * 100 + b;
};

export interface RunningPhase {
  phase: MatrixPhase;
  /** 1-based, within the cycle */
  number: number;
  /** the phases the cycle has */
  of: number;
  /** the released version it belongs to */
  version: string;
}

/**
 * The phase the game is running, or null when that cannot be told for sure: the cycle must be the one Kuro's notice
 * names, the released version inside the cycle's span, and the k-th of the feed's phases of that cycle (oldest first)
 * the one for the k-th version of the span. A phase the feed lists ahead of the released version is never chosen.
 */
export function runningMatrixPhase(phases: readonly MatrixPhase[] | null, rule: MatrixCycleRule, released: string | null): RunningPhase | null {
  if (!phases?.length || !released || !/^\d+\.\d+$/.test(released)) return null;
  if (compareVersions(released, rule.fromVersion) < 0 || compareVersions(released, rule.toVersion) > 0) return null;
  const k = versionIndex(released) - versionIndex(rule.fromVersion) + 1;
  const of = versionIndex(rule.toVersion) - versionIndex(rule.fromVersion) + 1;
  if (!(k >= 1 && k <= of)) return null;
  const ofCycle = phases.filter((p) => p.cycle === rule.cycle).sort((a, b) => a.id - b.id);
  // more phases than versions: the feed and the rules disagree about the cycle; nothing is guessed
  if (ofCycle.length > of) return null;
  const phase = ofCycle[k - 1];
  if (!phase) return null;
  if (phase.endVersion && phase.endVersion !== rule.toVersion) return null;
  return { phase, number: k, of, version: released };
}

/** The newest version whose release time has passed (versions → release time, CST wall clock as convene's
 *  `versionReleases` writes it); `toMs` turns a wall time into epoch ms. */
export function releasedVersion(releases: Record<string, string>, now: number, toMs: (wall: string) => number): string | null {
  let best: string | null = null;
  for (const [v, at] of Object.entries(releases)) {
    if (!/^\d+\.\d+$/.test(v)) continue;
    const ms = toMs(at);
    if (!Number.isFinite(ms) || ms > now) continue;
    if (!best || compareVersions(v, best) > 0) best = v;
  }
  return best;
}

/* ------------------------------------------------------------------ the Emergency Agent, filled in */

export type EmergencySource = "player" | "game" | "none";

/**
 * Whose extra Vigor the plan counts. The player's own choice for THIS phase always wins, "none" included
 * (`emergency: null` with `emergencyPhase` set to the phase). A choice made for another phase, or none at all, gives
 * way to the game's data when it names an agent the account fields (`owned`: an app key → on the roster); with no
 * phase known the stored choice stands as it always did.
 */
export function emergencyFor(
  prefs: { emergency: string | null; emergencyPhase?: number | null },
  phase: MatrixPhaseDetail | null,
  owned: (appKey: string) => boolean,
): { appKey: string | null; source: EmergencySource } {
  const own = prefs.emergency;
  if (!phase) return { appKey: own, source: own ? "player" : "none" };
  if (prefs.emergencyPhase === phase.id) return { appKey: own, source: own ? "player" : "none" };
  const agent = phase.emergency?.appKey;
  // the data names nobody for sure: the stored choice stands
  if (!agent) return { appKey: own, source: own ? "player" : "none" };
  if (owned(agent)) return { appKey: agent, source: "game" };
  // the game's agent is not on this account (or not known): nobody, unless the player chose for this phase
  return { appKey: null, source: "none" };
}

/**
 * The line beside the Emergency Agent picker: where the plan's agent came from. Whether the game's agent is on the
 * account is said only once the account is known (`accountKnown`: a check of the account as it is now); before that,
 * or with no account, the line names the game's agent and says nothing about ownership.
 */
export function emergencyNoteOf(o: {
  phase: MatrixPhaseDetail | null;
  source: EmergencySource;
  /** the phase the stored choice was made in */
  chosenFor: number | null;
  /** the agent the plan counts */
  agent: string | null;
  agentName: string;
  accountKnown: boolean;
}): string {
  const d = o.phase;
  if (o.source === "game" && d) return `From the game's data for ${d.name}. Pick another, or None, to change it.`;
  if (d && o.chosenFor === d.id) return d.emergency ? `Your choice for ${d.name}; the game's data names ${o.agentName}.` : `Your choice for ${d.name}.`;
  if (d?.emergency && !o.agent) return o.accountKnown ? `The game's data names ${o.agentName} for ${d.name}, who is not on your account.` : `The game's data names ${o.agentName} for ${d.name}.`;
  return "One resonator a phase gets +1 Vigor. The game names them on the Matrix screen.";
}
