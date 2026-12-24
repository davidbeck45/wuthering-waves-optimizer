// Wuthering Tools+ — the /endgame page's state (the ToA clear check): the season shipped with this build and its
// reset countdown on the player's server clock, the check over Riley's engine (rileyClient, one worker for the app),
// the Vigor plan, and the player's logged clears. Everything heavy runs in the worker; the plan is a few ms here.
//
// localStorage: `wtplus:endgame:prefs` (server region, plan with my pace, time left / used on Calibrate), `wtplus:endgame:check` (the last check,
// reused while its key — engine commit, account, builds, season data — still matches; a check with a team it could not
// time is shown, never kept), `wtplus:endgame:clears`.
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, toRaw, watch } from "vue";
import { storeToRefs } from "pinia";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { rankingFingerprintNow } from "../today/accountFingerprint";
import { rileyClient } from "../engine/rileyClient";
import { useRileyTeamAccounts } from "../engine/useRileyAccount";
import { appKeyOf } from "../rankings/castMapper";
import { CLEAR_LOG_KEY, defaultPace, paceOf, readClearLog, teamSignature, writeClearLog, type ClearLog, type ClockReading, type LoggedClear } from "./crests";
import {
  guessRegion,
  hpPending,
  loadSeason,
  offsetOf,
  seasonStatus,
  SERVER_REGIONS,
  timedFloors,
  toaIndex,
  type ServerRegionId,
  type ToaSeason,
} from "./toaData";
import { checkKey, failedTeams, stoppedTeams, newToaMemory, pinnedAccounts, planInputOf, rankFloor, runToaCheck, standInMembers, type CandidateTeam, type FloorResult, type Progress, type ToaCheck, type ToaMemory } from "./toaRun";
import { toaProgress } from "./toaProgress";
import { onSavedResultsCleared } from "../persist/savedResults";
import { followStorage } from "../storage/followStorage";
import { backgroundRun } from "../perf/backgroundRun";
import { nearMisses, planAlternatives, planOwnFirst, type Plan, type PlanAlternative, type PlanInput } from "./vigorPlan";

export const PREFS_KEY = "wtplus:endgame:prefs";
export const CHECK_KEY = "wtplus:endgame:check";
/** teams timed on every floor: the saved ones always, then by DPS */
export const CANDIDATES = 30;

interface Prefs {
  v: 1;
  region: ServerRegionId;
  usePace: boolean;
  /** what the player types on the Calibrate tab: the time left (the game's countdown) or the time used */
  reading: ClockReading;
}

function readPrefs(raw?: string | null): Prefs {
  const fallback: Prefs = { v: 1, region: guessRegion(-new Date().getTimezoneOffset()), usePace: false, reading: "left" };
  try {
    const p = JSON.parse((raw === undefined ? localStorage.getItem(PREFS_KEY) : raw) ?? "null");
    if (p?.v === 1 && SERVER_REGIONS.some((r) => r.id === p.region)) return { v: 1, region: p.region, usePace: !!p.usePace, reading: p.reading === "used" ? "used" : "left" };
  } catch {
    /* defaults */
  }
  return fallback;
}

function readStoredCheck(): ToaCheck | null {
  try {
    const p = JSON.parse(localStorage.getItem(CHECK_KEY) ?? "null");
    return p?.v === 1 && p.check?.key && Array.isArray(p.check.results) ? (p.check as ToaCheck) : null;
  } catch {
    return null;
  }
}

/** The account the check was made on, as /today reads it (the roster ranking's fingerprint of the three stores): /today
 *  shows the check's count only while the account is still that one (batch 21, journeys J1). null when unreadable. */
function accountFingerprintNow(): string | null {
  try {
    return rankingFingerprintNow(toRaw(useCharacterStore().characters ?? {}), toRaw(useInventoryStore().echoes ?? []), toRaw(useTeamRotationsStore().teams ?? []));
  } catch {
    return null;
  }
}

function storeCheck(check: ToaCheck): void {
  try {
    localStorage.setItem(CHECK_KEY, JSON.stringify({ v: 1, check, fp: accountFingerprintNow() }));
  } catch {
    /* over quota: the check lives for this visit only */
  }
}

/** Kept across visits within the session, so coming back to the page doesn't re-solve. */
let sessionCheck: ToaCheck | null = null;
/** The running check belongs to the app, not to the page: it goes on while the player is elsewhere (backgroundRun.ts). */
const checking = backgroundRun<ToaCheck, Progress, ToaCheck, ToaMemory>(newToaMemory);
onSavedResultsCleared(() => checking.forget());

/** The account as the check reads it, and the key of a check of it. A saved team is solved and timed at its own account
 *  (the builds it pins), every other team at the active builds. */
