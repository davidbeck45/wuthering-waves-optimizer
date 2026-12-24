// Wuthering Tools+ — the /account page's data: the Account State from the stores, the roster ranking (the
// /my-rankings cache when it holds this exact data, else a progressive rankRoster run), then the investment plan
// on top of it (its own cache, keyed by the same fingerprint). Either cache missing in this tab, the result this browser
// saved for the same fingerprint and app build (persist/savedResults.ts) is painted instead of a run. Both runs stay on the main thread, in slices: the
// ranking yields between characters and teams, the plan every ~12 ms of engine work, so the page never freezes. Both
// belong to the app and not to this page: leave it and they go on, come back and they are joined (rankingCache.ts
// `sharedRanking`, perf/backgroundRun.ts). While they work the page keeps the last whole figures on screen
// (`earlier`), marked with their age; nothing is worked out from those (batch 31 audit, perf-04, perf-06).
import { erNeedsKey, erNeedsOf } from "../energy/energySubstats";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch } from "vue";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { isSetUp, rankRoster, type CharacterRank, type RosterRanking, type TeamRank } from "../myRankings/rankRoster";
import { onlySetUp, rankingFingerprint, rankingResultKey, readCachedRanking, readEarlierRanking, readSavedRanking, sharedRanking } from "../myRankings/rankingCache";
import { backgroundRun } from "../perf/backgroundRun";
import { mainThreadTurn } from "../perf/mainThreadTurn";
import { tabCopyStamp } from "../persist/savedResults";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { accountStateOf } from "./accountState";
import { pacedProgress } from "./pacedProgress";
import { investPlan, type InvestItem, type InvestPlan, type InvestProgress } from "./investPlan";
import { planSavedUnder, readCachedPlan, readSavedPlan, writeCachedPlan } from "./investCache";

export type RunState = "idle" | "running" | "done" | "error";

export interface RunStatus {
  state: RunState;
  done: number;
  total: number;
  label: string;
  /** served from this tab's cache or the saved results instead of scored on this visit */
  restored: boolean;
  /** when the saved result shown was saved (ms), set when it came from this browser's saved results, not this tab */
  savedAt: number | null;
  computedAt: string | null;
  error: string | null;
  /** did not fully score: shown on this page, not kept past it */
  partial?: boolean;
}

const idle = (): RunStatus => ({ state: "idle", done: 0, total: 0, label: "", restored: false, savedAt: null, computedAt: null, error: null });
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(toRaw(value) ?? null)) as T;

/** The last whole answer, of the account before its last change: on screen while the new one is worked out. */
export interface EarlierAccount {
  ranking: RosterRanking;
  items: InvestItem[] | null;
  /** when it was worked out (ms) */
  at: number;
}

/** The running plan belongs to the app: one at a time, whichever page is open. */
const planning = backgroundRun<InvestPlan, InvestProgress, InvestItem[], null>(() => null);
const planTurn = mainThreadTurn();

