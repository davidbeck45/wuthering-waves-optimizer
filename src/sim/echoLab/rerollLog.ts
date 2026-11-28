// Wuthering Tools+ Echo Lab — the re-roll log (batch 8, lane `reroll-log`): the Transducer tries the player logged
// with "I re-rolled this", kept in this browser, and what they add up to. Pure: no Vue, no engine, no stores.
//
// An entry holds the echo's five lines before, which were kept, what the game showed for the others, whether the player
// kept the result, the Transducers it cost (the game's rule by lines kept), what the advice said at the time for those
// very lines kept (its chance to improve and its expected gain) and what the engine measured on the new lines
// (rerollOutcome.ts). The totals set what happened against what the chances shown would give, and the "came back" count
// reads what the log says about the one rule the game does not publish: whether a re-rolled line can come back as the
// stat it was.
import { SUBSTAT_KEYS } from "../substats/substatWeights";
import { costOfKeep } from "./transducerView";

/** localStorage: the logged re-rolls. A record only Tools+ keeps and nothing could make again (STORAGE_RULES: in a backup). */
export const REROLL_LOG_KEY = "wtplus:echoLab:rerollLog";
export const REROLL_LOG_VERSION = 1;
/** entries kept; the oldest go past this */
export const MAX_ENTRIES = 500;
/** "none came back" is only read as the game's rule when luck would give it less often than this */
export const NONE_SEEN_THRESHOLD = 0.05;

export interface LogLine {
  field: number;
  key: string;
  value: number;
}

export interface RerollLogEntry {
  id: string;
  /** when it was logged (ms) */
  at: number;
  characterId: string;
  slot: number;
  /** the inventory echo's id; null for an echo that is inline data in the build */
  echoId: string | null;
  /** the echo's species key (its name) */
  echo: string | null;
  /** the five lines before the try, by field */
  before: LogLine[];
  /** the fields kept (locked in the game) */
  keptFields: number[];
  /** the five lines the game showed: the kept ones as they were, the re-rolled ones new */
  after: LogLine[];
  result: "kept" | "discarded";
  /** Transducers the try cost */
  cost: number;
  /** what the advice said at the time for these lines kept; null when it had nothing for them */
  advice: { pImprove: number; expectedGain: number; canRepeat: boolean } | null;
  /** the engine's change of the build's rotation damage with the new lines, against the lines before; null: not measured.
   *  With `erNeed` both are damage × (1 − Energy Regen deficit), the scale the advice's expected gain is on */
  measured: number | null;
  /** the Energy Regen need (%) the advice and the measure were read with; absent: none known */
  erNeed?: number;
  /** the new lines were written to the inventory echo */
  written: boolean;
  /** the player pressed Undo: the old lines went back */
  undone?: boolean;
}

export interface RerollLog {
  v: number;
  entries: RerollLogEntry[];
}

export const EMPTY_LOG: RerollLog = { v: REROLL_LOG_VERSION, entries: [] };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const lineOf = (v: any): LogLine | null => {
  const field = num(v?.field);
  const value = num(v?.value);
  return field != null && value != null && typeof v?.key === "string" && v.key ? { field, key: v.key, value } : null;
};
const lines = (v: unknown): LogLine[] | null => {
  if (!Array.isArray(v)) return null;
  const out = v.map(lineOf);
  return out.every(Boolean) ? (out as LogLine[]) : null;
};

/** One entry from what storage holds, or null when it is not one this build can read. */
export function normalizeEntry(v: any): RerollLogEntry | null {
  const before = lines(v?.before);
  const after = lines(v?.after);
  const at = num(v?.at);
  const slot = num(v?.slot);
  const cost = num(v?.cost);
  if (!before || !after || at == null || slot == null || cost == null) return null;
  if (typeof v?.id !== "string" || typeof v?.characterId !== "string" || (v.result !== "kept" && v.result !== "discarded")) return null;
  if (!Array.isArray(v.keptFields) || !v.keptFields.every((f: unknown) => num(f) != null)) return null;
  const a = v.advice;
  const advice = a && num(a.pImprove) != null && num(a.expectedGain) != null ? { pImprove: a.pImprove, expectedGain: a.expectedGain, canRepeat: a.canRepeat !== false } : null;
  return {
    id: v.id,
    at,
    characterId: v.characterId,
    slot,
    echoId: typeof v.echoId === "string" ? v.echoId : null,
    echo: typeof v.echo === "string" ? v.echo : null,
    before,
    keptFields: [...v.keptFields],
    after,
    result: v.result,
    cost,
    advice,
    measured: num(v.measured),
    ...((num(v.erNeed) ?? 0) > 0 ? { erNeed: v.erNeed } : {}),
    written: v.written === true,
    ...(v.undone === true ? { undone: true } : {}),
  };
}

