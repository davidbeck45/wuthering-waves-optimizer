// Wuthering Tools+ — the game-data feed's client: one GET for JSON, tried over the feed's two hosts in order.
//
// The feed is a public read-only API of the game's own data files (seasons of the Tower, the Whimpering Wastes and the
// Matrix, enemies, resonators, weapons). It allows any origin, so the browser reads it directly: no key, no proxy, no
// cookies (`credentials: "omit"`), and a plain GET with no header of this app's, so there is no preflight either.
//
// Rules every caller gets from here:
//   - a host that is slow is given `GAME_DATA_TIMEOUT_MS`, then the next host is asked (the older host answered a
//     522 after 20 s a request on 2026-11-28, and both hosts carry the same routes);
//   - the feed's own error body (`{ "error": true, "statusCode": 404, … }`) is a failure, whatever the HTTP status;
//   - a path is a route and an id, nothing else: no query, no other origin can be reached through `gameGet`;
//   - a unit test never reaches the network: without a `fetchImpl` of its own, vitest gets "offline".
//
// The page never names the feed (a locked rule of the app: no datamine site in the UI); the messages here say
// "the game data feed". Pure: fetch is injected, nothing is stored (cache.ts does that).

/** The feed's hosts, in the order they are asked: the current API, then the older one (same routes, same shapes). */
export const GAME_DATA_HOSTS: readonly string[] = ["https://api-v2.encore.moe/api", "https://api.encore.moe"];
/** The hosts images in the feed's answers come from (text.ts `assetUrl`). */
export const GAME_DATA_ASSET_HOSTS: readonly string[] = ["api-v2.encore.moe", "api.encore.moe", "s3-storage-api.encore.moe"];
export const GAME_DATA_LANG = "en";
/** how long one host is given before the next is asked */
export const GAME_DATA_TIMEOUT_MS = 8000;

/** offline: no host answered · missing: the feed has no such thing · malformed: an answer that is not what was asked for */
export type GameDataFailure = "offline" | "missing" | "malformed" | "aborted";

export class GameDataError extends Error {
  readonly reason: GameDataFailure;
  constructor(reason: GameDataFailure, message: string) {
    super(message);
    this.name = "GameDataError";
    this.reason = reason;
  }
}

/** What the page says for each failure — the feed is never named. */
export const GAME_DATA_MESSAGES: Record<GameDataFailure, string> = {
  offline: "Couldn't reach the game data feed.",
  missing: "The game data feed has nothing for this yet.",
  malformed: "The game data feed sent something this page can't read.",
  aborted: "Stopped.",
};

export interface GameGetOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
  hosts?: readonly string[];
  lang?: string;
}

/** A route and at most two more segments of letters, digits, `-` and `_`: "toa", "toa/43", "fotg/buffpool". */
const PATH = /^[a-z][a-z0-9_-]*(\/[A-Za-z0-9_-]+){0,2}$/;

const underVitest = (): boolean => (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE === "test";

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** The feed's own error answer: `{ error: true, statusCode, message }`. */
export function feedError(body: unknown): { status: number; message: string } | null {
  if (!isRecord(body) || body.error !== true) return null;
  return { status: typeof body.statusCode === "number" ? body.statusCode : 0, message: typeof body.message === "string" ? body.message : "" };
}

/** One host, one try: resolves with the parsed body, rejects with what went wrong. */
async function getFrom(url: string, fetchImpl: typeof fetch, timeoutMs: number, outer?: AbortSignal): Promise<unknown> {
  const ctrl = new AbortController();
  const onOuter = () => ctrl.abort();
  if (outer?.aborted) ctrl.abort();
  else outer?.addEventListener("abort", onOuter, { once: true });
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { credentials: "omit", signal: ctrl.signal });
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      // a body that is no JSON: an outage page, or a read cut short by the timeout
      if (ctrl.signal.aborted) throw new GameDataError("offline", "timed out");
      throw new GameDataError(res.status === 404 ? "missing" : res.ok ? "malformed" : "offline", `HTTP ${res.status}, not JSON`);
    }
    const err = feedError(body);
    if (err) throw new GameDataError(err.status === 404 || res.status === 404 ? "missing" : "offline", err.message || `HTTP ${res.status}`);
    if (!res.ok) throw new GameDataError(res.status === 404 ? "missing" : "offline", `HTTP ${res.status}`);
    return body;
  } catch (e) {
    if (e instanceof GameDataError) throw e;
    throw new GameDataError("offline", e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuter);
  }
}

/**
 * GET `<host>/<lang>/<path>` as JSON, host after host. Rejects with a `GameDataError`: "aborted" when the caller's
 * signal fired, "missing" when a host said so and none had it, "malformed" when a host answered with something that
 * is no JSON and none did better, else "offline". What the JSON holds is the caller's to check (a decoder in
 * seasons.ts, or the page's own).
 */
export async function gameGet(path: string, opts: GameGetOptions = {}): Promise<unknown> {
  const clean = path.replace(/^\/+|\/+$/g, "");
  if (!PATH.test(clean)) throw new GameDataError("malformed", `not a feed path: ${path}`);
  if (!opts.fetchImpl && underVitest()) throw new GameDataError("offline", "no network in a unit test: pass a fetchImpl");
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const lang = opts.lang ?? GAME_DATA_LANG;
  let worst: GameDataError | null = null;
  // "missing" outranks "malformed" outranks "offline": the most specific thing any host said is what is reported
  const rank = (r: GameDataFailure): number => (r === "missing" ? 2 : r === "malformed" ? 1 : 0);
  for (const host of opts.hosts ?? GAME_DATA_HOSTS) {
    if (opts.signal?.aborted) throw new GameDataError("aborted", "aborted");
    try {
      return await getFrom(`${host}/${lang}/${clean}`, fetchImpl, opts.timeoutMs ?? GAME_DATA_TIMEOUT_MS, opts.signal);
    } catch (e) {
      if (opts.signal?.aborted) throw new GameDataError("aborted", "aborted");
      const err = e instanceof GameDataError ? e : new GameDataError("offline", String(e));
      if (!worst || rank(err.reason) > rank(worst.reason)) worst = err;
    }
  }
  throw worst ?? new GameDataError("offline", "no host to ask");
}

/** The message a failure is shown with. */
export function gameDataMessage(e: unknown): string {
  return GAME_DATA_MESSAGES[e instanceof GameDataError ? e.reason : "offline"];
}
