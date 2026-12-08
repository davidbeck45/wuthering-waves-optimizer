// Wuthering Tools+ — the game-data feed's cache: stale-while-revalidate over localStorage, like /today's news
// (today/news.ts) — the page paints from what is held, the network is asked only when that is older than the
// resource's TTL, and a failed read leaves the held copy in place with a message ("as of <time>").
//
// What is stored is never the feed's raw answer (a Tower season is 240 KB of it): each resource decodes the answer
// into the small plain form the page uses, and that is what is kept — one entry per resource under
// `wtplus:gameData:v1:<name>`, each at most `GAME_DATA_MAX_CHARS`. A resource of a `family` (one entry per season)
// keeps its newest `keep` entries; older ones are removed on a write.
//
// A stored entry is read back through the resource's `revive`, so a hand-edited or half-written entry is dropped, not
// trusted. Pure: fetch, storage and the clock are injected.
import type { KeyValueStorage } from "../convene/banners";
import { GameDataError, gameDataMessage, gameGet, type GameGetOptions } from "./client";

export const GAME_DATA_PREFIX = "wtplus:gameData:v1:";
export const GAME_DATA_VERSION = 1;
/** an entry larger than this is not stored (it still serves the visit that fetched it) */
export const GAME_DATA_MAX_CHARS = 200_000;

/** localStorage as this cache uses it: the removal and listing calls are optional (a test double may leave them out). */
export interface GameDataStorage extends KeyValueStorage {
  removeItem?(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export interface GameResource<T> {
  /** the entry's name: letters, digits, `:`, `-` — "toa:seasons", "toa:43" */
  name: string;
  /** the feed path (client.ts `gameGet`) */
  path: string;
  ttlMs: number;
  /** the feed's answer → the form the page uses; null (or a throw) when it is not what was asked for */
  decode(raw: unknown): T | null;
  /** a stored entry's data → the same form, checked; null drops the entry */
  revive(stored: unknown): T | null;
  /** entries that replace each other over time (one per season): only the newest `keep` stay stored */
  family?: string;
  keep?: number;
}

export type GameDataSource = "network" | "cache" | "none";

export interface Held<T> {
  data: T | null;
  source: GameDataSource;
  /** when the held data was read from the feed, epoch ms (0: nothing held) */
  fetchedAt: number;
  /** older than the TTL: a refresh is due, or failed */
  stale: boolean;
  /** set when the feed couldn't be read */
  error: string | null;
}

interface StoredEntry {
  v: number;
  fetchedAt: number;
  family?: string;
  data: unknown;
}

export const DAY_MS = 86_400_000;

function defaultStorage(): GameDataStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const NAME = /^[a-z0-9:-]+$/i;
export const gameDataKey = (name: string): string => {
  if (!NAME.test(name)) throw new Error(`not a game-data entry name: ${name}`);
  return GAME_DATA_PREFIX + name;
};

function parseEntry(raw: string | null): StoredEntry | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as StoredEntry;
    if (!o || typeof o !== "object" || o.v !== GAME_DATA_VERSION || typeof o.fetchedAt !== "number" || !Number.isFinite(o.fetchedAt) || o.fetchedAt <= 0) return null;
    return o;
  } catch {
    return null;
  }
}

/** What the cache holds for a resource now. Never throws: an unreadable entry is "none". */
export function readHeld<T>(res: GameResource<T>, opts: { storage?: GameDataStorage | null; now?: number } = {}): Held<T> {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  const now = opts.now ?? Date.now();
  const none: Held<T> = { data: null, source: "none", fetchedAt: 0, stale: true, error: null };
  try {
    const entry = parseEntry(storage?.getItem(gameDataKey(res.name)) ?? null);
    if (!entry) return none;
    const data = res.revive(entry.data);
    if (data === null) return none;
    // a clock set back after the entry was written must not keep it "fresh" for ever
    const age = now - entry.fetchedAt;
    return { data, source: "cache", fetchedAt: entry.fetchedAt, stale: age > res.ttlMs || age < -DAY_MS, error: null };
  } catch {
    return none;
  }
}

