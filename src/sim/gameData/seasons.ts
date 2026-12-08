// Wuthering Tools+ — the game-data feed's season lists: when each Tower of Adversity season, Whimpering Wastes
// season and weekly Gateway cycle runs, and the Matrix's phases. Small lists (a few KB), read once a day.
//
// Released content only — the app's locked rule, applied here in two steps:
//   1. the lists hold dates of windows that have not begun (the next season); a date is no content, so it is kept:
//      it is what a countdown to the next reset reads;
//   2. a window's CONTENT (its floors, enemies, buffs) is asked for only once the window has begun on the player's
//      server clock — `startedWindows` / `currentWindow` are the only way a caller gets a window to fetch a detail
//      for, and they ignore the feed's own "current" flag (on 2026-12-07 it still named Season 42 while 43 had begun).
// The Matrix's phases carry no dates at all: matrix code gates them by the game version (see `MatrixPhase`).
//
// Pure: no Vue, no storage, no network.
import { DAY_MS, type GameResource } from "./cache";

/** One dated window: `start` / `end` are server dates, YYYY-MM-DD; it turns over at the reset hour on those days. */
export interface SeasonWindow {
  id: number;
  name: string;
  start: string;
  end: string;
}

/** One Matrix phase ("S2 Phase 4" of the cycle "Adversity Vanguard"). No dates: the feed gives only the version its
 *  whole cycle ends with. */
export interface MatrixPhase {
  id: number;
  name: string;
  /** the cycle's number and name: 2, "Adversity Vanguard" (0 / "" for the two launch cycles) */
  cycleId: number;
  cycle: string;
  /** the game version the CYCLE ends with, "3.8" ("" where the feed has none) */
  endVersion: string;
  /** the two modes' names */
  modes: string[];
}

