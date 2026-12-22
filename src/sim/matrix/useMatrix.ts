// Wuthering Tools+ — the /matrix page's state (the Endstate Matrix plan): the check over Riley's engine (rileyClient,
// the app's one solver worker: every team the account can field, solved with Matrix Buffs on), his packing loaded
// beside it, and the plan under the player's choices. The check is the slow part (one solve per team, some tens of
// seconds on a full account); the plan after it is a few tens of milliseconds, so every choice re-plans at once.
//
// Kept: the check in this browser's saved results (persist/savedResults.ts, cache "matrixPlan", read back while the
// engine commit, the account, its builds and the app build are the same) and in this page load's memory;
// `wtplus:matrix:prefs` in localStorage (the phase's Emergency Agent and team limit, the pinned and ruled-out teams,
// the resonators left out).
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { rileyClient } from "../engine/rileyClient";
import { useRileyAccount } from "../engine/useRileyAccount";
import { onSavedResultsCleared, savedSlot } from "../persist/savedResults";
import { followStorage } from "../storage/followStorage";
import { backgroundRun } from "../perf/backgroundRun";
import { loadPacker } from "./loadPacker";
import { costOfChoices, hasChoices, planMatrix, vigorPool, worthOf, type MatrixPlan, type MatrixTeam, type Packer, type PlanOptions, type RosterEntry } from "./matrixPlan";
import { emergencyFor, type EmergencySource, type MatrixPhaseDetail } from "./matrixPhase";
import type { MineSolve } from "../engine/rileyRun";
import { isMatrixCheck, matrixKey, poolsOf, runMatrixCheck, type MatrixCheck, type MatrixProgress, type MatrixRunner } from "./matrixRun";

export const PREFS_KEY = "wtplus:matrix:prefs";
/** The saved results' cache name and schema (bump the schema when `MatrixCheck` changes shape). */
export const SAVED_CACHE = "matrixPlan";
export const SAVED_SCHEMA = 1;
/** Stability Accords fields at most this many teams; Singularity Expansion has no limit (0 here). */
export const STABILITY_TEAMS = 3;

export interface MatrixPrefs {
  v: 1;
  /** app key of the phase's Emergency Agent (+1 Vigor), null for none */
  emergency: string | null;
  /** the game-data phase the player made that choice in (matrixPhase.ts `emergencyFor`); absent in prefs written before
   *  batch 24 and where no phase was known: such a choice gives way to the game's agent once a phase is known */
  emergencyPhase?: number;
  /** 0: no limit (Singularity Expansion); 3: Stability Accords */
  maxTeams: 0 | 3;
  /** app keys left out of every team */
  exclude: string[];
  /** team ids (matrixPlan `teamIdOf`), pinned in this order */
  pinned: string[];
  banned: string[];
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === "string" && !!s))] : []);

export function readMatrixPrefs(storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage): MatrixPrefs {
  const fallback: MatrixPrefs = { v: 1, emergency: null, maxTeams: 0, exclude: [], pinned: [], banned: [] };
  try {
    const p = JSON.parse(storage?.getItem(PREFS_KEY) ?? "null");
    if (p?.v !== 1) return fallback;
    const phase = Number.isInteger(p.emergencyPhase) && p.emergencyPhase > 0 ? { emergencyPhase: p.emergencyPhase as number } : {};
    return { v: 1, emergency: typeof p.emergency === "string" && p.emergency ? p.emergency : null, ...phase, maxTeams: p.maxTeams === STABILITY_TEAMS ? STABILITY_TEAMS : 0, exclude: strings(p.exclude), pinned: strings(p.pinned), banned: strings(p.banned) };
  } catch {
    return fallback;
  }
}

/** The plan's options off the stored choices, against the roster the check found: someone who is no longer on it is
 *  no Emergency Agent and is left out of nothing (their choice stays stored, for the day they are back). */
export function planOptionsOf(prefs: MatrixPrefs, roster: readonly RosterEntry[], phase: MatrixPhaseDetail | null = null): PlanOptions {
  const known = new Set(roster.map((r) => r.appKey));
  const agent = emergencyOf(prefs, roster, phase).appKey;
  return {
    emergency: agent,
    maxTeams: prefs.maxTeams || null,
    exclude: prefs.exclude.filter((k) => known.has(k)),
    pinned: [...prefs.pinned],
    banned: [...prefs.banned],
  };
}

