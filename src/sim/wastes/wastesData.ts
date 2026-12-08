// Wuthering Tools+ — the Whimpering Wastes page's data: one season of the mode as the game-data feed's `whiwa/<n>`
// answer gives it, decoded into the small form the page shows (src/sim/README.md, "Whimpering Wastes").
//
// The answer (Season 24: 41 KB of JSON) is `{ season, name, stageGroups: [{ id, name, levels }], levels, buffItems }`.
// A level is one stage: `title`, `desc` (its rule, marked-up text), `targetScore` + `scoreStage` (the score each rank
// needs), `endLess`, and `stages`: the stage's two halves, each `{ dungeonDesc, monsters, buffs }`. The page keeps the
// names, the attribute of each enemy and how often a name is listed, the rule texts as plain text, the ranks and the
// tokens' names. It keeps nothing the answer does not say: no HP, no level, no count of enemies on the field at once.
//
// Decoding is defensive (the feed is someone else's and changes without notice): every string and list is bounded,
// a stage without halves or a half without a single enemy is left out, an enemy without an attribute is listed under
// "Unknown attribute"; the season is null when no stage is left. Pure: no Vue, no storage, no network.
import { DAY_MS, type GameResource } from "../gameData/cache";
import { assetUrl, plainText } from "../gameData/text";

export interface WastesEnemy {
  name: string;
  /** the attribute's name as the game writes it ("Havoc"); UNKNOWN_ATTRIBUTE when the answer has none */
  attribute: string;
  /** how many times the half lists this name (the game's list, not a count of enemies on the field) */
  count: number;
  icon: string | null;
}

export interface WastesEffect {
  name: string;
  text: string;
}

export interface WastesHalf {
  /** the half's own line ("When entering a Challenge, Concerto Energy is restored to 100%") */
  note: string;
  enemies: WastesEnemy[];
  /** the half's listed effects ("Electro RES: Increase Electro RES by 20%") */
  effects: WastesEffect[];
}

export interface WastesRank {
  rank: string;
  score: number;
}

export interface WastesStage {
  id: number;
  title: string;
  /** the stage's rule, plain text, paragraphs joined with "\n" */
  rule: string;
  ranks: WastesRank[];
  endless: boolean;
  halves: WastesHalf[];
}

export interface WastesGroup {
  id: number;
  name: string;
  stages: WastesStage[];
}

export interface WastesToken {
  name: string;
  /** the game's rarity, 1–5 (0: not given) */
  quality: number;
  icon: string | null;
}

export interface WastesSeason {
  season: number;
  name: string;
  groups: WastesGroup[];
  tokens: WastesToken[];
}

export const UNKNOWN_ATTRIBUTE = "Unknown attribute";

/** bounds: what a season can hold before the decoder cuts it */
export const LIMITS = { name: 80, rule: 1200, note: 300, effect: 300, groups: 6, stages: 12, halves: 4, enemies: 40, effects: 8, ranks: 8, tokens: 12 } as const;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0 && v < 1e12;
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
/** plain text cut at `max` characters (with an ellipsis when cut) */
function clip(v: unknown, max: number, separator = " "): string {
  const t = plainText(v, separator);
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function enemiesOf(raw: unknown): WastesEnemy[] {
  const out: WastesEnemy[] = [];
  const byName = new Map<string, WastesEnemy>();
  for (const m of list(raw, LIMITS.enemies * 4)) {
    if (!isRecord(m)) continue;
    const name = clip(m.name, LIMITS.name);
    if (!name) continue;
    const el = isRecord(m.element) ? m.element : null;
    const attribute = clip(el?.name, 30) || UNKNOWN_ATTRIBUTE;
    const key = `${name}\u0000${attribute}`;
    const seen = byName.get(key);
    if (seen) {
      seen.count += 1;
      continue;
    }
    if (out.length >= LIMITS.enemies) continue;
    const enemy: WastesEnemy = { name, attribute, count: 1, icon: assetUrl(m.icon) };
    byName.set(key, enemy);
    out.push(enemy);
  }
  return out;
}

function effectsOf(raw: unknown): WastesEffect[] {
  const out: WastesEffect[] = [];
  for (const b of list(raw, LIMITS.effects)) {
    if (!isRecord(b)) continue;
    const name = clip(b.name, LIMITS.name);
    const text = clip(b.desc, LIMITS.effect);
    if (name || text) out.push({ name, text });
  }
  return out;
}

function halfOf(raw: unknown): WastesHalf | null {
  if (!isRecord(raw)) return null;
  const enemies = enemiesOf(raw.monsters);
  if (!enemies.length) return null;
  return { note: clip(raw.dungeonDesc, LIMITS.note), enemies, effects: effectsOf(raw.buffs) };
}

function ranksOf(scores: unknown, names: unknown): WastesRank[] {
  if (!Array.isArray(scores) || !Array.isArray(names)) return [];
  const out: WastesRank[] = [];
  for (let i = 0; i < Math.min(scores.length, names.length, LIMITS.ranks); i++) {
    const score = scores[i];
    const rank = clip(names[i], 6);
    if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1e9 || !rank) return [];
    out.push({ rank, score: Math.round(score) });
  }
  return out;
}

