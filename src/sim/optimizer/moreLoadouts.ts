// Wuthering Tools+ — more than the five best loadouts in the calculator's optimizer (batch 34, David's ask).
//
// A run used to keep five loadouts and drop the rest. It keeps fifty now, and the results open on the same five with a
// "Show all 50" under them: nothing is searched again on the press. What the longer list costs a run is in
// src/sim/README.md ("More loadouts than five"). The labels are Ryan's own keys, so they are translated.
import { computed, ref, toRaw, type ComputedRef } from "vue";

/** What a run of the calculator's optimizer keeps (Calculator.vue). */
export const KEPT_LOADOUTS = 50;
/** What the results show before "Show all". */
export const FIRST_LOADOUTS = 5;

interface Kept {
  loadout: unknown[];
}

const idsOf = (row: Kept): string[] => (row.loadout ?? []).flatMap((e) => ((e as { echoId?: unknown } | null)?.echoId != null ? [String((e as { echoId: unknown }).echoId)] : []));

/**
 * The rows worth listing. The first five are the run's own, untouched. Past them, a loadout that is a better row with
 * echoes taken out is left out: a small pool has few full loadouts, and the list would go on with four echoes, then three.
 */
export function listedLoadouts<T extends Kept>(results: readonly T[]): T[] {
  const sets = results.map((row) => new Set(idsOf(row)));
  return results.filter((_, i) => {
    if (i < FIRST_LOADOUTS) return true;
    const mine = [...sets[i]!];
    return !sets.some((other, j) => j < i && other.size > mine.length && mine.every((id) => other.has(id)));
  });
}

/** Open or not outlives a run: a player who wants the long list wants it after the next run too. A reload closes it. */
const showAll = ref(false);

export interface MoreLoadouts<T> {
  /** The rows on screen, as copies the view may hold. */
  rows: ComputedRef<T[]>;
  /** How many there are to show. */
  total: ComputedRef<number>;
  showAll: typeof showAll;
}

export function useMoreLoadouts<T extends Kept>(results: () => unknown[] | undefined): MoreLoadouts<T> {
  // A run's results are replaced whole, never edited, so they are read raw: copying fifty through Vue's proxies held a
  // slow phone up at the end of a run. Only what is on screen is copied.
  const listed = computed(() => listedLoadouts(toRaw(results() ?? []) as T[]));
  const rows = computed(() => JSON.parse(JSON.stringify(showAll.value ? listed.value : listed.value.slice(0, FIRST_LOADOUTS))) as T[]);
  return { rows, total: computed(() => listed.value.length), showAll };
}