/** The hour of the server day a season turns over at (04:00, as the daily reset). */
export const RESET_HOUR = 4;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`));
const isId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
const text = (v: unknown, max = 80): string => (typeof v === "string" ? v.slice(0, max) : "");

/** "YYYY-MM-DD" at `hour` on a server clock `offsetHours` from UTC → epoch ms. */
export function serverMs(date: string, hour: number, offsetHours: number): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!, hour) - offsetHours * 3_600_000;
}

function windowOf(row: unknown, idKey: string, nameKey: string | null): SeasonWindow | null {
  if (!isRecord(row)) return null;
  const id = row[idKey];
  if (!isId(id) || !isDate(row.start) || !isDate(row.finish) || row.finish <= row.start) return null;
  return { id, name: nameKey ? text(row[nameKey]) : "", start: row.start, end: row.finish };
}

/** Rows → windows, oldest first; rows that are not a window are left out. null when nothing in the list is one. */
function windowsOf(rows: unknown, idKey: string, nameKey: string | null): SeasonWindow[] | null {
  if (!Array.isArray(rows)) return null;
  const seen = new Set<number>();
  const out: SeasonWindow[] = [];
  for (const row of rows) {
    const w = windowOf(row, idKey, nameKey);
    if (!w || seen.has(w.id)) continue;
    seen.add(w.id);
    out.push(w);
  }
  if (!out.length) return null;
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id);
}

/** A stored list of windows, checked. */
function reviveWindows(stored: unknown): SeasonWindow[] | null {
  if (!Array.isArray(stored) || !stored.length) return null;
  const out: SeasonWindow[] = [];
  for (const w of stored) {
    if (!isRecord(w) || !isId(w.id) || typeof w.name !== "string" || !isDate(w.start) || !isDate(w.end) || w.end <= w.start) return null;
    out.push({ id: w.id, name: w.name, start: w.start, end: w.end });
  }
  return out;
}

/** How many of the newest windows a list keeps: this season, the next, and a few behind them. */
const KEPT = 8;
const newest = (list: SeasonWindow[] | null, n = KEPT): SeasonWindow[] | null => (list ? list.slice(-n) : null);

/** Tower of Adversity seasons (28 days). The feed: `{ seasons: [{ id, name, start, finish, current }] }`. */
export const TOA_SEASONS: GameResource<SeasonWindow[]> = {
  name: "toa:seasons",
  path: "toa",
  ttlMs: DAY_MS,
  decode: (raw) => newest(windowsOf(isRecord(raw) ? raw.seasons : null, "id", "name")),
  revive: reviveWindows,
};

/** Whimpering Wastes seasons (28 days). The feed: `[{ Season, Name, start, finish, current }]`. */
export const WASTES_SEASONS: GameResource<SeasonWindow[]> = {
  name: "wastes:seasons",
  path: "whiwa",
  ttlMs: DAY_MS,
  decode: (raw) => newest(windowsOf(raw, "Season", "Name")),
  revive: reviveWindows,
};

/** The weekly Gateway cycles. The feed: `[{ Id, start, finish, current }]`, weeks ahead included. */
export const GATEWAY_CYCLES: GameResource<SeasonWindow[]> = {
  name: "gateway:cycles",
  path: "fotg",
  ttlMs: DAY_MS,
  // the feed lists the coming weeks too (three of them on 2026-12-07): keep enough that this week is always among them
  decode: (raw) => newest(windowsOf(raw, "Id", null), 24),
  revive: reviveWindows,
};

function phaseOf(row: unknown): MatrixPhase | null {
  if (!isRecord(row) || !isId(row.Season)) return null;
  const name = text(row.Name) || text(row.CycleName);
  if (!name) return null;
  const endVersion = typeof row.EndVersion === "string" && /^\d+\.\d+$/.test(row.EndVersion) ? row.EndVersion : "";
  const modes = Array.isArray(row.LevelNames) ? row.LevelNames.filter((n): n is string => typeof n === "string").map((n) => n.slice(0, 60)).slice(0, 4) : [];
  return { id: row.Season, name, cycleId: typeof row.SeasonId === "number" ? row.SeasonId : 0, cycle: text(row.SeasonName), endVersion, modes };
}

/** The Matrix's phases, oldest first. The feed: `[{ Season, Name, SeasonId, SeasonName, EndVersion, LevelNames }]`. */
export const MATRIX_PHASES: GameResource<MatrixPhase[]> = {
  name: "matrix:phases",
  path: "dpmatrix",
  ttlMs: DAY_MS,
  decode: (raw) => {
    if (!Array.isArray(raw)) return null;
    const out = raw.map(phaseOf).filter((p): p is MatrixPhase => !!p);
    return out.length ? out.sort((a, b) => a.id - b.id) : null;
  },
  revive: (stored) => {
    if (!Array.isArray(stored) || !stored.length) return null;
    for (const p of stored) {
      if (!isRecord(p) || !isId(p.id) || typeof p.name !== "string" || typeof p.cycleId !== "number" || typeof p.cycle !== "string" || typeof p.endVersion !== "string") return null;
      if (!Array.isArray(p.modes) || p.modes.some((m) => typeof m !== "string")) return null;
    }
    return stored as MatrixPhase[];
  },
};

/* ------------------------------------------------------------------------------------ the release guard */

export const windowStartMs = (w: SeasonWindow, offsetHours: number, resetHour = RESET_HOUR): number => serverMs(w.start, resetHour, offsetHours);
export const windowEndMs = (w: SeasonWindow, offsetHours: number, resetHour = RESET_HOUR): number => serverMs(w.end, resetHour, offsetHours);

/** The windows that have begun by `now` on the given server clock, oldest first — the release guard. */
export function startedWindows(list: readonly SeasonWindow[], now: number, offsetHours: number, resetHour = RESET_HOUR): SeasonWindow[] {
  return list.filter((w) => windowStartMs(w, offsetHours, resetHour) <= now).sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id);
}

/** The window running at `now` on the given server clock: begun, not yet over. null between two, or past the list. */
export function currentWindow(list: readonly SeasonWindow[], now: number, offsetHours: number, resetHour = RESET_HOUR): SeasonWindow | null {
  const begun = startedWindows(list, now, offsetHours, resetHour);
  const last = begun[begun.length - 1];
  return last && now < windowEndMs(last, offsetHours, resetHour) ? last : null;
}

/** The first window that has not begun by `now` — a date for a countdown, never a reason to fetch its content. */
export function nextWindow(list: readonly SeasonWindow[], now: number, offsetHours: number, resetHour = RESET_HOUR): SeasonWindow | null {
  return (
    [...list].sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id).find((w) => windowStartMs(w, offsetHours, resetHour) > now) ?? null
  );
}

/** Has this window begun on the given server clock? What a detail fetch asks first. */
export const hasBegun = (w: SeasonWindow, now: number, offsetHours: number, resetHour = RESET_HOUR): boolean => windowStartMs(w, offsetHours, resetHour) <= now;
