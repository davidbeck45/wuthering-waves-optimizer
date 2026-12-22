// Wuthering Tools+ — /weapons' data: the roster ranking (the cache entry /my-rankings and /account share when it
// holds this exact data, else a progressive rankRoster run), then the weapon-value run on top of it (its own cache,
// keyed by the same fingerprint). Both stay on the main thread in slices, as on /account; a generation counter drops
// late callbacks. Both belong to the app and not to this page: leave it and they go on, come back and they are joined
// (rankingCache.ts `sharedRanking`, perf/backgroundRun.ts). Either cache missing in this tab, the result this browser
// saved for the same fingerprint and app build (persist/savedResults.ts) is shown instead of a run; and while a run
// works, the last whole values stay on screen, marked with their age (`earlier`; batch 31 audit, perf-04, perf-06).
import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch } from "vue";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { isSetUp, rankRoster, type RosterRanking } from "../myRankings/rankRoster";
import { rankingFingerprint, rankingResultKey, readCachedRanking, readSavedRanking, sharedRanking } from "../myRankings/rankingCache";
import { backgroundRun } from "../perf/backgroundRun";
import { mainThreadTurn } from "../perf/mainThreadTurn";
import { lostChunk, tabCopyStamp } from "../persist/savedResults";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { WEAPON_VALUE_VERSION, weaponValue, type CharacterWeaponValue, type WeaponValueProgress, type WeaponValueResult } from "./weaponValue";
import { WEAPON_VALUE_CACHE_KEY, createValueCache } from "./valueCache";

export type RunState = "idle" | "ranking" | "scoring" | "done" | "error";

export interface RunStatus {
  state: RunState;
  done: number;
  total: number;
  label: string;
  /** served from this tab's cache or this browser's saved results */
  restored: boolean;
  /** when the weapon values shown were saved (ms), if they came from this browser's saved results */
  savedAt: number | null;
  computedAt: string | null;
  error: string | null;
  /** did not fully score: shown on this page, not kept past it */
  partial?: boolean;
}

const idle = (): RunStatus => ({ state: "idle", done: 0, total: 0, label: "", restored: false, savedAt: null, computedAt: null, error: null });
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(toRaw(value) ?? null)) as T;

export const valueCache = createValueCache<WeaponValueResult>(
  WEAPON_VALUE_CACHE_KEY,
  WEAPON_VALUE_VERSION,
  (v) => Array.isArray((v as WeaponValueResult)?.rows) && !(v as WeaponValueResult).cancelled,
  "weaponValue",
);

/** how often rows scored during a run are put on the list */
const LAND_EVERY_MS = 1000;

/** The running scoring belongs to the app: one at a time, whichever page is open. */
const valuing = backgroundRun<WeaponValueResult, WeaponValueProgress, CharacterWeaponValue[], null>(() => null);
const valueTurn = mainThreadTurn();

