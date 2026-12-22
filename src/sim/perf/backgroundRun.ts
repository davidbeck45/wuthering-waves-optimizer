// Wuthering Tools+ — a long solve that belongs to the app and not to the page that started it (batch 31, journeys-02):
// the Matrix plan and the Tower check took 17 to 45 s and were thrown away the moment the player looked at another page,
// then began again from nothing. One `backgroundRun` per kind of work, kept in the page's module:
//
//   - one run at a time; asking again for the same key joins it, asking for another key stops it
//   - it goes on while the player is elsewhere in the app, and its progress is there when they come back
//   - it watches what it was started for: when the account changes (on any page) it stops, so nobody waits on an answer
//     to a question that is no longer asked
//   - what it had already worked out is kept under its key (`memory`): stopped, failed or left behind, the next run for
//     the same key goes on from there. The memory goes when the run finishes, when the key changes, or on `forget()`
//
// The solver worker answers its requests in order, so a run asks in small portions (`inPortions`): a page opened
// meanwhile waits for one portion, not for the whole run.
import { effectScope, shallowRef, watch, type EffectScope, type ShallowRef } from "vue";

/* eslint-disable no-unused-vars -- the parameters of function types */
export interface RunTools<Progress, Partial, Memory> {
  signal: AbortSignal;
  memory: Memory;
  onProgress: (p: Progress) => void;
  onPartial: (p: Partial) => void;
}
export interface LiveRun<Result, Progress, Partial> {
  readonly key: string;
  /** rejects with an AbortError when the run is stopped */
  readonly promise: Promise<Result>;
  readonly progress: ShallowRef<Progress | null>;
  /** what is known so far, for a page to show under the progress */
  readonly partial: ShallowRef<Partial | null>;
}
export interface BackgroundRun<Result, Progress, Partial, Memory> {
  readonly live: ShallowRef<LiveRun<Result, Progress, Partial> | null>;
  start(opts: {
    key: string;
    /** called once in a scope of its own: a getter of the key as it is now (never a page's own computed: that ends with
     *  the page) */
    keyNow: () => () => string;
    work: (tools: RunTools<Progress, Partial, Memory>) => Promise<Result>;
  }): LiveRun<Result, Progress, Partial>;
  stop(): void;
  /** drop what earlier runs had worked out */
  forget(): void;
}
/* eslint-enable no-unused-vars */

const stopped = (): DOMException => new DOMException("The run was stopped", "AbortError");

export function backgroundRun<Result, Progress, Partial, Memory>(newMemory: () => Memory): BackgroundRun<Result, Progress, Partial, Memory> {
  const live: ShallowRef<LiveRun<Result, Progress, Partial> | null> = shallowRef(null);
  let kept: { key: string; memory: Memory } | null = null;
  let controller: AbortController | null = null;
  let scope: EffectScope | null = null;

  function end(): void {
    scope?.stop();
    scope = null;
    controller = null;
    live.value = null;
  }
  function stop(): void {
    const ctrl = controller;
    end();
    ctrl?.abort();
  }

  return {
    live,
    stop,
    forget: () => (kept = null),
    start({ key, keyNow, work }) {
      if (live.value?.key === key) return live.value;
      stop();
      if (kept?.key !== key) kept = { key, memory: newMemory() };
      const mine = kept;
      const ctrl = new AbortController();
      controller = ctrl;
      const progress = shallowRef<Progress | null>(null) as ShallowRef<Progress | null>;
      const partial = shallowRef<Partial | null>(null) as ShallowRef<Partial | null>;
      const mineStill = (): boolean => controller === ctrl;
      const promise = (async () => {
        try {
          const result = await work({
            signal: ctrl.signal,
            memory: mine.memory,
            onProgress: (p) => void (mineStill() && (progress.value = p)),
            onPartial: (p) => void (mineStill() && (partial.value = p)),
          });
          // an answer that arrives after the stop is nobody's
          if (!mineStill()) throw stopped();
          if (kept === mine) kept = null;
          return result;
        } finally {
          if (mineStill()) end();
        }
      })();
      promise.catch(() => {}); // a run nobody is looking at may fail without a listener
      const run = { key, promise, progress, partial };
      live.value = run;
      scope = effectScope(true);
      scope.run(() => {
        const now = keyNow();
        watch(now, (k) => void (k !== key && mineStill() && stop()));
      });
      return run;
    },
  };
}

/** Ask for a long list a portion at a time, skipping what `known` already holds and adding what comes back. */
export async function inPortions<T>(
  keys: readonly string[],
  known: Map<string, T>,
  opts: {
    size: number;
    /** a smaller first portion, so that something is on screen early, and at all where one full portion is everything */
    first?: number;
    signal?: AbortSignal;
    /* eslint-disable no-unused-vars -- the parameters of function types */
    ask: (keys: string[], onProgress: (done: number) => void) => Promise<T[]>;
    onProgress?: (done: number) => void;
    onPortion?: () => void;
    /* eslint-enable no-unused-vars */
  },
): Promise<T[]> {
  const missing = [...new Set(keys)].filter((k) => !known.has(k));
  const before = keys.length - missing.length;
  opts.onProgress?.(before);
  if (before && missing.length) opts.onPortion?.();
  let at = 0;
  while (at < missing.length) {
    if (opts.signal?.aborted) throw stopped();
    const from = at;
    const portion = missing.slice(from, from + (known.size ? opts.size : (opts.first ?? opts.size)));
    const got = await opts.ask(portion, (done) => opts.onProgress?.(before + from + done));
    portion.forEach((k, i) => known.set(k, got[i]!));
    at += portion.length;
    if (at < missing.length) opts.onPortion?.();
  }
  return keys.map((k) => known.get(k)!);
}