export function useAccountData() {
  const characterStore = useCharacterStore();
  const inventoryStore = useInventoryStore();
  const teamStore = useTeamRotationsStore();
  const { characters, favoriteCharacters } = storeToRefs(characterStore) as unknown as {
    characters: { value: Record<string, Record<string, any>> };
    favoriteCharacters: { value: string[] };
  };
  const { teams } = storeToRefs(teamStore) as unknown as { teams: { value: Array<Record<string, any>> } };

  const account = computed(() =>
    accountStateOf(characters.value ?? {}, { echoes: inventoryStore.echoes ?? [], equipped: inventoryStore.equipped ?? {} }, teams.value ?? []),
  );
  const setUpCount = computed(() => Object.values(characters.value ?? {}).filter((c) => isSetUp(c)).length);
  const ownedKeys = computed(() => Object.keys(characters.value ?? {}).filter((k) => isSetUp(characters.value[k])));

  // the ranking runs with the investment estimates on (the /my-rankings default), so the two pages share one cache entry
  const fingerprint = (): string =>
    rankingFingerprint({
      characters: toRaw(characters.value ?? {}),
      echoes: toRaw(inventoryStore.echoes ?? []),
      teams: toRaw(teams.value ?? []),
      investment: true,
      autoTeamBuffs: autoTeamBuffs.value,
    });

  // ---- the roster ranking
  const ranking = shallowRef<RosterRanking | null>(null);
  const liveRanking = shallowRef<{ characters: CharacterRank[]; teams: TeamRank[] } | null>(null);
  const rankingStatus = ref<RunStatus>(idle());
  /** the last whole answer, until the new one is here */
  const earlier = shallowRef<EarlierAccount | null>(null);
  /** what the cards show while a run is in progress: the last whole ranking, else the rows scored so far */
  const shownRanking = computed<RosterRanking | null>(() =>
    ranking.value ??
    earlier.value?.ranking ??
    (liveRanking.value ? ({ enemy: null, teamsSkipped: 0, computedAt: "", ...liveRanking.value } as unknown as RosterRanking) : null),
  );

  // ---- the investment plan
  const plan = shallowRef<InvestPlan | null>(null);
  const liveItems = shallowRef<InvestItem[] | null>(null);
  const planStatus = ref<RunStatus>(idle());
  /** worked out from the account as it is now: what a next step may be taken from */
  const freshItems = computed<InvestItem[] | null>(() => liveItems.value ?? plan.value?.items ?? null);
  const shownItems = computed<InvestItem[] | null>(() => plan.value?.items ?? earlier.value?.items ?? liveItems.value);

  /** when the figures shown were worked out, while they are the last answer and not yet the new one (ms) */
  const earlierAt = computed(() => (ranking.value ? null : (earlier.value?.at ?? null)));
  const earlierItemsAt = computed(() => (plan.value || !earlier.value?.items ? null : earlier.value.at));

  let generation = 0;
  let rankingFp = "";
  let leaveRanking: (() => void) | null = null;
  let leavePlan: (() => void) | null = null;

  /** Keep the last whole answer on screen while the new one is worked out: what this page shows now, else the last one
   *  this browser saved. */
  function keepLast(fp: string, gen: number): void {
    const setUp = ownedKeys.value;
    const keep = (from: RosterRanking, items: InvestItem[] | null, at: number): void => {
      const kept = onlySetUp(from, setUp);
      earlier.value = kept && { ranking: kept, items: items?.filter((i) => setUp.includes(i.characterId)) ?? null, at: Date.parse(from.computedAt) || at };
    };
    if (ranking.value) {
      if (!ranking.value.incomplete) keep(ranking.value, plan.value && !planStatus.value.partial ? plan.value.items : null, Date.now());
      return;
    }
    if (earlier.value) {
      // changed again before the new one was whole: the same figures, without who has gone meanwhile
      const { ranking: from, items, at } = earlier.value;
      const kept = onlySetUp(from, setUp);
      earlier.value = kept && { ranking: kept, items: items?.filter((i) => setUp.includes(i.characterId)) ?? null, at };
      return;
    }
    void (async () => {
      const last = await readEarlierRanking(fp, setUp);
      if (!last || gen !== generation || ranking.value) return;
      keep(last.ranking, null, last.savedAt);
      const saved = await readSavedPlan(last.fingerprint);
      if (saved && gen === generation && earlier.value) keep(last.ranking, saved.plan.items, last.savedAt);
    })();
  }

  async function runPlan(rankingFp: string, gen: number, data: { characters: any; echoes: any[]; teams: any[] }, base: RosterRanking, force: boolean): Promise<void> {
    // Wuthering Tools+ saved results: the plan this browser saved for this exact ranking paints at once, before the
    // energy check answers; the ER needs it was planned against are confirmed below (same data and build give the
    // same needs, so it almost always holds — when not, it is planned again as before)
    const saved = force ? null : await readSavedPlan(rankingFp);
    if (gen !== generation) return;
    if (saved) {
      plan.value = saved.plan;
      planStatus.value = { ...idle(), state: "done", restored: true, savedAt: saved.savedAt, computedAt: saved.plan.computedAt };
    }
    // Wuthering Tools+ energy check: ER counts as a floor in the gains, so the cache keys on the needs too
    const erNeeds = await erNeedsOf(useEnergyNeeds()).catch(() => ({}));
    if (gen !== generation) return;
    const fp = `${rankingFp}|er:${erNeedsKey(erNeeds)}`;
    if (saved?.key === fp) {
      writeCachedPlan(fp, saved.plan); // this tab's copy (already saved)
      return;
    }
    const cached = force ? null : readCachedPlan(fp);
    if (cached) {
      plan.value = cached;
      planStatus.value = { ...idle(), state: "done", restored: true, computedAt: cached.computedAt };
      return;
    }
    plan.value = null;
    liveItems.value = [];
    planStatus.value = { ...idle(), state: "running", total: base.characters.length, label: "starting" };
    const run = planning.start({
      key: fp,
      // it is not stopped by a change of the account elsewhere: it still ends as the last whole answer, and this page
      // starts the next one itself (`refresh`)
      keyNow: () => () => fp,
      work: async ({ signal, onProgress, onPartial }) => {
        const stamp = tabCopyStamp();
        const paintDue = pacedProgress(); // each paint re-renders the page: at most one per 300 ms
        const result = await investPlan(data.characters, data.echoes, data.teams, base, {
          autoTeamBuffs: autoTeamBuffs.value,
          erNeeds,
          signal: { get cancelled() { return signal.aborted; } },
          mayWork: () => signal.aborted || planTurn.mayWork(),
          onProgress: (p: InvestProgress, items) => {
            if (!paintDue(p.done, p.total)) return;
            onProgress(p);
            onPartial(items);
          },
        });
        // kept here, not by the page: the page may be gone. What did not fully score stays in this tab; nothing is kept
        // when Clear was pressed during the run (as `sharedRanking`)
        const savedUnder = planSavedUnder(rankingFp, base, result);
        if (!signal.aborted && tabCopyStamp() === stamp) writeCachedPlan(fp, result, savedUnder ? undefined : null, savedUnder);
        return result;
      },
    });
    leavePlan?.();
    leavePlan = planTurn.watch();
    const follow = watch(
      [run.progress, run.partial],
      ([p, items]) => {
        if (gen !== generation) return;
        if (p) planStatus.value = { ...planStatus.value, done: p.done, total: p.total, label: p.label };
        if (items) liveItems.value = items;
      },
      { immediate: true },
    );
    try {
      const result = await run.promise;
      if (gen !== generation) return;
      plan.value = result;
      planStatus.value = { ...idle(), state: "done", computedAt: result.computedAt, done: result.characters, total: result.characters, error: result.errors.length ? `${result.errors.length} scoring errors` : null, partial: !planSavedUnder(rankingFp, base, result) };
    } catch (err) {
      if (gen === generation) planStatus.value = (err as { name?: string })?.name === "AbortError" ? idle() : { ...idle(), state: "error", error: err instanceof Error ? err.message : String(err) };
    } finally {
      follow();
      if (gen === generation) {
        leavePlan?.();
        liveItems.value = null;
      }
    }
  }

  /** Score (or restore) everything for the data as it is now. `force` skips both caches. */
  async function refresh(force = false): Promise<void> {
    if (!setUpCount.value) {
      generation += 1; // a run in flight was for the account that is gone
      ranking.value = null;
      plan.value = null;
      earlier.value = null;
      return;
    }
    const gen = ++generation;
    leavePlan?.();
    const fp = fingerprint();
    const changed = fp !== rankingFp;
    rankingFp = fp;
    // a plan for this account as it is now goes on and is joined below; one for another state makes room
    if (force || !planning.live.value?.key.startsWith(fp)) planning.stop();
    const data = { characters: clone(characters.value ?? {}), echoes: clone(inventoryStore.echoes ?? []), teams: clone(teams.value ?? []) };
    let base = force ? null : readCachedRanking(fp);
    let savedAt: number | null = null;
    if (!base && !force) {
      const saved = await readSavedRanking(fp);
      if (gen !== generation) return;
      if (saved) ({ ranking: base, savedAt } = saved);
    }
    if (base) {
      // the list on screen belongs to the account before this change: the next step is not taken from it
      if (changed) {
        plan.value = null;
        planStatus.value = idle();
      }
      ranking.value = base;
      rankingStatus.value = { ...idle(), state: "done", restored: true, savedAt, computedAt: base.computedAt };
    } else {
      keepLast(fp, gen);
      ranking.value = null;
      plan.value = null;
      liveRanking.value = { characters: [], teams: [] };
      rankingStatus.value = { ...idle(), state: "running", label: "starting" };
      // one run per fingerprint in this tab: /my-rankings or /weapons may have started it (rankingCache.ts)
      const shared = sharedRanking(
        fp,
        (onProgress) => rankRoster(data.characters, data.echoes, data.teams, { investment: true, teamsFirst: true, autoTeamBuffs: autoTeamBuffs.value, onProgress }),
        {
          onProgress: ({ done, total, label }, finished) => {
            if (gen !== generation) return;
            rankingStatus.value = { ...rankingStatus.value, done, total, label };
            const run = liveRanking.value;
            if (!run || !finished) return;
            liveRanking.value = finished.kind === "character" ? { ...run, characters: [...run.characters, finished.rank] } : { ...run, teams: [...run.teams, finished.rank] };
          },
        },
      );
      leaveRanking?.();
      leaveRanking = shared.leave;
      try {
        base = await shared.promise;
      } catch (err) {
        if (gen === generation) {
          rankingStatus.value = { ...idle(), state: "error", error: err instanceof Error ? err.message : String(err) };
          liveRanking.value = null;
        }
        return;
      } finally {
        shared.leave();
      }
      // the run writes the cache itself (a run that outlived the page still scored exactly `fp`'s data)
      if (gen !== generation) return;
      ranking.value = base;
      liveRanking.value = null;
      rankingStatus.value = { ...idle(), state: "done", computedAt: base.computedAt, done: rankingStatus.value.total, total: rankingStatus.value.total };
    }
    // a forced refresh re-plans too (the plan cache is keyed by the same fingerprint)
    await runPlan(rankingResultKey(fp, base), gen, data, base, force);
    if (gen === generation && plan.value) earlier.value = null;
  }

  watch(autoTeamBuffs, () => void refresh());
  onBeforeUnmount(() => {
    leaveRanking?.();
    leavePlan?.();
    generation += 1; // late callbacks of a run in flight are ignored; the runs themselves go on and keep their result
  });

  return {
    characters,
    favorites: favoriteCharacters,
    inventoryEchoes: computed(() => (inventoryStore.echoes ?? []) as any[]),
    /** the saved teams (Team Rotations), for "With what you own" */
    teams,
    account,
    setUpCount,
    ownedKeys,
    ranking,
    shownRanking,
    rankingStatus,
    plan,
    shownItems,
    freshItems,
    /** set while the figures (the list) on screen are the last whole answer: when it was worked out */
    earlierAt,
    earlierItemsAt,
    planStatus,
    refresh,
    /** the fingerprint the shown ranking was computed for (for tests and the footer) */
    rankingFingerprint: () => rankingFp,
    setActiveCharacter: (id: string) => characterStore.setActiveCharacter(id),
  };
}