/** Whose extra Vigor the plan counts and where that came from: the player's choice for this phase, else the game's
 *  agent where the account fields them (matrixPhase.ts `emergencyFor`); someone not on the roster is nobody. */
export function emergencyOf(prefs: MatrixPrefs, roster: readonly RosterEntry[], phase: MatrixPhaseDetail | null): { appKey: string | null; source: EmergencySource } {
  const pools = new Set(roster.map((r) => vigorPool(r.appKey)));
  const owned = (k: string): boolean => pools.has(vigorPool(k));
  const got = emergencyFor(prefs, phase, owned);
  return got.appKey && owned(got.appKey) ? got : { appKey: null, source: got.source === "game" ? "none" : got.source };
}

/** Seconds left of a pass that has done `done` of `total` in `elapsedMs`; null before it can tell. */
export function etaSeconds(done: number, total: number, elapsedMs: number): number | null {
  if (!(done >= 5) || !(total > done) || !(elapsedMs > 0)) return null;
  return Math.max(1, Math.round(((elapsedMs / done) * (total - done)) / 1000));
}

/** Kept across visits within the page load, so coming back to the page neither reads nor solves. */
let sessionCheck: { check: MatrixCheck; savedAt: number | null } | null = null;
/** The running solve belongs to the app, not to the page: it goes on while the player is elsewhere (backgroundRun.ts). */
const solving = backgroundRun<MatrixCheck, MatrixProgress & { eta: number | null }, MatrixTeam[], Map<string, MineSolve>>(() => new Map());
// Settings › Clear saved results: this page load's copy goes too
onSavedResultsCleared(() => {
  sessionCheck = null;
  solving.forget();
});

export interface UseMatrixOptions {
  /** the engine (default: the app's shared client) */
  runner?: MatrixRunner;
  /** Riley's packing (default: his module, loaded lazily) */
  packer?: () => Promise<Packer>;
  /** the phase the game is running, out of the game-data feed (useMatrixPhase), null while not known */
  phase?: () => MatrixPhaseDetail | null;
}