function stageOf(raw: unknown): WastesStage | null {
  if (!isRecord(raw) || !isId(raw.id)) return null;
  const title = clip(raw.title, LIMITS.name);
  if (!title) return null;
  const halves = list(raw.stages, LIMITS.halves).map(halfOf).filter((h): h is WastesHalf => !!h);
  if (!halves.length) return null;
  return { id: raw.id, title, rule: clip(raw.desc, LIMITS.rule, "\n"), ranks: ranksOf(raw.targetScore, raw.scoreStage), endless: raw.endLess === true, halves };
}

function tokensOf(raw: unknown): WastesToken[] {
  const out: WastesToken[] = [];
  for (const t of list(raw, LIMITS.tokens)) {
    if (!isRecord(t) || !isRecord(t.item)) continue;
    const name = clip(t.item.name, LIMITS.name);
    if (!name) continue;
    const q = t.item.qualityId;
    out.push({ name, quality: typeof q === "number" && Number.isInteger(q) && q >= 1 && q <= 5 ? q : 0, icon: assetUrl(t.item.icon) });
  }
  return out;
}

/** The feed's `whiwa/<n>` answer → the page's season; null when it is not season `expected` or holds no stage. */
export function decodeWastesSeason(raw: unknown, expected?: number): WastesSeason | null {
  if (!isRecord(raw) || !isId(raw.season)) return null;
  if (expected !== undefined && raw.season !== expected) return null;
  const groups: WastesGroup[] = [];
  const placed = new Set<number>();
  for (const g of list(raw.stageGroups, LIMITS.groups)) {
    if (!isRecord(g)) continue;
    const stages: WastesStage[] = [];
    for (const l of list(g.levels, LIMITS.stages)) {
      const s = stageOf(l);
      if (s && !placed.has(s.id)) {
        placed.add(s.id);
        stages.push(s);
      }
    }
    if (stages.length) groups.push({ id: isId(g.id) ? g.id : groups.length + 1, name: clip(g.name, LIMITS.name), stages });
  }
  // an answer without groups still has its flat list of stages: one group without a name
  if (!groups.length) {
    const stages = list(raw.levels, LIMITS.stages).map(stageOf).filter((s): s is WastesStage => !!s);
    if (stages.length) groups.push({ id: 1, name: "", stages });
  }
  if (!groups.length) return null;
  return { season: raw.season, name: clip(raw.name, LIMITS.name) || `Season ${raw.season}`, groups, tokens: tokensOf(raw.buffItems) };
}

/* ------------------------------------------------------------------ the stored form, read back */

const isStr = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const isIcon = (v: unknown): v is string | null => v === null || (typeof v === "string" && assetUrl(v) === v);
const isArr = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length <= max;