export function useWeaponValueData() {
  const characterStore = useCharacterStore();
  const inventoryStore = useInventoryStore();
  const teamStore = useTeamRotationsStore();
  const { characters } = storeToRefs(characterStore) as unknown as { characters: { value: Record<string, Record<string, any>> } };
  const { teams } = storeToRefs(teamStore) as unknown as { teams: { value: Array<Record<string, any>> } };

  const setUpCount = computed(() => Object.values(characters.value ?? {}).filter((c) => isSetUp(c)).length);
  const ownedKeys = computed(() => Object.keys(characters.value ?? {}).filter((k) => isSetUp(characters.value[k])));

  // the ranking with the investment estimates on (the /my-rankings default), so the three pages share one entry
  const fingerprint = (): string =>
    rankingFingerprint({
      characters: toRaw(characters.value ?? {}),
      echoes: toRaw(inventoryStore.echoes ?? []),
      teams: toRaw(teams.value ?? []),
      investment: true,
      autoTeamBuffs: autoTeamBuffs.value,
    });

  const ranking = shallowRef<RosterRanking | null>(null);
  const result = shallowRef<WeaponValueResult | null>(null);
  /** rows scored so far while a run is in progress */
  const liveRows = shallowRef<CharacterWeaponValue[] | null>(null);
  const status = ref<RunStatus>(idle());
  const fp = ref("");
  /** the last whole values, of the account before its last change, until the new ones are here */
  const earlier = shallowRef<{ rows: CharacterWeaponValue[]; at: number } | null>(null);
  const earlierAt = computed(() => (result.value ? null : (earlier.value?.at ?? null)));
  const rows = computed<CharacterWeaponValue[]>(() => result.value?.rows ?? earlier.value?.rows ?? liveRows.value ?? []);
  /** set-up characters still waiting for their row (skeletons). They stand from the first paint, before a run (or a
   *  saved result) has been looked for, and through scoring's start, which has no total until its first progress
   *  report: an empty list that filled about a second later pushed the help block below it off a phone's screen
   *  (layout shift 0.37, batch 21 audit perf-04) */
  const pending = computed(() => {
    const s = status.value;
    if (earlierAt.value) return 0;
    if (s.state === "ranking" || (s.state === "idle" && !result.value)) return setUpCount.value;
    if (s.state === "scoring") return Math.max(0, (s.total || setUpCount.value) - rows.value.length);
    return 0;
  });

  let generation = 0;
  let leaveRanking: (() => void) | null = null;
  let leaveValues: (() => void) | null = null;

  /** Keep the last whole values on screen while the new ones are worked out: what this page shows now, else the last
   *  ones this browser saved. */
  function keepLast(key: string, gen: number): void {
    const setUp = ownedKeys.value;
    const keep = (from: WeaponValueResult, at: number): void => {
      const here = from.rows.filter((r) => setUp.includes(r.id));
      earlier.value = here.length && here.length * 2 >= from.rows.length ? { rows: here, at: Date.parse(from.computedAt) || at } : null;
    };
    if (result.value) {
      if (!status.value.partial) keep(result.value, Date.now());
      return;
    }
    if (earlier.value) return; // changed again before the new ones were whole
    void valueCache.readEarlier((f) => f !== key && f.slice(-2) === key.slice(-2)).then((last) => {
      if (last && gen === generation && !result.value) keep(last.value, last.savedAt);
    });
  }

  /** Score (or restore) everything for the data as it is now. `force` skips both caches. */
  async function refresh(force = false): Promise<void> {
    leaveValues?.();
    const gen = ++generation;
    if (!setUpCount.value) {
      ranking.value = null;
      result.value = null;
      earlier.value = null;
      status.value = idle();
      return;
    }
    const key = fingerprint();
    fp.value = key;
    // values for this account as it is now go on and are joined below; those for another state make room
    if (force || !valuing.live.value?.key.startsWith(key)) valuing.stop();
    const data = { characters: clone(characters.value ?? {}), echoes: clone(inventoryStore.echoes ?? []), teams: clone(teams.value ?? []) };

    // 1. the roster ranking (best rotations, fieldable teams)
    let base = force ? null : readCachedRanking(key);
    if (!base && !force) {
      base = (await readSavedRanking(key))?.ranking ?? null;
      if (gen !== generation) return;
    }
    if (!base) {
      keepLast(key, gen);
      result.value = null;
      liveRows.value = [];
      status.value = { ...idle(), state: "ranking", label: "ranking your roster" };
      // one run per fingerprint in this tab: /account or /my-rankings may have started it (rankingCache.ts)
      const shared = sharedRanking(
        key,
        (onProgress) => rankRoster(data.characters, data.echoes, data.teams, { investment: true, autoTeamBuffs: autoTeamBuffs.value, onProgress }),
        {
          onProgress: ({ done, total, label }) => {
            if (gen === generation) status.value = { ...status.value, done, total, label };
          },
        },
      );
      leaveRanking?.();
      leaveRanking = shared.leave;
      try {
        base = await shared.promise;
      } catch (err) {
        if (gen === generation) {
          status.value = { ...idle(), state: "error", error: err instanceof Error ? err.message : String(err) };
          liveRows.value = null;
        }
        return;
      } finally {
        shared.leave();
      }
      // the run writes the cache itself (a ranking that outlived the page still scored exactly `key`'s data)
      if (gen !== generation) return;
    }
    ranking.value = base;
    const resultKey = rankingResultKey(key, base);
    fp.value = resultKey;

    // 2. weapon value on top of it
    let cached = force ? null : valueCache.read(resultKey);
    let savedAt: number | null = null;
    if (!cached && !force) {
      const saved = await valueCache.readSaved(resultKey);
      if (gen !== generation) return;
      if (saved) ({ value: cached, savedAt } = saved);
    }
    if (cached) {
      result.value = cached;
      liveRows.value = null;
      status.value = { ...idle(), state: "done", restored: true, savedAt, computedAt: cached.computedAt, done: cached.rows.length, total: cached.rows.length };
      return;
    }
    keepLast(resultKey, gen);
    result.value = null;
    liveRows.value = [];
    status.value = { ...idle(), state: "scoring", label: "starting" };
    const from = base;
    const isWhole = (out: WeaponValueResult): boolean => !from.incomplete && !out.errors.length && !lostChunk();
    const run = valuing.start({
      key: resultKey,
      keyNow: () => () => resultKey, // a change of the account elsewhere does not stop it: `refresh` starts the next one
      work: async ({ signal, onProgress, onPartial }) => {
        const stamp = tabCopyStamp();
        const landed: CharacterWeaponValue[] = [];
        let shown = 0;
        let landedAt = 0;
        const out = await weaponValue(data.characters, data.echoes, data.teams, from, {
          autoTeamBuffs: autoTeamBuffs.value,
          signal: { get cancelled() { return signal.aborted; } },
          mayWork: () => signal.aborted || valueTurn.mayWork(),
          onProgress: (p, row) => {
            onProgress(p);
            if (row) landed.push(row);
            // rows land together, at most once a second: each landing sorts the list again and moves it (perf-13)
            if (landed.length > shown && Date.now() - landedAt >= LAND_EVERY_MS) {
              onPartial([...landed]);
              shown = landed.length;
              landedAt = Date.now();
            }
          },
        });
        // kept here, not by the page: the page may be gone. What did not fully score stays in this tab; nothing is kept
        // when Clear was pressed during the run (as `sharedRanking`)
        if (!signal.aborted && tabCopyStamp() === stamp) valueCache.write(resultKey, out, undefined, isWhole(out));
        return out;
      },
    });
    leaveValues = valueTurn.watch();
    const follow = watch(
      [run.progress, run.partial],
      ([p, landed]) => {
        if (gen !== generation) return;
        if (p) status.value = { ...status.value, done: p.done, total: p.total, label: p.label };
        if (landed) liveRows.value = landed;
      },
      { immediate: true },
    );
    try {
      const out = await run.promise;
      if (gen !== generation) return;
      result.value = out;
      earlier.value = null;
      status.value = { ...idle(), state: "done", computedAt: out.computedAt, done: out.rows.length, total: out.rows.length, error: out.errors.length ? `${out.errors.length} scoring errors` : null, partial: !isWhole(out) };
    } catch (err) {
      if (gen === generation) status.value = (err as { name?: string })?.name === "AbortError" ? idle() : { ...idle(), state: "error", error: err instanceof Error ? err.message : String(err) };
    } finally {
      follow();
      if (gen === generation) {
        leaveValues?.();
        liveRows.value = null;
      }
    }
  }

  watch(autoTeamBuffs, () => void refresh());
  onBeforeUnmount(() => {
    leaveRanking?.();
    leaveValues?.();
    generation += 1; // late callbacks are ignored; the runs themselves go on and keep their result
  });

  return {
    characters,
    teams,
    inventoryEchoes: computed(() => (inventoryStore.echoes ?? []) as any[]),
    setUpCount,
    ownedKeys,
    ranking,
    result,
    rows,
    pending,
    /** set while the rows on screen are the last whole values: when they were worked out */
    earlierAt,
    status,
    fingerprint: fp,
    refresh,
    setActiveCharacter: (id: string) => characterStore.setActiveCharacter(id),
  };
}
