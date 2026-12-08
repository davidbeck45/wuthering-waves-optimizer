// Wuthering Tools+ — /matrix's running phase out of the game-data feed (matrixPhase.ts). The released game version
// comes from what this browser already holds of Kuro's news (/today's cache and the convene banner cache; this page
// sends Kuro no request of its own), and when neither holds one, from the build's own stated version ends
// (rules.json versionEnds, `phaseVersion`); a version past its stated end gives nothing; only when that version lies inside the cycle rules.json names is the feed's
// phase list asked for, and only the phase the guard picks is read. Anything unknown: no phase, and the page is the
// page it was before the feed.
import { computed, ref, type ComputedRef } from "vue";
import { MATRIX_PHASES } from "../gameData/seasons";
import { useGameResource, type UseGameResourceOptions } from "../gameData/useGameResource";
import { readBannerCache, wallClockMs } from "../convene/banners";
import { compareVersions } from "../today/durations";
import { readNewsCache } from "../today/news";
import { RULES } from "../today/rules";
import { matrixPhaseResource, phaseVersion, releasedVersion, runningMatrixPhase, type MatrixPhaseDetail, type RunningPhase } from "./matrixPhase";

export interface MatrixPhaseState {
  /** the phase the guard picked, null when not known */
  running: ComputedRef<RunningPhase | null>;
  /** its detail, once read (or held) */
  detail: ComputedRef<MatrixPhaseDetail | null>;
  /** a read is under way for a phase we do not hold yet: the card keeps its room */
  pending: ComputedRef<boolean>;
  /** the one quiet line when the feed could not be read and nothing is held */
  error: ComputedRef<string | null>;
}

/** The released versions this browser knows of (news and banner caches merged, earliest time wins). */
export function knownReleases(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const set of [readNewsCache()?.releases, readBannerCache()?.releases]) for (const [v, t] of Object.entries(set ?? {})) if (!out[v] || t < out[v]!) out[v] = t;
  return out;
}

export function useMatrixPhase(opts: UseGameResourceOptions & { now?: () => number } = {}): MatrixPhaseState {
  const rule = RULES.matrix;
  const now = opts.now?.() ?? Date.now();
  // the news caches when they know a version, else the build's own stated ends (rules.json versionEnds)
  const released = ref(phaseVersion(releasedVersion(knownReleases(), now, (t) => wallClockMs(t, 8)), RULES.versionEnds, now));
  const inCycle = computed(() => !!released.value && compareVersions(released.value, rule.fromVersion) >= 0 && compareVersions(released.value, rule.toVersion) <= 0);
  // no request on a page that will show nothing of it
  const list = useGameResource(() => (inCycle.value ? MATRIX_PHASES : null), opts);
  const running = computed(() => (inCycle.value ? runningMatrixPhase(list.data.value, rule, released.value) : null));
  const one = useGameResource(() => (running.value ? matrixPhaseResource(running.value.phase.id) : null), opts);
  const detail = computed(() => {
    const d = one.data.value;
    return d && running.value && d.id === running.value.phase.id ? d : null;
  });
  const pending = computed(() => inCycle.value && !detail.value && (list.loading.value || one.loading.value));
  const error = computed(() => (inCycle.value && !detail.value && !pending.value ? (one.held.value.error ?? list.held.value.error) : null));
  return { running, detail, pending, error };
}