export function useMatrix(options: UseMatrixOptions = {}) {
  const account = useRileyAccount();
  const riley = options.runner ?? rileyClient();
  const slot = savedSlot<MatrixCheck>(SAVED_CACHE, SAVED_SCHEMA, isMatrixCheck);

  const prefs = reactive(readMatrixPrefs());
  /** the choices as this page last read or wrote them, so taking another tab's over is not written back */
  let written = JSON.stringify(prefs);
  watch(prefs, () => {
    const text = JSON.stringify(prefs);
    if (text === written) return;
    written = text;
    try {
      localStorage.setItem(PREFS_KEY, text);
    } catch {
      /* not kept */
    }
  });
  // a second tab made a choice: take it over, or this tab's next choice would write the old ones back over it
  followStorage(PREFS_KEY, (raw) => {
    const next = readMatrixPrefs({ getItem: () => raw });
    if (next.emergencyPhase === undefined) delete prefs.emergencyPhase;
    Object.assign(prefs, next);
    written = JSON.stringify(prefs);
  });

  const hasAccount = computed(() => Object.values(account.value.entries).some((e) => e.owned));
  const wantKey = computed(() => matrixKey(riley.commit, account.value));

  const check = shallowRef<MatrixCheck | null>(null);
  /** when the check on screen was saved, null when this visit computed it */
  const savedAt = ref<number | null>(null);
  /** the run for the account as it is now */
  const live = computed(() => (solving.live.value?.key === wantKey.value ? solving.live.value : null));
  const running = computed(() => !!live.value);
  const progress = computed(() => live.value?.progress.value ?? null);
  const eta = computed(() => progress.value?.eta ?? null);
  /** the teams worked out so far, strongest first, while the run goes on */
  const soFar = computed<MatrixTeam[]>(() => live.value?.partial.value ?? []);
  /** the solve's failure and the packing's, kept apart: a new solve clears only its own */
  const runError = ref<string | null>(null);
  const packError = ref<string | null>(null);
  const error = computed(() => runError.value ?? packError.value);
  const packer = shallowRef<Packer | null>(null);
  /** every adopt / compute takes a number; an answer that arrives for an older one is dropped */
  let turn = 0;

  /** the saved check where it still fits this account and engine */
  async function adopt(): Promise<boolean> {
    const want = wantKey.value;
    const mine = ++turn;
    const show = (kept: { check: MatrixCheck; savedAt: number | null }): true => {
      check.value = kept.check;
      savedAt.value = kept.savedAt;
      sessionCheck = kept;
      return true;
    };
    if (sessionCheck?.check.key === want) return show(sessionCheck);
    const hit = await slot.read(want).catch(() => null);
    if (mine !== turn || wantKey.value !== want) return true; // someone newer is on it
    if (hit?.value.key === want) return show({ check: hit.value, savedAt: hit.savedAt });
    return false;
  }

  /** the account's key as it is now, for the run itself: it outlives this page and its computeds */
  const keyNow = (): (() => string) => {
    const mine = useRileyAccount();
    return () => matrixKey(riley.commit, mine.value);
  };

  function startRun(): Promise<MatrixCheck> {
    const now = account.value;
    return solving.start({
      key: wantKey.value,
      keyNow,
      work: async ({ signal, memory, onProgress, onPartial }) => {
        onProgress({ phase: "teams", done: 0, total: 1, label: "Starting", eta: null });
        let from: { at: number; done: number } | null = null;
        const result = await runMatrixCheck(riley, {
          account: now,
          signal,
          known: memory,
          onPartial,
          onProgress: (p) => {
            if (p.phase === "solve") from ??= { at: performance.now(), done: Math.max(p.done, memory.size) };
            onProgress({ ...p, eta: from ? etaSeconds(p.done - from.done, p.total - from.done, performance.now() - from.at) : null });
          },
        });
        if (signal.aborted) return result;
        // kept here, not by the page: the page may be gone
        sessionCheck = { check: result, savedAt: null };
        void slot.write(result.key, result).catch(() => false); // not kept: the next visit solves again
        return result;
      },
    }).promise;
  }

  /** start the solve, or join the one that is going on */
  async function compute(): Promise<void> {
    if (!hasAccount.value) return;
    const mine = ++turn;
    runError.value = null;
    try {
      const result = await startRun();
      if (mine !== turn) return;
      check.value = result;
      savedAt.value = null;
    } catch (e) {
      if (mine !== turn || (e as { name?: string })?.name === "AbortError") return;
      runError.value = e instanceof Error ? e.message : String(e);
    }
  }

  function cancel(): void {
    solving.stop();
  }

  /** the check on screen is of another account state (the account moved while the page was open, or a run was cancelled) */
  const stale = computed(() => !!check.value && check.value.key !== wantKey.value);

  async function refresh(): Promise<void> {
    if (!hasAccount.value) {
      cancel();
      check.value = null;
      return;
    }
    const had = await adopt();
    // nothing kept, or a run for this account is still going on (left behind by an earlier visit): start it or join it
    if (!had || live.value) void compute();
  }
  // a fresh check whenever the account or its builds move: one still running for the old state stops itself
  watch(wantKey, () => void refresh());

  /* ---------------------------------------------------------------------------------------- the plan */

  const roster = computed(() => check.value?.roster ?? []);
  /** one row per Vigor pool: what the pickers list */
  const pools = computed(() => poolsOf(roster.value));
  const phase = computed(() => options.phase?.() ?? null);
  const planOptions = computed<PlanOptions>(() => planOptionsOf(prefs, roster.value, phase.value));
  /** the Emergency Agent the plan counts, and whose choice it is */
  const emergency = computed(() => emergencyOf(prefs, roster.value, phase.value));
  /** the player picks an Emergency Agent (null: none) — for the phase known now, so the game's never overrides it */
  /** a choice made on this visit before the phase was known: it is the player's choice for the phase that lands */
  let pickedBeforePhase = false;
  function chooseEmergency(appKey: string | null): void {
    prefs.emergency = appKey;
    const id = phase.value?.id;
    pickedBeforePhase = !id;
    if (id) prefs.emergencyPhase = id;
    else delete prefs.emergencyPhase;
  }
  // the phase lands after the player has picked by hand (a slow feed): the hand pick stands, stamped with that phase
  watch(phase, (p) => {
    if (p && pickedBeforePhase) {
      prefs.emergencyPhase = p.id;
      pickedBeforePhase = false;
    }
  }, { flush: "sync" });
  const plan = computed<MatrixPlan | null>(() => (check.value && packer.value ? planMatrix(check.value.teams, check.value.roster, packer.value, planOptions.value) : null));
  /** the plan with no pin, nobody left out, no team ruled out — only where the player made such a choice */
  const best = computed<MatrixPlan | null>(() =>
    check.value && packer.value && hasChoices(planOptions.value)
      ? planMatrix(check.value.teams, check.value.roster, packer.value, { emergency: planOptions.value.emergency, maxTeams: planOptions.value.maxTeams, bare: true })
      : null,
  );
  const cost = computed(() => (best.value && plan.value ? costOfChoices(best.value, plan.value) : null));
  /** what each fielded resonator adds (app key → DPR). Read only while its list is open: a pinned team's members
   *  cost a plan each */
  const worth = computed<Record<string, number>>(() => (check.value && packer.value && plan.value ? worthOf(check.value.teams, check.value.roster, packer.value, planOptions.value, plan.value) : {}));

  /** resonators the check dressed in Riley's standard spread: the account has no echoes of theirs (app keys) */
  const unbuilt = computed(() => {
    const seen = new Map<string, boolean>();
    for (const t of check.value?.teams ?? []) for (const m of t.members) if (!seen.has(m.appKey)) seen.set(m.appKey, m.ownEchoes);
    return roster.value.filter((r) => seen.get(r.appKey) === false).map((r) => r.appKey);
  });

  const inPlan = computed(() => new Set(plan.value?.teams.map((t) => t.id) ?? []));
  /** the teams the plan does not field, strongest first */
  const others = computed<MatrixTeam[]>(() => (check.value?.teams ?? []).filter((t) => !inPlan.value.has(t.id)));

  const toggle = (list: string[], id: string): void => {
    const at = list.indexOf(id);
    if (at >= 0) list.splice(at, 1);
    else list.push(id);
  };
  function togglePin(id: string): void {
    const at = prefs.banned.indexOf(id);
    if (at >= 0) prefs.banned.splice(at, 1);
    toggle(prefs.pinned, id);
  }
  function toggleBan(id: string): void {
    const at = prefs.pinned.indexOf(id);
    if (at >= 0) prefs.pinned.splice(at, 1);
    toggle(prefs.banned, id);
  }
  function toggleExclude(appKey: string): void {
    toggle(prefs.exclude, appKey);
  }
  function excludeUnbuilt(): void {
    for (const k of unbuilt.value) if (!prefs.exclude.includes(k)) prefs.exclude.push(k);
  }
  function resetChoices(): void {
    prefs.exclude.splice(0);
    prefs.pinned.splice(0);
    prefs.banned.splice(0);
  }

  /** Riley's packing beside the check: without it there are teams and no plan */
  let packing: Promise<void> | null = null;
  function loadPacking(): Promise<void> {
    if (packer.value) return Promise.resolve();
    packError.value = null;
    packing ??= (options.packer ?? loadPacker)()
      .then(
        (p) => {
          packer.value = p;
        },
        (e) => {
          packError.value = `Riley's packing did not load: ${e instanceof Error ? e.message : String(e)}`;
        },
      )
      .finally(() => (packing = null));
    return packing;
  }

  /** "Try again" under an error: whatever is missing — the packing, the check, or both */
  async function retry(): Promise<void> {
    const solveFailed = !!runError.value;
    runError.value = null;
    await loadPacking();
    if (solveFailed || !check.value || stale.value) await compute();
  }

  onMounted(() => {
    void loadPacking();
    void refresh();
  });
  onBeforeUnmount(() => {
    turn++; // the run goes on without this page
  });

  return {
    prefs,
    hasAccount,
    check,
    savedAt,
    stale,
    running,
    progress,
    eta,
    soFar,
    error,
    compute,
    retry,
    cancel,
    roster,
    pools,
    planOptions,
    emergency,
    chooseEmergency,
    plan,
    best,
    cost,
    worth,
    unbuilt,
    others,
    togglePin,
    toggleBan,
    toggleExclude,
    excludeUnbuilt,
    resetChoices,
  };
}
