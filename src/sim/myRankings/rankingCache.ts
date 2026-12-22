// Wuthering Tools+ — the /my-rankings result cache.
//
// The page used to fingerprint its inputs by JSON *lengths* plus the echo count, so editing one echo substat
// (same length, same count) kept showing the old numbers — an accuracy bug. The fingerprint is now a cyrb53 hash
// over the full, key-normalised JSON of everything `rankRoster` reads (characters, inventory echoes, teams) and
// the two options that change its output. The last result is kept in module memory (coming back to the page)
// and in sessionStorage keyed by that fingerprint (a reload of the tab is instant); anything that moved a
// number moves the hash, and a stale entry is simply never read. Pure apart from the storage it is handed.
// Since 2026-11-02 every ranking written here is also saved in this browser (persist/savedResults.ts, IndexedDB,
// keyed by the same fingerprint + the app build), so a new tab reads it back with `readSavedRanking` instead of
// scoring for seconds. A ranking that did not fully score stays in module memory: the page that shows it says so, and
// a reload scores again.
import { scoredCharacters } from "../echoLab/fingerprint";
import { lostChunk, onOtherBuildRecord, onSavedResultsCleared, savedSlot, tabCopyStamp } from "../persist/savedResults";
import type { RankProgressItem, RosterRanking } from "./rankRoster";
import { paintBatch, type PaintBatch } from "./paintBatch";
import { cyrb53, stableStringify } from "../persist/hash";

/** bump when RosterRanking's shape or the scoring changes in a way an old cached entry must not survive */
export const RANKING_CACHE_VERSION = 6; // 2: wuwa_calc loops beside a teammate the app lacks (Lily) are no longer scored; 3: the regenerated stock loops (named after a team the app can field, 2026-11-02); 4: each best rotation keeps its crit-luck range; 5: three playable stock loops per state, and stock teams renamed, so a cached team's `wuwa_calc:<name>` id is gone (2026-11-04); 6: a saved team is scored on its pinned builds (2026-11-05)
export const RANKING_CACHE_KEY = "wtplus:myRankings:last";

export interface RankingInputs {
  characters: unknown;
  echoes: unknown;
  teams: unknown;
  investment: boolean;
  autoTeamBuffs: boolean;
}

// stableStringify and cyrb53 live in persist/hash.ts (batch 21): build history, the build-team undo and others hash
// with them, and importing them from here pulled the ranking cache (and what it imports) into their chunks.
export { cyrb53, stableStringify };

/** every echo id somebody points at: a slot of a resonator's build, of a saved build, of a team */
function echoIdsIn(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const v of value) echoIdsIn(v, into);
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      if (k === "echoId" && v != null) into.add(String(v));
      else if (v && typeof v === "object") echoIdsIn(v, into);
    }
  return into;
}

/** The inventory as the ranking reads it: the echoes a slot points at, without their marks. A new echo nobody wears, or
 *  a lock on one, moved no figure and still threw the whole ranking away (batch 31 audit, perf-02). */
export function wornEchoes(echoes: unknown, ...pointers: unknown[]): unknown {
  if (!Array.isArray(echoes)) return echoes ?? [];
  const ids = echoIdsIn(pointers);
  return (echoes as Array<Record<string, unknown> | null>)
    .filter((e) => e?.echoId != null && ids.has(String(e.echoId)))
    .map((e) => Object.fromEntries(Object.entries(e!).filter(([k]) => k !== "locked" && k !== "trash" && k !== "favorite")))
    .sort((a, b) => (String(a.echoId) < String(b.echoId) ? -1 : String(a.echoId) > String(b.echoId) ? 1 : 0));
}

/** One string that changes whenever anything the ranking reads changes. */
export function rankingFingerprint(inputs: RankingInputs): string {
  const data = stableStringify({ characters: scoredCharacters(inputs.characters ?? {}), echoes: wornEchoes(inputs.echoes, inputs.characters, inputs.teams), teams: inputs.teams ?? [] });
  return `v${RANKING_CACHE_VERSION}:${cyrb53(data)}:${data.length.toString(36)}:${inputs.investment ? "i" : "-"}${inputs.autoTeamBuffs ? "a" : "-"}`;
}