function useToaAccount(commit: string) {
  const accounts = useRileyTeamAccounts();
  const account = accounts.base;
  const { teams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: Array<{ name?: string; characterIds?: Array<string | null>; buildIds?: Array<string | null> }> } };
  const savedTeams = computed(() =>
    (teams.value ?? []).map((t) => ({ name: String(t.name ?? ""), characterIds: (t.characterIds ?? []).map((x) => (x ? String(x) : null)), account: accounts.ofTeam(t) })),
  );
  const signatures = computed(() => [
    ...new Set(savedTeams.value.map((t) => t.characterIds.filter((x): x is string => !!x)).filter((ids) => ids.length === 3).map(teamSignature)),
  ]);
  const keyFor = (season: ToaSeason): string => checkKey(commit, account.value, season, signatures.value, CANDIDATES, pinnedAccounts(savedTeams.value, account.value));
  return { account, savedTeams, keyFor };
}

export function useToa() {
  const riley = rileyClient();
  const { account, savedTeams, keyFor } = useToaAccount(riley.commit);

  const prefs = reactive(readPrefs());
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

  followStorage(PREFS_KEY, (raw) => {
    Object.assign(prefs, readPrefs(raw));
    written = JSON.stringify(prefs);
  });

  const now = ref(Date.now());
  let tick: ReturnType<typeof setInterval> | null = null;
  const status = computed(() => seasonStatus(toaIndex, now.value, offsetOf(prefs.region)));

  const season = shallowRef<ToaSeason | null>(null);
  const seasonError = ref<string | null>(null);
  watch(
    () => status.value.entry?.file,
    async () => {
      const entry = status.value.entry;
      if (!entry) return;
      try {
        season.value = await loadSeason(entry);
        seasonError.value = null;
      } catch (e) {
        seasonError.value = e instanceof Error ? e.message : String(e);
      }
    },
    { immediate: true },
  );

  const owned = computed(() => Object.entries(account.value.entries).filter(([, e]) => e.owned).map(([name]) => appKeyOf(name)));
  const hasAccount = computed(() => owned.value.length > 0);
  const wantKey = computed(() => (season.value ? keyFor(season.value) : ""));
  /** the floors still waiting for their HP (a season synced before the HP sheet has its block): shown, never timed */
  const pending = computed(() => (season.value ? hpPending(season.value) : []));
  /** is there a floor to time at all? With none, no check runs: the solve would time nothing */
  const canTime = computed(() => !!season.value && timedFloors(season.value).length > 0);

  const check = shallowRef<ToaCheck | null>(null);
  /** the run for the account and season as they are now */
  const live = computed(() => (wantKey.value && checking.live.value?.key === wantKey.value ? checking.live.value : null));
  const running = computed(() => !!live.value);
  const progress = computed<Progress | null>(() => live.value?.progress.value ?? null);
  const error = ref<string | null>(null);
  let mounted = true;
  /** a later request answers for the page; an earlier one's outcome is dropped */
  let turn = 0;
  // the saved teams paint first (about a second); never stored, and its key never matches `wantKey`
  watch(
    () => live.value?.partial.value,
    (partial) => {
      if (partial) check.value = partial;
    },
    { immediate: true, flush: "sync" },
  );

  /** the stored check where it still fits this account and season, else a new one (one with a team it could not time
   *  is no check to keep: its teams are tried again) */
  function adopt(): boolean {
    const want = wantKey.value;
    if (!want) return false;
    for (const c of [check.value, sessionCheck, readStoredCheck()]) {
      if (c?.key === want && !failedTeams(c).length) {
        check.value = c;
        sessionCheck = c;
        return true;
      }
    }
    return false;
  }

  function startRun(on: ToaSeason): Promise<ToaCheck> {
    const now = { account: account.value, savedTeams: savedTeams.value };
    const key = wantKey.value;
    return checking.start({
      key,
      // its own reading of the stores: the run outlives this page and its computeds
      keyNow: () => {
        const mine = useToaAccount(riley.commit);
        return () => mine.keyFor(on);
      },
      work: async ({ signal, memory, onProgress, onPartial }) => {
        onProgress({ phase: "teams", done: 0, total: 1, label: "Starting" });
        // what the check had before a reload is not worked out again (toaProgress.ts)
        const kept = toaProgress(key, memory);
        await kept.recall();
        const tell = (p: Progress): void => {
          onProgress(p);
          kept.keep();
        };
        const result = await runToaCheck(riley, on, { ...now, limit: CANDIDATES, signal, memory, onProgress: tell, onPartial });
        if (!signal.aborted) kept.done();
        // a team the engine failed on (a worker that ran out of memory) is missing from every floor and the plan: shown
        // with a note, kept nowhere, so the next visit or a Recompute times it again (2026-11-08 hunt F4)
        if (!signal.aborted && !failedTeams(result).length) {
          sessionCheck = result;
          storeCheck(result);
        }
        return result;
      },
    }).promise;
  }

  /** start the check, or join the one that is going on */
  async function compute(): Promise<void> {
    if (!season.value || !hasAccount.value || !canTime.value) return;
    const mine = ++turn;
    error.value = null;
    try {
      const result = await startRun(season.value);
      if (mine === turn && mounted) check.value = result;
    } catch (e) {
      if (mine !== turn || !mounted || (e as { name?: string })?.name === "AbortError") return;
      error.value = e instanceof Error ? e.message : String(e);
    }
  }

  /** the check on screen is of another account state: the account moved, and the new check was stopped or failed */
  const stale = computed(() => !!check.value && !!wantKey.value && check.value.key !== wantKey.value && check.value.key !== `${wantKey.value}|partial`);

  function cancel(): void {
    checking.stop();
  }

  // a fresh check whenever the account, its builds or the season data move (and none fits yet) — a check still
  // running for the old key stops itself (backgroundRun.ts), so it never lands stale
  watch(wantKey, (key) => {
    // half a check of the account before is no answer to keep, and with no account there is nobody to plan for; a whole
    // one stays to read while the new one runs, marked `stale`
    if (check.value?.partial || !hasAccount.value) check.value = null;
    if (!key || !hasAccount.value || !status.value.current) return;
    // a check for this account still going on (left behind by an earlier visit) is joined
    if (!adopt() || live.value) void compute();
  });

  /* ----------------------------------------------------------------------------- calibration and plan */

  const clears = ref<ClearLog>(readClearLog());
  // a second tab logged a clear: take it over, or this tab's next one would write the old list back over it
  followStorage(CLEAR_LOG_KEY, (raw) => (clears.value = readClearLog({ getItem: () => raw })));
  /** the team's own pace (its logged clear), null where it has none */
  const ownPace = (teamId: string): number | null => paceOf(clears.value.clears[teamId]);
  /** the pace the plan uses: the team's own, else the median of the logged ones */
  const paceFor = (teamId: string): number | null => ownPace(teamId) ?? defaultPace(clears.value);
  const hasClears = computed(() => Object.keys(clears.value.clears).length > 0);

  function logClear(team: CandidateTeam, floorId: string, seconds: number, sim: number): void {
    const next: ClearLog = { v: 1, clears: { ...clears.value.clears, [team.id]: { season: season.value?.season ?? 0, floorId, seconds, sim, at: Date.now() } satisfies LoggedClear } };
    clears.value = next;
    writeClearLog(next);
  }
  function forgetClear(teamId: string): void {
    const rest = { ...clears.value.clears };
    delete rest[teamId];
    clears.value = { v: 1, clears: rest };
    writeClearLog(clears.value);
  }

  /** teams the check on screen could not time */
  const failedCount = computed(() => (check.value ? failedTeams(check.value).length : 0));
  /** teams the engine stopped at the account's state, with its words */
  const stopped = computed(() => (check.value ? stoppedTeams(check.value) : []));

  const ranked = computed(() => {
    const out = new Map<string, Array<{ result: FloorResult; team: CandidateTeam }>>();
    if (!check.value || !season.value) return out;
    for (const t of season.value.towers) for (const f of t.floors) if (f.hp) out.set(f.id, rankFloor(check.value, f.id));
    return out;
  });

  const planInput = computed(() =>
    check.value && season.value ? planInputOf(season.value, check.value, { owned: owned.value, paceOf: prefs.usePace ? paceFor : undefined }) : null,
  );
  // no plan while a floor's HP is unpublished: it would seat teams around stages nobody could be timed on
  const planOf = (input: PlanInput): Plan => {
    const mine = new Set(check.value!.candidates.filter((c) => c.saved !== null).map((c) => c.id));
    return planOwnFirst(input, (id) => mine.has(id));
  };
  const plan = computed<Plan | null>(() => {
    if (!planInput.value || pending.value.length) return null;
    return planOf(planInput.value);
  });
  /** resonators the plan times without an echo of their own (batch 36, newcomer-06): said beside the crests it promises */
  const standIns = computed<string[]>(() => {
    const picked = new Set((plan.value?.assignments ?? []).flatMap((a) => (a.option ? [a.option.id] : [])));
    const pinned = pinnedAccounts(savedTeams.value, account.value);
    return standInMembers((check.value?.candidates ?? []).filter((c) => picked.has(c.id)), (id) => pinned.get(id) ?? account.value);
  });
  const alternatives = computed<PlanAlternative[]>(() => (planInput.value && plan.value ? planAlternatives(planInput.value, plan.value, planOf) : []));
  const misses = computed(() => {
    if (!plan.value || !season.value) return [];
    const goals = new Map(season.value.towers.flatMap((t) => t.floors.map((f) => [f.id, f.goals] as const)));
    return nearMisses(plan.value, (id) => goals.get(id) ?? []);
  });

  onMounted(() => {
    tick = setInterval(() => (now.value = Date.now()), 30_000);
    if ((!adopt() || live.value) && wantKey.value && hasAccount.value && status.value.current) void compute();
  });
  onBeforeUnmount(() => {
    if (tick) clearInterval(tick);
    mounted = false; // the check goes on without this page
  });

  return {
    prefs,
    now,
    status,
    season,
    seasonError,
    hasAccount,
    owned,
    pending,
    canTime,
    check,
    stale,
    failedCount,
    stopped,
    running,
    progress,
    error,
    compute,
    cancel,
    ranked,
    plan,
    standIns,
    alternatives,
    misses,
    clears,
    hasClears,
    ownPace,
    paceFor,
    logClear,
    forgetClear,
  };
}