/** The log from its stored text; anything unreadable is an empty log, an unreadable entry is dropped. */
export function parseLog(raw: string | null | undefined): RerollLog {
  if (!raw) return { ...EMPTY_LOG, entries: [] };
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== "object" || !Array.isArray(v.entries)) return { ...EMPTY_LOG, entries: [] };
    return { v: REROLL_LOG_VERSION, entries: v.entries.map(normalizeEntry).filter(Boolean) as RerollLogEntry[] };
  } catch {
    return { ...EMPTY_LOG, entries: [] };
  }
}

type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Area | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export function readLog(storage: Area | null = area()): RerollLog {
  try {
    return parseLog(storage?.getItem(REROLL_LOG_KEY));
  } catch {
    return { ...EMPTY_LOG, entries: [] };
  }
}

/** Writes the log; false when the browser refused (full, private window): the page then says the entry was not kept. */
export function writeLog(log: RerollLog, storage: Area | null = area()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(REROLL_LOG_KEY, JSON.stringify({ v: REROLL_LOG_VERSION, entries: log.entries.slice(-MAX_ENTRIES) }));
    return true;
  } catch {
    return false;
  }
}

export const withEntry = (log: RerollLog, entry: RerollLogEntry): RerollLog => ({ ...log, entries: [...log.entries, entry].slice(-MAX_ENTRIES) });
export const withoutEntry = (log: RerollLog, id: string): RerollLog => ({ ...log, entries: log.entries.filter((e) => e.id !== id) });
export const withWritten = (log: RerollLog, id: string): RerollLog => ({ ...log, entries: log.entries.map((e) => (e.id === id ? { ...e, written: true } : e)) });
export const withUndone = (log: RerollLog, id: string): RerollLog => ({ ...log, entries: log.entries.map((e) => (e.id === id ? { ...e, undone: true } : e)) });

/** Transducers a try with `kept` lines locked (the game's rule since 3.1: 1 up to two, 2 for three, 3 for four). */
export const costOfTry = (kept: number): number => costOfKeep(kept);

/** The stats a re-rolled line may take: every stat the kept lines do not hold. */
export function statsOpen(keptKeys: readonly string[]): string[] {
  return SUBSTAT_KEYS.filter((k) => !keptKeys.includes(k));
}

/** C(n, k) as a float (small n). */
const choose = (n: number, k: number): number => {
  if (k < 0 || k > n) return 0;
  let out = 1;
  for (let i = 1; i <= k; i++) out = (out * (n - k + i)) / i;
  return out;
};

export interface CameBackTry {
  /** lines re-rolled */
  rerolled: number;
  /** stats the kept lines do not hold (what a re-rolled line may take) */
  open: number;
  /** new lines whose stat is one of the stats re-rolled in this try */
  seen: number;
  /** expected `seen` if a line can come back as the stat it was: each re-rolled stat comes back with chance rerolled ÷ open */
  expected: number;
  /** the chance of seeing none here by luck, if it can: C(open − r, r) ÷ C(open, r) */
  pNone: number;
}

/** What one try says about the unpublished rule. */
export function cameBackOf(entry: Pick<RerollLogEntry, "before" | "keptFields" | "after">): CameBackTry {
  const kept = new Set(entry.keptFields);
  const keptKeys = entry.before.filter((l) => kept.has(l.field)).map((l) => l.key);
  const rerolledKeys = new Set(entry.before.filter((l) => !kept.has(l.field)).map((l) => l.key));
  const r = entry.before.length - keptKeys.length;
  const open = statsOpen(keptKeys).length;
  const seen = entry.after.filter((l) => !kept.has(l.field) && rerolledKeys.has(l.key)).length;
  const expected = open > 0 ? (r * r) / open : 0;
  const pNone = open > 0 ? choose(open - r, r) / choose(open, r) : 1;
  return { rerolled: r, open, seen, expected, pNone };
}

export interface CameBack {
  tries: number;
  seen: number;
  expected: number;
  /** the chance of seeing none in all these tries by luck if a line can come back (the product over tries) */
  pNone: number;
  /** "seen": the game lets it come back (the tab's default); "unlikely": none seen and luck would give that under 5 %,
   *  so the tab's switch is worth turning off; "open": too few tries to say */
  verdict: "seen" | "unlikely" | "open";
}

