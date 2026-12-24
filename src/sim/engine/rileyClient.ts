// Wuthering Tools+ — the browser side of the Riley run seam (Wave 0): promise-based `solveMine` / `tracedRun`
// over the EXISTING solver worker (src/sim/rankings/solver.worker.ts answers the seam's messages through
// rileyWorker.ts). Request ids, progress, cancellation through an AbortSignal, and a memo keyed by engine commit
// + account (+ its builds) + spread + team key + picks, so a page re-opened on the same account never re-solves.
// The release guard runs here, on the main thread, where the app's character list lives: the worker only ever
// receives the blocked keys (Lily, until the app shipped her with 3.8; none today).
//
// A long list of teams is shared out (batch 31): the app's solver and up to three helpers take four teams at a time.
// The Matrix plan's 472 teams went from 11.1 s on one solver to 4.7 s on four, answers identical. A helper joins once its
// engine is up, hands its teams back if it fails, and closes when nobody has needed one for a while.
//
//   const riley = rileyClient();                         // one solver for the app, helpers for a long list
//   const account = rileyAccountOf(characters, { echoes, equipped }, teams)   // or useRileyAccount()
//   const best = await riley.bestFor(["Shorekeeper", "Lynae", "Iuno"], { account });
//   const run = await riley.tracedRun(best!.teamKey, best!.best!.picks, { account, signal });
import { notInApp } from "../rankings/importFromRankings";
import { rileyTeamKeysFor } from "../rankings/syncTeams";
import { WUWA_CALC_COMMIT } from "./engineCommit";
import { bestOf, blockedKeysOf, DEFAULT_SUBS, memoKey, withWorn, type FightCurve, type MineSolve, type RileyAccount, type RileyPick, type RileyTeamInfo, type RunError, type RunLite, type SubsMode, type WornRow } from "./rileyRun";
import type { TracedTeam } from "../rankings/tracedTeam";
import { profileSignature, type FloorProfileSpec } from "../endgame/effects";
import { RILEY_CANCEL, RILEY_MESSAGE, RILEY_PROGRESS, type RileyRequest, type RileyResponse, type RileyResult, type RileyTeamsResult, type WornAnswer } from "./rileyWorker";

/** What the client needs of a worker — a real `Worker`, or an in-process stand-in in tests. */
export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message?: string; preventDefault?: () => void }) => void) | null;
}

export interface ClientRunOptions {
  account?: RileyAccount | null;
  subs?: SubsMode;
  signal?: AbortSignal;
}

export interface RileyClient {
  /** the wuwa_calc commit the worker runs (engineCommit.ts) */
  readonly commit: string;
  /** his team list (cached) */
  teams(signal?: AbortSignal): Promise<RileyTeamInfo[]>;
  /** app keys the app has not released, among his resonators */
  blocked(signal?: AbortSignal): Promise<string[]>;
  /** his keys for a composition (app character keys, any order): every loadout variant of those three */
  teamKeysFor(characterIds: Array<string | null>, signal?: AbortSignal): Promise<string[]>;
  /** the best `mine` row per key, in the order asked; skipped teams come back with a reason, never a rejection.
   *  `matrix`: every Matrix Buff on (the Endstate Matrix plan, src/sim/matrix/) — a team none of whose kits carries one
   *  is the plain solve, asked and remembered as such */
  solveMine(teamKeys: string[], opts?: ClientRunOptions & { onProgress?: (done: number, total: number) => void; matrix?: boolean }): Promise<MineSolve[]>;
  /** the same solves with `worn` filled in: each team once more on the gear the player wears (`RileyAccount.gear`), its
   *  weapon, sequence and spread as solved. Skipped teams pass through; one the engine refuses on that gear is skipped.
   *  `wornBestOf` (rileyRun.ts) then says which variant the player plays */
  wornOf(solves: readonly MineSolve[], opts?: ClientRunOptions): Promise<MineSolve[]>;
  /** one team on the gear worn, for a page that keeps the solve's picks and asks again after an edit: `total` (DPS),
   *  `seconds`, `bySlot`, the `members` as worn, the picks run and `off`, what the engine has no entry for. About 10 ms;
   *  rejects with a `RunError` where the engine refuses it. Solve again first when a sequence or a weapon changed:
   *  another loop or variant may be best then */
  wornRun(teamKey: string, picks: RileyPick[], opts?: ClientRunOptions): Promise<WornRow>;
  /** the best row across a composition's variants, null when none solves */
  bestFor(characterIds: Array<string | null>, opts?: ClientRunOptions): Promise<MineSolve | null>;
  /** the traced run on these picks (null: the best `mine` row); rejects with a `RunError` (reason "notInApp",
   *  "stalePicks", …) or an AbortError */
  tracedRun(teamKey: string, picks?: RileyPick[] | null, opts?: ClientRunOptions): Promise<RunLite>;
  /** the traced run on these picks as an import reads it (`prepareTracedTeam`, rankings/importFromRankings.ts). Not
   *  remembered: a sync asks once per team. Rejects as `tracedRun` does */
  importRun(teamKey: string, picks: RileyPick[], opts?: ClientRunOptions): Promise<TracedTeam>;
  /** the ToA clear check: an untraced run of fixed picks against each enemy profile (null = the engine's own
   *  level-100 / 20 % enemy) as its damage curve, index-aligned; memoised per profile */
  curves(teamKey: string, picks: RileyPick[], profiles: Array<FloorProfileSpec | null>, opts?: ClientRunOptions & { onProgress?: (done: number, total: number) => void; spread?: boolean }): Promise<FightCurve[]>;
  /** forget every memoised solve and run (the worker stays) */
  clear(): void;
  dispose(): void;
}

