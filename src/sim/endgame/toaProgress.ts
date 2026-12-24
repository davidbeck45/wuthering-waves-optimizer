// Wuthering Tools+ — a Tower check that was cut short goes on after a reload (batch 36, teams T10). The check keeps
// what it worked out in this tab (perf/backgroundRun.ts `memory`), and a reload threw it away: 238 of 529 teams, then 1
// of 529. Here the same memory goes into the saved results (persist/) while the check runs, under the check's own key,
// so another account, season or engine never reads it. The finished check empties it: what it found is the check then.
import { savedResults, savedSlot, type SavedResults } from "../persist/savedResults";
import type { ToaMemory } from "./toaRun";

export const TOA_PROGRESS_CACHE = "toaProgress";
const SCHEMA = 1;
/** at most one write in this many ms: each one is the whole of what is known so far */
export const WRITE_EVERY_MS = 2000;

interface SavedProgress {
  solves: Array<[string, ToaMemory["solves"] extends Map<string, infer S> ? S : never]>;
  timed: Array<[string, ToaMemory["timed"] extends Map<string, infer R> ? R : never]>;
}
const isPairs = (x: unknown): boolean => Array.isArray(x) && x.every((p) => Array.isArray(p) && p.length === 2 && typeof p[0] === "string" && !!p[1]);
const isSavedProgress = (x: unknown): boolean => !!x && isPairs((x as SavedProgress).solves) && isPairs((x as SavedProgress).timed);

/** Keeps one check's memory across reloads: `recall` before the run, `keep` as it goes, `done` once it is a check. */
export function toaProgress(key: string, memory: ToaMemory, opts: { results?: SavedResults; now?: () => number } = {}) {
  const slot = savedSlot<SavedProgress>(TOA_PROGRESS_CACHE, SCHEMA, isSavedProgress, opts.results ?? savedResults);
  const now = opts.now ?? Date.now;
  const size = (): number => memory.solves.size + memory.timed.size;
  let written = size();
  let at = now();
  const write = (): Promise<boolean> => {
    written = size();
    at = now();
    // a team the engine failed on is tried again, not carried over
    return slot.write(key, { solves: [...memory.solves], timed: [...memory.timed].filter(([, rows]) => !rows.some((r) => r.error)) });
  };
  return {
    async recall(): Promise<void> {
      if (size()) return; // this tab knows as much itself
      const saved = await slot.read(key).catch(() => null);
      for (const [k, v] of saved?.value.solves ?? []) memory.solves.set(k, v);
      for (const [k, v] of saved?.value.timed ?? []) memory.timed.set(k, v);
      written = size();
    },
    keep(): void {
      if (size() === written || now() - at < WRITE_EVERY_MS) return;
      void write();
    },
    done(): void {
      if (written || size()) void slot.write(key, { solves: [], timed: [] });
    },
  };
}