/** Every stored entry of a family: [key, fetchedAt]. Empty where the storage can't be listed. */
function familyEntries(storage: GameDataStorage, family: string): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  if (typeof storage.key !== "function" || typeof storage.length !== "number") return out;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !key.startsWith(GAME_DATA_PREFIX)) continue;
    const entry = parseEntry(storage.getItem(key));
    if (entry?.family === family) out.push([key, entry.fetchedAt]);
  }
  return out;
}

/** Store a resource's data; false when it was too large, or the storage refused (full, private mode). */
export function writeHeld<T>(res: GameResource<T>, data: T, fetchedAt: number, storage: GameDataStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    const key = gameDataKey(res.name);
    const entry: StoredEntry = { v: GAME_DATA_VERSION, fetchedAt, ...(res.family ? { family: res.family } : {}), data };
    const text = JSON.stringify(entry);
    if (text.length > GAME_DATA_MAX_CHARS) return false;
    storage.setItem(key, text);
    if (res.family && typeof storage.removeItem === "function") {
      const rest = familyEntries(storage, res.family)
        .filter(([k]) => k !== key)
        .sort((a, b) => b[1] - a[1]);
      for (const [k] of rest.slice(Math.max(0, (res.keep ?? 2) - 1))) storage.removeItem(k);
    }
    return true;
  } catch {
    return false;
  }
}

export interface LoadGameOptions extends GameGetOptions {
  storage?: GameDataStorage | null;
  now?: number;
  /** false: the cache only, never the network */
  revalidate?: boolean;
  /** true: ask the network even when the cache is fresh */
  force?: boolean;
}

// One request per resource at a time: two parts of a page asking for the same list share it. Keyed by the fetch in
// use, so a test's own fetch never joins another's.
const DEFAULT_FETCH = {};
const inflight = new WeakMap<object, Map<string, Promise<unknown>>>();

function fetchOnce<T>(res: GameResource<T>, opts: LoadGameOptions): Promise<T> {
  const owner = (opts.fetchImpl as unknown as object | undefined) ?? DEFAULT_FETCH;
  let byName = inflight.get(owner);
  if (!byName) inflight.set(owner, (byName = new Map()));
  // a caller's own signal is its own request: sharing would let one caller's abort fail the other
  const share = !opts.signal;
  const running = share ? (byName.get(res.name) as Promise<T> | undefined) : undefined;
  if (running) return running;
  const decoded = (raw: unknown): T | null => {
    try {
      return res.decode(raw);
    } catch {
      return null;
    }
  };
  const run = gameGet(res.path, opts).then((raw) => {
    const data = decoded(raw);
    if (data === null) throw new GameDataError("malformed", "the answer did not decode");
    return data;
  });
  if (share) {
    byName.set(res.name, run);
    const done = () => {
      if (byName!.get(res.name) === run) byName!.delete(res.name);
    };
    run.then(done, done);
  }
  return run;
}

/**
 * Stale-while-revalidate: `held` is what the cache holds now; `refreshed` resolves with the network's answer when the
 * held copy is older than the TTL (or `force`), null otherwise. A failed refresh resolves — it never rejects — with
 * the held copy, `stale: true` and a message.
 */
export function loadGameResource<T>(res: GameResource<T>, opts: LoadGameOptions = {}): { held: Held<T>; refreshed: Promise<Held<T>> | null } {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  const now = opts.now ?? Date.now();
  const held = readHeld(res, { storage, now });
  if (opts.revalidate === false || (!held.stale && !opts.force)) return { held, refreshed: null };
  const refreshed = fetchOnce(res, opts)
    .then((data): Held<T> => {
      writeHeld(res, data, now, storage);
      return { data, source: "network", fetchedAt: now, stale: false, error: null };
    })
    .catch((e): Held<T> => ({ ...held, stale: true, error: gameDataMessage(e) }));
  return { held, refreshed };
}

/** Remove every stored game-data entry (the storage page's "clear cached data"); how many went. */
export function clearGameData(storage: GameDataStorage | null = defaultStorage()): number {
  if (!storage || typeof storage.key !== "function" || typeof storage.length !== "number" || typeof storage.removeItem !== "function") return 0;
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(GAME_DATA_PREFIX)) keys.push(key);
  }
  for (const k of keys) storage.removeItem(k);
  return keys.length;
}
