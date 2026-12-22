// Wuthering Tools+ — /matrix's running phase out of the game-data feed (matrixPhase.ts). The released game version
// comes from what this browser already holds of Kuro's news (/today's cache and the convene banner cache; this page
// sends Kuro no request of its own), and when neither holds one, from the build's own stated version ends
// (rules.json versionEnds, `phaseVersion`); a version past its stated end gives nothing; only when that version lies inside the cycle rules.json names is the feed's
// phase list asked for, and only the phase the guard picks is read. Anything unknown: no phase, and the page is the
// page it was before the feed. A phase Kuro dated later than its version's update (4.0's, a week after) is not read
// before it opens on the player's server: `opens` says when, and a page left open across that moment (or across an
// update) asks for the phase by itself, on a clock that ticks every half minute.
import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef } from "vue";
import { MATRIX_PHASES } from "../gameData/seasons";
import { useGameResource, type UseGameResourceOptions } from "../gameData/useGameResource";
import { readBannerCache, wallClockMs } from "../convene/banners";
import { guessServerRegion, readConvenePrefs, serverOffsetHours } from "../convene/prefs";
import { compareVersions, matrixOpensMs, matrixRuleFor } from "../today/durations";
import { readNewsCache } from "../today/news";
import { browserOffsetMinutes } from "../today/resets";
import { RULES } from "../today/rules";
import { matrixPhaseResource, phaseVersion, releasedVersion, runningMatrixPhase, versionIndex, type MatrixPhaseDetail, type RunningPhase } from "./matrixPhase";

export interface MatrixPhaseState {
  /** the phase the guard picked, null when not known */
  running: ComputedRef<RunningPhase | null>;
  /** its detail, once read (or held) */
  detail: ComputedRef<MatrixPhaseDetail | null>;
  /** a read is under way for a phase we do not hold yet: the card keeps its room */
  pending: ComputedRef<boolean>;
  /** the phase of the released version, while it has not opened yet */
  opens: ComputedRef<{ cycle: string; number: number; atMs: number } | null>;
  /** the clock the phase is read by, in ms */
  now: ComputedRef<number>;
  /** the one quiet line when the feed could not be read and nothing is held */
  error: ComputedRef<string | null>;
}

/** The released versions this browser knows of (news and banner caches merged, earliest time wins). */
export function knownReleases(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const set of [readNewsCache()?.releases, readBannerCache()?.releases]) for (const [v, t] of Object.entries(set ?? {})) if (!out[v] || t < out[v]!) out[v] = t;
  return out;
}

const RETRY_MS = 5 * 60_000;

export function useMatrixPhase(opts: UseGameResourceOptions & { now?: () => number } = {}): MatrixPhaseState {
  const clock = ref(opts.now?.() ?? Date.now());
  let ticker: ReturnType<typeof setInterval> | null = null;
  let retryAt = 0;
  const tick = (): void => {
    clock.value = opts.now?.() ?? Date.now();
    // the feed out of reach at the moment the phase opened (a laptop waking before its Wi-Fi): asked again, every five minutes
    if (!error.value) retryAt = 0;
    else if (!retryAt) retryAt = clock.value + RETRY_MS;
    else if (clock.value >= retryAt) {
      retryAt = clock.value + RETRY_MS;
      void (list.data.value ? one : list).refresh();
    }
  };
  onMounted(() => (ticker = setInterval(tick, 30_000)));
  onBeforeUnmount(() => ticker && clearInterval(ticker));
  const releases = knownReleases();
  const offsetHours = serverOffsetHours(readConvenePrefs().server ?? guessServerRegion(browserOffsetMinutes()));
  // the news caches when they know a version, else the build's own stated ends (rules.json versionEnds)
  const released = computed(() => phaseVersion(releasedVersion(releases, clock.value, (t) => wallClockMs(t, 8)), RULES.versionEnds, clock.value));
  const rule = computed(() => matrixRuleFor(released.value));
  const opensMs = computed(() => matrixOpensMs(released.value, offsetHours));
  const closed = computed(() => opensMs.value != null && clock.value < opensMs.value);
  const inCycle = computed(() => !closed.value && !!released.value && compareVersions(released.value, rule.value.fromVersion) >= 0 && compareVersions(released.value, rule.value.toVersion) <= 0);
  // no request on a page that will show nothing of it
  const list = useGameResource(() => (inCycle.value ? MATRIX_PHASES : null), opts);
  const running = computed(() => (inCycle.value ? runningMatrixPhase(list.data.value, rule.value, released.value) : null));
  const one = useGameResource(() => (running.value ? matrixPhaseResource(running.value.phase.id) : null), opts);
  const detail = computed(() => {
    const d = one.data.value;
    return d && running.value && d.id === running.value.phase.id ? d : null;
  });
  const pending = computed(() => inCycle.value && !detail.value && (list.loading.value || one.loading.value));
  const error = computed(() => (inCycle.value && !detail.value && !pending.value ? (one.held.value.error ?? list.held.value.error) : null));
  const opens = computed(() => (closed.value ? { cycle: rule.value.cycle, number: versionIndex(released.value!) - versionIndex(rule.value.fromVersion) + 1, atMs: opensMs.value! } : null));
  return { running, detail, pending, opens, error, now: computed(() => clock.value) };
}