export interface RileyClientOptions {
  createWorker?: () => WorkerLike;
  /** memo entries kept, least recently used dropped first */
  memo?: number;
  /** the release guard (default: the app's own list, `notInApp`); a test hands in one that holds a kit back */
  notInApp?: (keys: string[]) => string[];
  /** solvers a long list may be shared between, the app's own counted (default `solversHere()`); 1 = never shared */
  solvers?: number;
}

/** From this many teams on, a list is shared out: a shorter one is answered before a helper's engine is up. */
export const SHARE_FROM = 8;
/** Teams a solver takes at a time: a question from another page waits for one part, about a tenth of a second. */
export const SHARE_PART = 4;
const HELPERS_IDLE_MS = 20_000;

/** Up to four, one core left for the page; two on a device with little memory (each holds an engine of its own). */
export function solversHere(nav: { hardwareConcurrency?: number; deviceMemory?: number } | undefined = globalThis.navigator): number {
  const most = nav?.deviceMemory && nav.deviceMemory <= 4 ? 2 : 4;
  return Math.max(1, Math.min(most, (nav?.hardwareConcurrency || 2) - 1));
}

const defaultWorker = (): WorkerLike =>
  new Worker(new URL("../rankings/solver.worker.ts", import.meta.url), { type: "module" }) as unknown as WorkerLike;

const abortError = (signal: AbortSignal): unknown => signal.reason ?? new DOMException("The operation was aborted.", "AbortError");

/** A promise other callers share, waited for under this caller's own signal: leaving ends the wait, not the promise. */
const waitUnder = <T>(shared: Promise<T>, signal?: AbortSignal): Promise<T> => {
  if (!signal) return shared;
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(abortError(signal));
    signal.addEventListener("abort", onAbort, { once: true });
    void shared.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
};

/** A memoised request runs under the signal of whoever asked first, and their cancel is no answer to anyone else waiting
 *  on it: those ask again. `remember` has dropped the cancelled entry by then, its handler being the first on the promise. */
const askAgainIfCancelledElsewhere = async <T>(signal: AbortSignal | undefined, ask: () => Promise<T>): Promise<T> => {
  for (;;) {
    try {
      return await ask();
    } catch (e) {
      if (signal?.aborted || (e as { name?: string })?.name !== "AbortError") throw e;
    }
  }
};