/** Over every logged try (kept or discarded alike: what the game showed is the same either way). */
export function cameBack(entries: readonly RerollLogEntry[]): CameBack {
  let seen = 0;
  let expected = 0;
  let pNone = 1;
  let tries = 0;
  for (const e of entries) {
    const t = cameBackOf(e);
    if (!t.rerolled) continue;
    tries += 1;
    seen += t.seen;
    expected += t.expected;
    pNone *= t.pNone;
  }
  const verdict = seen > 0 ? "seen" : tries && pNone < NONE_SEEN_THRESHOLD ? "unlikely" : "open";
  return { tries, seen, expected, pNone, verdict };
}

export interface LogTotals {
  tries: number;
  transducers: number;
  /** tries the engine measured above the lines before, and how many the chances shown would give (Σ pImprove) */
  beat: number;
  beatExpected: number;
  /** tries with both a measured change and the advice of the time (what the two "beat" figures count over) */
  compared: number;
  /** Σ over kept results not undone of the measured change (each a share of that resonator's rotation damage) */
  gainKept: number;
  /** Σ of the expected gains shown at the time, over the same compared tries */
  gainExpected: number;
}

export function logTotals(entries: readonly RerollLogEntry[]): LogTotals {
  const out: LogTotals = { tries: entries.length, transducers: 0, beat: 0, beatExpected: 0, compared: 0, gainKept: 0, gainExpected: 0 };
  for (const e of entries) {
    out.transducers += e.cost;
    if (e.measured == null || !e.advice) continue;
    out.compared += 1;
    if (e.measured > 0) out.beat += 1;
    out.beatExpected += e.advice.pImprove;
    out.gainExpected += e.advice.expectedGain;
    if (e.result === "kept" && !e.undone) out.gainKept += e.measured;
  }
  return out;
}

/** What a measure and an expected gain are a share of, in words: with an Energy Regen need both count it. */
export const measureScale = (name: string, erNeed: number | null | undefined): string =>
  erNeed != null && erNeed > 0 ? `of ${name}'s rotation damage, counting their Energy Regen need of ${Math.round(erNeed * 10) / 10} %` : `of ${name}'s rotation damage`;

/** One plain sentence when the player's choice went against the measure: a discarded try that was better than the
 *  lines before (a gain given up), or a kept one that was worse. Null otherwise (or when not measured). */
export function choiceNote(e: Pick<RerollLogEntry, "result" | "measured" | "undone" | "written">, signed: (x: number) => string): string | null {
  if (e.measured == null) return null;
  if (e.result === "discarded" && e.measured > 0) return `These lines were better than the ones before: discarding them gave up ${signed(e.measured)}.`;
  if (e.result === "kept" && !e.undone && e.measured < 0)
    return `These lines are worse than the ones before (${signed(e.measured)})${e.written ? ": Undo puts the old lines back." : "."}`;
  return null;
}

/** Newest first. */
export const newestFirst = (entries: readonly RerollLogEntry[]): RerollLogEntry[] => [...entries].sort((a, b) => b.at - a.at);

/** An id for a new entry (time + a random tail: two tabs logging in the same millisecond still differ). */
export const entryId = (at: number, rand: () => number = Math.random): string => `${at.toString(36)}-${Math.floor(rand() * 36 ** 6).toString(36)}`;

/** The five lines the game showed: the kept lines as they were, each re-rolled field with what the player picked. */
export function afterLines(before: readonly LogLine[], keptFields: readonly number[], picked: ReadonlyMap<number, { key: string; value: number }>): LogLine[] {
  return before.map((l) => (keptFields.includes(l.field) ? { ...l } : { field: l.field, key: picked.get(l.field)?.key ?? "", value: picked.get(l.field)?.value ?? 0 }));
}

/** Whether the picks form a try the game could show: every re-rolled line has a stat and a value, no stat twice, and
 *  no new stat one the kept lines hold; at least one line re-rolled. */
export function validTry(before: readonly LogLine[], keptFields: readonly number[], picked: ReadonlyMap<number, { key: string; value: number }>): boolean {
  if (keptFields.length >= before.length) return false;
  const after = afterLines(before, keptFields, picked);
  if (after.some((l) => !l.key || !(l.value > 0))) return false;
  return new Set(after.map((l) => l.key)).size === after.length;
}