function okEnemy(e: unknown): boolean {
  return isRecord(e) && isStr(e.name, LIMITS.name) && !!e.name && isStr(e.attribute, 30) && !!e.attribute && typeof e.count === "number" && Number.isInteger(e.count) && e.count >= 1 && isIcon(e.icon);
}
function okHalf(h: unknown): boolean {
  return (
    isRecord(h) &&
    isStr(h.note, LIMITS.note) &&
    isArr(h.enemies, LIMITS.enemies) &&
    h.enemies.length > 0 &&
    h.enemies.every(okEnemy) &&
    isArr(h.effects, LIMITS.effects) &&
    h.effects.every((f) => isRecord(f) && isStr(f.name, LIMITS.name) && isStr(f.text, LIMITS.effect))
  );
}
function okStage(s: unknown): boolean {
  return (
    isRecord(s) &&
    isId(s.id) &&
    isStr(s.title, LIMITS.name) &&
    !!s.title &&
    isStr(s.rule, LIMITS.rule) &&
    typeof s.endless === "boolean" &&
    isArr(s.ranks, LIMITS.ranks) &&
    s.ranks.every((r) => isRecord(r) && isStr(r.rank, 6) && typeof r.score === "number" && Number.isFinite(r.score)) &&
    isArr(s.halves, LIMITS.halves) &&
    s.halves.length > 0 &&
    s.halves.every(okHalf)
  );
}

/** A stored season, checked: anything off and the entry is dropped (and asked for again). */
export function reviveWastesSeason(stored: unknown, expected?: number): WastesSeason | null {
  if (!isRecord(stored) || !isId(stored.season) || !isStr(stored.name, LIMITS.name)) return null;
  if (expected !== undefined && stored.season !== expected) return null;
  if (!isArr(stored.groups, LIMITS.groups) || !stored.groups.length) return null;
  for (const g of stored.groups) {
    if (!isRecord(g) || !isId(g.id) || !isStr(g.name, LIMITS.name) || !isArr(g.stages, LIMITS.stages) || !g.stages.length || !g.stages.every(okStage)) return null;
  }
  if (!isArr(stored.tokens, LIMITS.tokens)) return null;
  if (!stored.tokens.every((t) => isRecord(t) && isStr(t.name, LIMITS.name) && typeof t.quality === "number" && isIcon(t.icon))) return null;
  return stored as unknown as WastesSeason;
}

/** The game-data resource of one season. Ask for it only for a window `currentWindow` gave (the release guard). */
export function wastesSeasonResource(season: number): GameResource<WastesSeason> {
  if (!isId(season)) throw new Error(`not a season: ${season}`);
  return {
    name: `wastes:${season}`,
    path: `whiwa/${season}`,
    ttlMs: DAY_MS,
    decode: (raw) => decodeWastesSeason(raw, season),
    revive: (stored) => reviveWastesSeason(stored, season),
    family: "wastes",
    keep: 2,
  };
}

/* ------------------------------------------------------------------ what the page derives */

/** The order attributes are listed in: the game's six, then Physical, then anything new. */
const ATTRIBUTE_ORDER = ["Glacio", "Fusion", "Electro", "Aero", "Spectro", "Havoc", "Physical"];

export interface AttributeGroup {
  attribute: string;
  enemies: WastesEnemy[];
  /** the listed names of this attribute, a repeated name counted each time */
  listed: number;
}

/** A half's enemies grouped by attribute, the attribute with the most listed names first. */
export function byAttribute(enemies: readonly WastesEnemy[]): AttributeGroup[] {
  const map = new Map<string, AttributeGroup>();
  for (const e of enemies) {
    let g = map.get(e.attribute);
    if (!g) map.set(e.attribute, (g = { attribute: e.attribute, enemies: [], listed: 0 }));
    g.enemies.push(e);
    g.listed += e.count;
  }
  const rank = (a: string): number => {
    const i = ATTRIBUTE_ORDER.indexOf(a);
    return a === UNKNOWN_ATTRIBUTE ? 99 : i < 0 ? 50 : i;
  };
  return [...map.values()].sort((a, b) => b.listed - a.listed || rank(a.attribute) - rank(b.attribute) || a.attribute.localeCompare(b.attribute));
}

/** "13 d 4 h", "5 h 07 m", "12 m" */
export function countdown(at: number, now: number): string {
  const m = Math.floor(Math.max(0, at - now) / 60_000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${String(mm).padStart(2, "0")} m`;
  return `${mm} m`;
}