export function createRileyClient(options: RileyClientOptions = {}): RileyClient {
  const limit = options.memo ?? 200;
  const memo = new Map<string, Promise<unknown>>();
  const remember = <T>(key: string, value: Promise<T>): Promise<T> => {
    memo.set(key, value);
    while (memo.size > limit) memo.delete(memo.keys().next().value as string);
    // a failure or a cancel is never kept: the next ask runs it again
    value.catch(() => {
      if (memo.get(key) === value) memo.delete(key);
    });
    return value;
  };
  const recall = <T>(key: string): Promise<T> | undefined => {
    const hit = memo.get(key) as Promise<T> | undefined;
    if (hit) {
      memo.delete(key);
      memo.set(key, hit);
    }
    return hit;
  };

  type Body = RileyRequest extends infer R ? (R extends { id: number } ? Omit<R, "id" | "type"> : never) : never;
  type OnProgress = (done: number, total: number) => void;
  /** One solver and what it was asked: it starts with the first request, and afresh after a failure. */
  interface Line {
    request<T extends RileyResult>(body: Body, signal?: AbortSignal, onProgress?: OnProgress): Promise<T>;
    close(reason: string): void;
  }
  function openLine(): Line {
    let worker: WorkerLike | null = null;
    let nextId = 1;
    const pending = new Map<number, { resolve: (r: RileyResult) => void; reject: (e: unknown) => void; onProgress?: OnProgress }>();
    const close = (reason: string): void => {
      for (const p of pending.values()) p.reject(new Error(reason));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
    const start = (): WorkerLike => {
      if (worker) return worker;
      const w = (options.createWorker ?? defaultWorker)();
      w.onmessage = ({ data }) => {
        const msg = data as RileyResponse;
        if (!msg || typeof msg !== "object") return;
        const entry = pending.get(msg.id);
        if (!entry) return;
        if (msg.type === RILEY_PROGRESS) {
          entry.onProgress?.(msg.done, msg.total);
          return;
        }
        if (msg.type !== RILEY_MESSAGE) return;
        pending.delete(msg.id);
        if (msg.ok) entry.resolve(msg.result);
        else entry.reject(Object.assign(new Error(msg.error), msg.reason ? { reason: msg.reason } : {}, msg.notInApp ? { notInApp: msg.notInApp } : {}) as RunError);
      };
      w.onerror = (e) => {
        e?.preventDefault?.();
        // the worker is gone (a load failure, an engine crash): fail what was asked, start afresh next time
        close(`The rankings engine worker failed${e?.message ? `: ${e.message}` : ""}`);
      };
      worker = w;
      return w;
    };
    return {
      close,
      request<T extends RileyResult>(body: Body, signal?: AbortSignal, onProgress?: OnProgress): Promise<T> {
        if (signal?.aborted) return Promise.reject(abortError(signal));
        const w = start();
        const id = nextId++;
        return new Promise<T>((resolve, reject) => {
          const onAbort = (): void => {
            if (!pending.delete(id)) return;
            w.postMessage({ type: RILEY_CANCEL, id });
            reject(abortError(signal!));
          };
          pending.set(id, {
            resolve: (r) => {
              signal?.removeEventListener("abort", onAbort);
              resolve(r as T);
            },
            reject: (e) => {
              signal?.removeEventListener("abort", onAbort);
              reject(e);
            },
            onProgress,
          });
          signal?.addEventListener("abort", onAbort, { once: true });
          w.postMessage({ type: RILEY_MESSAGE, id, ...body } as RileyRequest);
        });
      },
    };
  }

  const main = openLine();
  const request = main.request;

  // ---- helpers for a long list
  const solvers = options.solvers ?? solversHere();
  /** a helper and the moment its engine answers */
  let helpers: Array<{ line: Line; up: Promise<unknown> }> = [];
  /** one failed on this page load (no memory for it, a script that would not load): the app's own solver goes on alone */
  let noHelpers = false;
  let sharing = 0;
  let idle: ReturnType<typeof setTimeout> | null = null;
  const closeHelpers = (reason: string): void => {
    if (idle) clearTimeout(idle);
    idle = null;
    const gone = helpers;
    helpers = [];
    for (const h of gone) h.line.close(reason);
  };
  const callHelpers = (n: number): typeof helpers => {
    while (helpers.length < n) {
      const line = openLine();
      const up = line.request<RileyTeamsResult>({ op: "teams" });
      up.catch(() => {}); // heard by whoever waits for it
      helpers.push({ line, up });
    }
    return helpers.slice(0, n);
  };

  /** One `mine` solve per key, in the order asked. */
  function solveAll(keys: string[], opts: Extract<Body, { op: "solveMine" }>["opts"], signal?: AbortSignal, onProgress?: (done: number) => void): Promise<MineSolve[]> {
    if (keys.length < SHARE_FROM) return main.request<MineSolve[]>({ op: "solveMine", teamKeys: keys, opts }, signal, onProgress);
    // in parts also on a device with one solver: a page opened meanwhile then waits for one part, not for the whole list
    const width = noHelpers ? 1 : Math.min(solvers, Math.ceil(keys.length / SHARE_PART));
    if (idle) clearTimeout(idle);
    idle = null;
    sharing++;
    return new Promise<MineSolve[]>((resolve, reject) => {
      const out = new Array<MineSolve>(keys.length);
      const parts: Array<{ at: number; keys: string[] }> = [];
      for (let at = 0; at < keys.length; at += SHARE_PART) parts.push({ at, keys: keys.slice(at, at + SHARE_PART) });
      let left = parts.length;
      let done = 0;
      let over = false;
      let mainIdle = false;
      const end = (settle: () => void): void => {
        if (over) return;
        over = true;
        settle();
      };
      const work = async (line: Line, helper: boolean): Promise<void> => {
        for (let part = over ? undefined : parts.shift(); part; part = over ? undefined : parts.shift()) {
          let counted = 0;
          try {
            const got = await line.request<MineSolve[]>({ op: "solveMine", teamKeys: part.keys, opts }, signal, (n) => {
              if (over) return;
              done += n - counted;
              counted = n;
              onProgress?.(done);
            });
            for (let i = 0; i < got.length; i++) out[part.at + i] = got[i]!;
            if (--left === 0) return end(() => resolve(out));
          } catch (e) {
            if (over) return;
            if (!helper || signal?.aborted) return end(() => reject(e));
            // a helper that failed hands its teams back, and nobody calls another on this page load
            done -= counted;
            parts.unshift(part);
            noHelpers = true;
            line.close("The helper failed");
            helpers = helpers.filter((h) => h.line !== line);
            if (mainIdle) start();
            return;
          }
        }
        if (!helper) mainIdle = true;
      };
      const start = (): void => {
        mainIdle = false;
        void work(main, false);
      };
      start();
      for (const h of callHelpers(width - 1))
        h.up.then(
          () => work(h.line, true),
          () => {
            if (!helpers.includes(h)) return; // closed by us, not failed
            noHelpers = true;
            helpers = helpers.filter((other) => other !== h);
          },
        );
    }).finally(() => {
      if (--sharing) return;
      idle = setTimeout(() => closeHelpers("The helpers were closed"), HELPERS_IDLE_MS);
      (idle as { unref?: () => void }).unref?.();
    });
  }

  let teamList: Promise<{ teams: RileyTeamInfo[]; blocked: string[]; byKey: Record<string, Array<{ name: string }>> }> | null = null;
  const teamData = (signal?: AbortSignal): Promise<{ teams: RileyTeamInfo[]; blocked: string[]; byKey: Record<string, Array<{ name: string }>> }> => {
    if (signal?.aborted) return Promise.reject(abortError(signal));
    // one request for the whole app, tied to no caller's signal: it waits on the worker's start, and a page that opened
    // a second team in that window aborted the first and was handed the abort itself
    if (!teamList) {
      const list = request<RileyTeamsResult>({ op: "teams" }).then((r) => ({
        teams: r.teams,
        blocked: blockedKeysOf(r.teams, options.notInApp ?? notInApp),
        byKey: Object.fromEntries(r.teams.map((t) => [t.key, t.members])),
      }));
      teamList = list;
      list.catch(() => {
        if (teamList === list) teamList = null;
      });
    }
    return waitUnder(teamList, signal);
  };

  /** `teams` on the gear worn, one answer each, in the order asked */
  const askWorn = (teams: Array<{ teamKey: string; picks: RileyPick[] }>, opts: ClientRunOptions): Promise<WornAnswer[]> =>
    askAgainIfCancelledElsewhere(opts.signal, async () => {
      const { blocked } = await teamData(opts.signal);
      const account = opts.account ?? null;
      const subs = opts.subs ?? DEFAULT_SUBS;
      const keys = teams.map(({ teamKey, picks }) => `worn|${account?.gearKey ?? "-"}|${memoKey({ op: "trace", commit: WUWA_CALC_COMMIT, account, subs, teamKey, picks })}`);
      const found = keys.map((k) => recall<WornAnswer>(k));
      const missing = teams.flatMap((_, i) => (found[i] ? [] : [i]));
      if (missing.length) {
        const batch = request<WornAnswer[]>({ op: "worn", teams: missing.map((i) => teams[i]!), opts: { account, subs, blocked } }, opts.signal);
        missing.forEach((i, j) => (found[i] = remember(keys[i]!, batch.then((r) => r[j]!))));
      }
      return Promise.all(found as Array<Promise<WornAnswer>>);
    });

  const client: RileyClient = {
    commit: WUWA_CALC_COMMIT,
    teams: async (signal) => (await teamData(signal)).teams,
    blocked: async (signal) => (await teamData(signal)).blocked,
    teamKeysFor: async (ids, signal) => rileyTeamKeysFor(ids, (await teamData(signal)).byKey),

    solveMine: (teamKeys, opts = {}) =>
      askAgainIfCancelledElsewhere(opts.signal, async () => {
        const { blocked, byKey } = await teamData(opts.signal);
        const account = opts.account ?? null;
        const subs = opts.subs ?? DEFAULT_SUBS;
        // Matrix Buffs change a solve only where a member's kit carries one: every other team is the plain solve,
        // under the plain key, so the Tower check's solves and the Matrix plan's are shared
        const wears = (teamKey: string): boolean => !!opts.matrix && !!byKey[teamKey]?.some((m) => (m as { matrix?: true }).matrix);
        const keyOf = (teamKey: string): string => memoKey({ op: "solve", commit: WUWA_CALC_COMMIT, account, subs, teamKey, matrix: wears(teamKey) });
        const found = new Map<string, Promise<MineSolve>>();
        const missing: string[] = [];
        for (const k of new Set(teamKeys)) {
          const hit = recall<MineSolve>(keyOf(k));
          if (hit) found.set(k, hit);
          else missing.push(k);
        }
        const known = teamKeys.length - missing.length;
        if (missing.length) {
          const batch = solveAll(missing, { account, subs, blocked, ...(opts.matrix ? { matrix: true } : {}) }, opts.signal, (done) => opts.onProgress?.(known + done, teamKeys.length));
          missing.forEach((k, i) => found.set(k, remember(keyOf(k), batch.then((r) => r[i]!))));
        } else opts.onProgress?.(teamKeys.length, teamKeys.length);
        return Promise.all(teamKeys.map((k) => found.get(k)!));
      }),

    async wornOf(solves, opts = {}) {
      const solved = solves.flatMap((s) => (s.best ? [{ teamKey: s.teamKey, picks: s.best.picks }] : []));
      const answers = solved.length ? await askWorn(solved, opts) : [];
      return solves.map((s) => (s.best ? withWorn(s, answers.shift()!) : s));
    },

    async wornRun(teamKey, picks, opts = {}) {
      const [row] = await askWorn([{ teamKey, picks }], opts);
      if ("error" in row!) throw Object.assign(new Error(row.error), { reason: "error" }) as RunError;
      return row!;
    },

    async bestFor(ids, opts = {}) {
      const keys = await client.teamKeysFor(ids, opts.signal);
      return keys.length ? bestOf(await client.solveMine(keys, opts)) : null;
    },

    tracedRun: (teamKey, picks = null, opts = {}) =>
      askAgainIfCancelledElsewhere(opts.signal, async () => {
        const { blocked } = await teamData(opts.signal);
        const account = opts.account ?? null;
        const subs = opts.subs ?? DEFAULT_SUBS;
        const key = memoKey({ op: "trace", commit: WUWA_CALC_COMMIT, account, subs, teamKey, picks });
        return recall<RunLite>(key) ?? remember(key, request<RunLite>({ op: "trace", teamKey, picks, opts: { account, subs, blocked } }, opts.signal));
      }),

    async importRun(teamKey, picks, opts = {}) {
      const { blocked } = await teamData(opts.signal);
      return request<TracedTeam>({ op: "import", teamKey, picks, opts: { account: opts.account ?? null, subs: opts.subs ?? DEFAULT_SUBS, blocked } }, opts.signal);
    },

    curves: (teamKey, picks, profiles, opts = {}) =>
      askAgainIfCancelledElsewhere(opts.signal, async () => {
        const { blocked } = await teamData(opts.signal);
        const account = opts.account ?? null;
        const subs = opts.subs ?? DEFAULT_SUBS;
        const keyOf = (spec: FloorProfileSpec | null): string =>
          `curve${opts.spread ? "+spread" : ""}|${memoKey({ op: "trace", commit: WUWA_CALC_COMMIT, account, subs, teamKey, picks })}|${spec ? profileSignature(spec) : "-"}`;
        const found = new Map<number, Promise<FightCurve>>();
        const missing: number[] = [];
        profiles.forEach((spec, i) => {
          const hit = recall<FightCurve>(keyOf(spec));
          if (hit) found.set(i, hit);
          else missing.push(i);
        });
        const known = profiles.length - missing.length;
        if (missing.length) {
          const batch = request<FightCurve[]>({ op: "curves", teamKey, picks, profiles: missing.map((i) => profiles[i]!), opts: { account, subs, blocked }, ...(opts.spread ? { spread: true } : {}) }, opts.signal, (done) =>
            opts.onProgress?.(known + done, profiles.length),
          );
          missing.forEach((i, j) => found.set(i, remember(keyOf(profiles[i]!), batch.then((r) => r[j]!))));
        } else opts.onProgress?.(profiles.length, profiles.length);
        return Promise.all(profiles.map((_, i) => found.get(i)!));
      }),

    clear: () => memo.clear(),
    dispose() {
      main.close("The rankings engine client was disposed");
      closeHelpers("The rankings engine client was disposed");
      teamList = null;
      memo.clear();
    },
  };
  return client;
}

let shared: RileyClient | null = null;
/** The app's one client: one solver for every page that reads the seam, and its helpers for a long list. */
export function rileyClient(): RileyClient {
  shared ??= createRileyClient();
  return shared;
}