/** The two options a fingerprint was made with (its last two characters): the numbers log scores neither again, it
 *  reads them back. */
export function fingerprintOptions(fingerprint: string): { investment: boolean; autoTeamBuffs: boolean } {
  const flags = fingerprint.slice(-2);
  return { investment: flags[0] === "i", autoTeamBuffs: flags[1] === "a" };
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const sessionStore = (): StorageLike | null => {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null; // storage blocked
  }
};

let memory: { key: string; ranking: RosterRanking } | null = null;
/** what a tab copy is filed under: another build's, or one from before a Clear in any tab, is a miss */
const tabKey = (fingerprint: string): string => `${tabCopyStamp()}|${fingerprint}`;

const isRanking = (v: unknown): boolean => Array.isArray((v as RosterRanking)?.characters) && Array.isArray((v as RosterRanking)?.teams);
/** the browser-wide copy (IndexedDB): survives the tab */
export const savedRankings = savedSlot<RosterRanking>("ranking", RANKING_CACHE_VERSION, isRanking);

/** The last ranking for exactly these inputs: module memory first, then sessionStorage; null when none matches. */
export function readCachedRanking(fingerprint: string, storage: StorageLike | null = sessionStore()): RosterRanking | null {
  const key = tabKey(fingerprint);
  if (memory?.key === key) return memory.ranking;
  if (!storage) return null;
  try {
    const raw = storage.getItem(RANKING_CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as { key?: string; ranking?: RosterRanking };
    if (entry?.key !== key || !entry.ranking || !Array.isArray(entry.ranking.characters)) return null;
    memory = { key, ranking: entry.ranking };
    return entry.ranking;
  } catch {
    return null;
  }
}

/** Keep `ranking` as the result for `fingerprint`; false when sessionStorage refused it (memory still holds it).
 *  It is saved in this browser too (in the background) unless `persist` is false: a ranking that just came out of the
 *  saved results. One that is `incomplete` stays in memory: this page load shows it, a reload or a new tab scores again. */
export function writeCachedRanking(fingerprint: string, ranking: RosterRanking, storage: StorageLike | null = sessionStore(), persist = true): boolean {
  const key = tabKey(fingerprint);
  memory = { key, ranking };
  if (ranking.incomplete) return false;
  if (persist) void savedRankings.write(fingerprint, ranking);
  if (!storage) return false;
  try {
    storage.setItem(RANKING_CACHE_KEY, JSON.stringify({ key, savedAt: new Date().toISOString(), ranking }));
    return true;
  } catch {
    // quota: drop the old entry rather than leave a stale one behind
    try {
      storage.removeItem(RANKING_CACHE_KEY);
    } catch {
      /* nothing to do */
    }
    return false;
  }
}

/** The ranking this browser saved for exactly these inputs and this app build (IndexedDB), with when it was saved;
 *  null on a miss or when the browser keeps nothing. A hit becomes this tab's cached ranking too. */
export async function readSavedRanking(fingerprint: string, storage: StorageLike | null = sessionStore()): Promise<{ ranking: RosterRanking; savedAt: number } | null> {
  const hit = await savedRankings.read(fingerprint);
  if (!hit) return null;
  writeCachedRanking(fingerprint, hit.value, storage, false);
  notePainted(fingerprint, hit.value);
  return { ranking: hit.value, savedAt: hit.savedAt };
}

/** `ranking` without the resonators that are no longer set up, and without their teams; null when fewer than half are
 *  left (another account was restored). */
export function onlySetUp(ranking: RosterRanking, setUp: readonly string[]): RosterRanking | null {
  const here = new Set(setUp);
  const characters = ranking.characters.filter((c) => here.has(c.id));
  if (!characters.length || characters.length * 2 < ranking.characters.length) return null;
  return { ...ranking, characters, teams: ranking.teams.filter((t) => t.characterIds.every((id) => here.has(id))) };
}

/** The last whole ranking this app build saved with the same two options, of the account as it was before its last
 *  change: what a page shows while it works out the new one, and says so. It is no answer for `fingerprint`: it is never
 *  cached under it, and nothing is worked out from it. */
export async function readEarlierRanking(fingerprint: string, setUp: readonly string[]): Promise<{ ranking: RosterRanking; savedAt: number; fingerprint: string } | null> {
  const flags = fingerprint.slice(-2);
  const last = await savedRankings.latest((f) => f !== fingerprint && f.slice(-2) === flags);
  const ranking = last && onlySetUp(last.value, setUp);
  return ranking ? { ranking, savedAt: last.savedAt, fingerprint: last.fingerprint } : null;
}

/** What a result built on `ranking` is cached under. One that did not fully score gets a key of its own, so a plan or a
 *  weapon value built on it is never read beside the whole ranking of the same data. */
export const rankingResultKey = (fingerprint: string, ranking: Pick<RosterRanking, "incomplete" | "computedAt">): string =>
  ranking.incomplete ? `${fingerprint}|partial:${ranking.computedAt}` : fingerprint;

/** What a page shows beside a ranking that did not fully score. It says reload, not Recompute: a page load that lost a
 *  chunk stays marked (the engine's loaders may hold on to the failure), so only a new load can come out whole. */
export const PARTIAL_RANKING_TEXT =
  "Not everything scored on this visit, so rows can be missing and numbers can read low. This stays on this page only: reload once your connection is back.";

/** For tests: forget the in-memory entry and any run in flight. */
export function clearRankingMemory(): void {
  memory = null;
  runs.clear();
}

// ---- one run per fingerprint in this tab (speed track, 2026-11-02)
// /account, /my-rankings and /weapons each started their own `rankRoster` when the cache missed. A run cannot be
// stopped, so leaving one of them for another mid-run (the palette, the plus pages menu) ran the same ranking twice on
// the main thread at once, and the second page's first rows waited behind both. Now the first page to ask starts the
// run and the next one joins it: it is handed the rows scored so far at once and the rest as they land, and the run
// writes the cache itself when it ends, whoever is still listening. Same inputs (the fingerprint), same numbers.
// Since batch 31 the steps are handed over in bursts, at most one every 300 ms (paintBatch.ts): each step made the
// listening page draw its whole list again, which took longer than the scoring.

export interface RankingProgress {
  done: number;
  total: number;
  label: string;
}
export interface RankingListener {
  /** each step of the run; `finished` is a character or team that just landed (replayed in order on joining) */
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  onProgress?: (progress: RankingProgress, finished?: RankProgressItem) => void;
}
// eslint-disable-next-line no-unused-vars -- the parameters of a function type
type ProgressFn = (done: number, total: number, label: string, finished?: RankProgressItem) => void;
interface Run {
  promise: Promise<RosterRanking>;
  progress: RankingProgress;
  finished: RankProgressItem[];
  listeners: Set<RankingListener>;
  /** the steps not handed over yet */
  steps: PaintBatch<Step>;
}
interface Step {
  progress: RankingProgress;
  finished?: RankProgressItem;
}
const runs = new Map<string, Run>();

export interface SharedRanking {
  promise: Promise<RosterRanking>;
  /** this page was handed a run another page had started */
  joined: boolean;
  /** stop listening (the run goes on and still fills the cache) */
  leave: () => void;
}

/** The ranking for `fingerprint`: joins the run in flight for it, else starts one with `start` (handed the progress
 *  callback to pass to `rankRoster`). The finished ranking is written to the cache under `fingerprint`. */
export function sharedRanking(
  fingerprint: string,
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  start: (onProgress: ProgressFn) => Promise<RosterRanking>,
  listener: RankingListener = {},
  storage: StorageLike | null = sessionStore(),
): SharedRanking {
  const joining = runs.get(fingerprint);
  if (joining) {
    joining.steps.flush(); // the pages already listening first: what waits for them is replayed to this one below
    // the rows scored so far, in the order they landed, then where the run stands
    for (const item of joining.finished) listener.onProgress?.(joining.progress, item);
    listener.onProgress?.(joining.progress);
    joining.listeners.add(listener);
    return { promise: joining.promise, joined: true, leave: () => void joining.listeners.delete(listener) };
  }
  const fresh: Run = { promise: Promise.resolve(null as unknown as RosterRanking), progress: { done: 0, total: 0, label: "starting" }, finished: [], listeners: new Set([listener]), steps: null as unknown as PaintBatch<Step> };
  fresh.steps = paintBatch<Step>((steps) => {
    for (const { progress, finished } of steps) for (const l of [...fresh.listeners]) if (fresh.listeners.has(l)) l.onProgress?.(progress, finished);
  });
  runs.set(fingerprint, fresh);
  // started in this call, not a microtask later: `rankRoster` begins fetching the stock presets at once, and the page's
  // first render overlaps that fetch instead of going before it (a deferred start cost /my-rankings ~0.4 s of first row)
  let started: Promise<RosterRanking>;
  try {
    started = start((done, total, label, finished) => {
      fresh.progress = { done, total, label };
      if (finished) fresh.finished.push(finished);
      fresh.steps.add({ progress: fresh.progress, finished });
      if (finished && fresh.finished.length === 1) fresh.steps.flush(); // the first row at once
    });
  } catch (err) {
    started = Promise.reject(err);
  }
  const stamp = tabCopyStamp();
  fresh.promise = started
    .then((scored) => {
      // the engine's loaders swallow a lost chunk: a weapon reads as no weapon, with nothing in the ranking to tell
      const ranking = lostChunk() ? { ...scored, incomplete: true } : scored;
      // Clear was pressed during the run: the pages were told they score again on the next visit
      if (tabCopyStamp() === stamp) {
        writeCachedRanking(fingerprint, ranking, storage);
        noteScored(fingerprint, ranking);
      }
      return ranking;
    })
    .finally(() => {
      fresh.steps.flush(); // nothing is left behind when the promise settles
      if (runs.get(fingerprint) === fresh) runs.delete(fingerprint);
    });
  return { promise: fresh.promise, joined: false, leave: () => void fresh.listeners.delete(listener) };
}

/** Whether a run for `fingerprint` is in flight (tests, and a page deciding what to say). */
export function rankingInFlight(fingerprint: string): boolean {
  return runs.has(fingerprint);
}

/** How many runs are in flight in this tab, whatever they score ("What moved in your numbers" says one is running). */
export function rankingsInFlight(): number {
  return runs.size;
}

/** A ranking scored on this visit that came out whole is one point in the numbers log (src/sim/numbersLog/, "What moved
 *  in your numbers"). Its module loads here, after the run, and writes in idle time; nothing it does reaches the page
 *  that ranked. Only a run comes through here: a ranking painted from a tab copy or the saved results was logged when it
 *  was scored, and is not logged again as if new. */
function noteScored(fingerprint: string, ranking: RosterRanking): void {
  if (ranking.incomplete || typeof window === "undefined") return;
  void import("../numbersLog/recordRanking").then((m) => m.recordScoredRanking(fingerprint, ranking)).catch(() => undefined);
}

/** A ranking painted from the saved results: the numbers log keeps it when the account was put back to a state scored
 *  before and the log's last ranking is another one (recordRanking.ts `recordSavedRanking`); else it adds nothing. */
function notePainted(fingerprint: string, ranking: RosterRanking): void {
  if (ranking.incomplete || typeof window === "undefined") return;
  void import("../numbersLog/recordRanking").then((m) => m.recordSavedRanking(fingerprint, ranking)).catch(() => undefined);
}

// After an update a page asks for the saved ranking and finds the last build's: it is dropped unread, as ever, but the
// numbers log is handed it first and keeps it as that build's record, so the run about to start has a "before"
// (src/sim/numbersLog/recordRanking.ts `recordEarlierRanking`). Without this the first visit after an update could
// never say what the update moved.
onOtherBuildRecord((record) => {
  if (record.cache !== "ranking" || typeof window === "undefined") return;
  void import("../numbersLog/recordRanking")
    .then((m) => m.recordEarlierRanking(record.fingerprint, record.value as RosterRanking, { build: record.build, at: record.savedAt }))
    .catch(() => undefined);
});

// Settings › Clear saved results: this tab's copies go too
onSavedResultsCleared(() => {
  memory = null;
  try {
    sessionStore()?.removeItem(RANKING_CACHE_KEY);
  } catch {
    /* nothing to do */
  }
});
