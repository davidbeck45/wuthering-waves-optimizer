// Wuthering Tools+ — the energy check in the browser: one shared state for every page that shows it (/energy, the
// /my-rankings chips and substat floor). Measures the player's saved teams with Riley's engine on the existing solver
// worker (`rileyClient()`, the Riley run seam) at their account, keeps every measurement in localStorage
// (`wtplus:energy:v1`, energyCache.ts), and reads the ER each build has from the stores (energyHave.ts). Nothing runs
// until a page activates it; the opt-in scan of every team the account can field runs on a small pool of extra solver
// workers with progress and cancel. Created once, in a detached effect scope, so it outlives the page that started it.
import { computed, effectScope, reactive, ref, watch, type ComputedRef, type EffectScope, type Ref } from "vue";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { accountKeyOf } from "../rankings/rileyNames";
import { teamsForAccount } from "../buildTeam/teamForAccount";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { createRileyClient, rileyClient, type RileyClient } from "../engine/rileyClient";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import type { RileyAccount } from "../engine/rileyRun";
import { useRileyTeamAccounts } from "../engine/useRileyAccount";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { energyCacheKey, keepable, loadEnergyCache, saveEnergyCache, type CachedMeasure } from "./energyCache";
import {
  characterFloors, floorOfKit, membersWithoutNeed,
  energySummary,
  isFreeCharacter,
  measureComposition,
  measureKeys,
  memberChecks,
  memberIdOf,
  scanCandidates,
  teamHaves,
  type CharacterFloor,
  type EnergyEngine,
  type EnergySummary,
  type MemberCheck,
  type SlotHave,
  type TeamMeasure,
} from "./energyCheck";
import { menuEnergyRegen } from "./energyHave";
import { savedTeamFor } from "../teamLinks/teamRef";
import { compositionKey, type TeamEnergy } from "./energyNeed";
import { countsFor, isPlayed as isPlayedIn, isPlayedWhole as isPlayedWholeIn, loadPlayTeams, PLAY_TEAMS_KEY, playTeamsFor, savePlayTeams, withoutPlayed, withPlayed, type PlayTeam } from "./energyPlay";
import { teamLabel } from "../display/names";

export type MeasureState = { status: "loading" } | { status: "error"; message: string } | TeamMeasure;

/** One team as the pages render it. */
export interface TeamView {
  /** the composition key (three app keys, sorted) */
  key: string;
  /** a saved team's id, or the composition key */
  id: string;
  name: string;
  /** a team the player saved, one they marked as played (energyPlay.ts), or a composition measured on demand / by the
   *  scan */
  source: "saved" | "played" | "checked";
  characterIds: string[];
  /** a played team marked for some members only (energyPlay.ts `only`): the members it counts for in the needs. Absent:
   *  every member. The team is measured whole; only these members' needs count */
  only?: string[];
  /** null: never asked */
  state: MeasureState | null;
  energy: TeamEnergy | null;
  /** null until both the measurement and the builds' ER are in */
  checks: MemberCheck[] | null;
}

export interface ScanState {
  status: "idle" | "running" | "done" | "cancelled" | "error";
  done: number;
  total: number;
  message: string;
}

/* eslint-disable no-unused-vars -- the parameters of an interface's method types */
export interface EnergyNeeds {
  account: ComputedRef<RileyAccount>;
  /** changes with any account a figure here is worked out at: the active builds or a saved team's pinned ones */
  accountKey: ComputedRef<string>;
  commit: string;
  savedTeams: ComputedRef<TeamView[]>;
  /** every other composition measured for this account (on demand, or by the scan), fieldable ones */
  checkedTeams: ComputedRef<TeamView[]>;
  /** the compositions the player marked as played ("Teams I play", energyPlay.ts) that are not also a saved team, in
   *  the order they were marked; each counts for `floors` as a saved team does */
  playedTeams: ComputedRef<TeamView[]>;
  /** is this composition marked as played: at all, or (with `forId`) for that member */
  isPlayed(characterIds: ReadonlyArray<string | null>, forId?: string): boolean;
  /** is this composition marked for every member */
  isPlayedWhole(characterIds: ReadonlyArray<string | null>): boolean;
  /** mark a composition as played (and measure it), or take the mark off: for every member, or (`only`) for those
   *  members alone (the Transducers tab marks for one resonator). false: the browser refused to keep it */
  markPlayed(characterIds: ReadonlyArray<string | null>, options?: { only?: readonly string[] }): boolean;
  unmarkPlayed(characterIds: ReadonlyArray<string | null>, options?: { only?: readonly string[] }): boolean;
  /** per character, the worst need among the saved and the played teams — the ER floor their weights respect */
  floors: ComputedRef<Map<string, CharacterFloor>>;
  /** the characters a measured saved or played team fields and none of them asks Energy Regen of (energyCheck.ts
   *  `membersWithoutNeed`): "no need" is the energy check's answer for them, not a gap */
  noNeed: ComputedRef<string[]>;
  summary: ComputedRef<EnergySummary>;
  /** the character screen's ER of each character's active build (%), null when not set up */
  haves: Readonly<Record<string, number | null>>;
  havesReady: Ref<boolean>;
  /** saved or played teams being measured, or the builds' ER being read */
  busy: ComputedRef<boolean>;
  scan: Readonly<ScanState>;
  /** start measuring (idempotent): every page that shows the check calls it on mount, `release` on unmount */
  activate(): void;
  release(): void;
  /** `teamId`: the saved team meant, where two hold the same three */
  measure(characterIds: ReadonlyArray<string | null>, options?: { force?: boolean; teamId?: string | null }): Promise<void>;
  measureSaved(options?: { force?: boolean }): Promise<void>;
  /** the view of any composition (a /my-rankings preset row); `name` for the label */
  viewOf(characterIds: ReadonlyArray<string | null>, name?: string, options?: { teamId?: string | null }): TeamView;
  floorFor(characterId: string): CharacterFloor | null;
  /** resolves once the saved teams and the builds' ER are in (or after `timeoutMs`) */
  ready(timeoutMs?: number): Promise<void>;
  /** re-run the saved teams, ignoring what is kept */
  recheck(): Promise<void>;
  scanAll(options?: { force?: boolean }): Promise<void>;
  cancelScan(): void;
  /** changes whenever the needs can change while the account stays the same (batch 8, lane `er-teams`: a team marked
   *  as played). Pages that keep answers worked out on the needs forget them when it changes (useEchoLab.ts) */
  needsEpoch: ComputedRef<string>;
}
/* eslint-enable no-unused-vars */

let shared: EnergyNeeds | null = null;

/** The app's one energy check (created on first use; pinia must be installed). */
export function useEnergyNeeds(): EnergyNeeds {
  if (!shared) {
    const scope = effectScope(true);
    shared = scope.run(() => createEnergyNeeds(scope))!;
  }
  return shared;
}

const idsOf = (team: { characterIds?: Array<string | null> } | null | undefined): string[] => (team?.characterIds ?? []).filter((id): id is string => Boolean(id));
const yieldToUi = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
/** A yield that only gives the event loop back once `budgetMs` of work has run since the last one: the builds' ER is
 *  one calculator build per character (~3 ms on a desktop, several times that on a phone), and 40 of them in one task
 *  would hold a phone's main thread for half a second. */
const timeSlicer = (budgetMs = 12): (() => Promise<void>) => {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < budgetMs) return;
    await yieldToUi();
    since = performance.now();
  };
};
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value ?? null));

/** The seam's browser client as an `EnergyEngine` for one account. */
export function engineOfClient(client: RileyClient, account: RileyAccount, signal?: AbortSignal): EnergyEngine {
  return {
    commit: client.commit,
    teamKeysFor: (ids) => client.teamKeysFor(ids, signal),
    solveMine: (keys) => client.solveMine(keys, { account, signal }),
    wornOf: (solves) => client.wornOf(solves, { account, signal }),
    tracedRun: (key, picks) => client.tracedRun(key, picks, { account, signal }),
  };
}

/** A measured team's energy with only the members a mark counts for (energyPlay.ts `only`). */
function countedEnergy(energy: TeamEnergy, characterIds: string[], only: readonly string[]): TeamEnergy {
  return { ...energy, members: energy.members.filter((m) => only.includes(memberIdOf(m, characterIds))) };
}

function createEnergyNeeds(scope: EffectScope): EnergyNeeds {
  const characterStore = useCharacterStore();
  const inventoryStore = useInventoryStore();
  const teamStore = useTeamRotationsStore();
  const { characters } = storeToRefs(characterStore) as unknown as { characters: Ref<Record<string, any>> };
  const { teams: stored } = storeToRefs(teamStore) as unknown as { teams: Ref<Array<Record<string, any>>> };
  // a Rover under the key this account plays, as the builds' ER and the needs are filed: a team saved with the other form
  // set a floor for a resonator nobody here has, and the one the account plays read "in no team you saved or play"
  const teams = computed(() => teamsForAccount(stored.value, characters.value));
  // a saved team is measured at its own account (the builds it pins), every other composition at the active builds
  const accounts = useRileyTeamAccounts();
  const account = accounts.base;
  const commit = WUWA_CALC_COMMIT;

  const disk: Map<string, CachedMeasure> = loadEnergyCache();
  const measures = reactive<Record<string, MeasureState>>({});
  const inflight = new Map<string, Promise<void>>();
  const keyOf = (ids: ReadonlyArray<string | null | undefined>, acc: RileyAccount = account.value): string => energyCacheKey(commit, acc, ids);
  const prefix = computed(() => keyOf([]));

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleSave = (): void => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveEnergyCache(disk, commit), 400);
  };
  const remember = (key: string, m: TeamMeasure): void => {
    if (!keepable(m)) return;
    disk.set(key, { at: Date.now(), m });
    scheduleSave();
  };
  /** the kept measurements of the current account, into the live state */
  const hydrate = (): void => {
    const p = prefix.value;
    for (const [key, entry] of disk) if (key.startsWith(p) && !measures[key]) measures[key] = entry.m;
  };

  function measure(characterIds: ReadonlyArray<string | null>, options: { force?: boolean; account?: RileyAccount; teamId?: string | null } = {}): Promise<void> {
    const ids = characterIds.filter((id): id is string => Boolean(id));
    const acc = options.account ?? savedTeamFor(saved.value, ids, { id: options.teamId })?.account ?? accounts.ofComposition(ids);
    const key = keyOf(ids, acc);
    const running = inflight.get(key);
    if (running) return running;
    if (!options.force) {
      const current = measures[key];
      if (current && current.status !== "error") return Promise.resolve();
      const kept = disk.get(key);
      if (kept) {
        kept.at = Date.now();
        measures[key] = kept.m;
        scheduleSave();
        return Promise.resolve();
      }
    }
    measures[key] = { status: "loading" };
    const job = measureComposition(engineOfClient(rileyClient(), acc), ids)
      .then((m) => {
        measures[key] = m;
        remember(key, m);
      })
      .catch((error: unknown) => {
        measures[key] = { status: "error", message: error instanceof Error ? error.message : String(error) };
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, job);
    return job;
  }

  // ---- saved teams
  const saved = computed(() =>
    (teams.value ?? [])
      .filter((t) => idsOf(t).length > 0)
      .map((t) => ({ id: String(t.id), name: String(t.name || "Untitled team"), characterIds: idsOf(t), buildIds: (t.buildIds ?? []) as Array<string | null>, raw: t, account: accounts.ofTeam(t) })),
  );
  // the three of a team, a Rover as the form that counts: one saved with the other form is no second team beside its marks
  const threeOf = (ids: ReadonlyArray<string | null>): string => compositionKey(ids.map((id) => id && accountKeyOf(id, characters.value)));
  const savedKeys = computed(() => new Set(saved.value.map((t) => threeOf(t.characterIds))));

  function measureSaved(options: { force?: boolean } = {}): Promise<void> {
    return Promise.all(saved.value.map((t) => measure(t.characterIds, { ...options, account: t.account }))).then(() => undefined);
  }

  // ---- teams I play (energyPlay.ts): measured at the active builds, as any composition the page checks
  const marked = ref<PlayTeam[]>(loadPlayTeams());
  const playTeams = computed(() => playTeamsFor(marked.value, (id) => accountKeyOf(id, characters.value)));
  // another tab marked or removed one: the same list here (the needs follow through `needsEpoch`)
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.key === PLAY_TEAMS_KEY || event.key === null) marked.value = loadPlayTeams();
    });
  }
  const played = computed(() => playTeams.value.filter((t) => !savedKeys.value.has(threeOf(t.characterIds))));
  function measurePlayed(options: { force?: boolean } = {}): Promise<void> {
    return Promise.all(played.value.map((t) => measure(t.characterIds, options))).then(() => undefined);
  }
  const isPlayed = (characterIds: ReadonlyArray<string | null>, forId?: string): boolean => isPlayedIn(playTeams.value, characterIds, forId);
  const isPlayedWhole = (characterIds: ReadonlyArray<string | null>): boolean => isPlayedWholeIn(playTeams.value, characterIds);
  const sameList = (a: readonly PlayTeam[], b: readonly PlayTeam[]): boolean => JSON.stringify(a) === JSON.stringify(b);
  function markPlayed(characterIds: ReadonlyArray<string | null>, options: { only?: readonly string[] } = {}): boolean {
    const next = withPlayed(playTeams.value, characterIds, Date.now(), options.only);
    if (sameList(next, playTeams.value)) return true;
    marked.value = next;
    const kept = savePlayTeams(next);
    void measure(characterIds);
    return kept;
  }
  function unmarkPlayed(characterIds: ReadonlyArray<string | null>, options: { only?: readonly string[] } = {}): boolean {
    const next = withoutPlayed(playTeams.value, characterIds, options.only);
    if (sameList(next, playTeams.value)) return true;
    marked.value = next;
    return savePlayTeams(next);
  }

  // ---- the builds' ER
  const haves = reactive<Record<string, number | null>>({});
  const slotHaves = reactive<Record<string, SlotHave[]>>({});
  const havesReady = ref(false);
  const havesRunning = ref(false);
  let havesJob: Promise<void> | null = null;
  let generation = 0;
  async function refreshHaves(): Promise<void> {
    const mine = ++generation;
    havesRunning.value = true;
    try {
      const chars = clone(characters.value ?? {}) as Record<string, any>;
      const echoes = clone(inventoryStore.echoes ?? []) as any[];
      const next: Record<string, number | null> = {};
      const slice = timeSlicer();
      for (const id of Object.keys(chars)) {
        next[id] = chars[id]?.weapon ? await menuEnergyRegen(id, chars, echoes).catch(() => null) : null;
        await slice();
        if (mine !== generation) return;
      }
      const nextSlots: Record<string, SlotHave[]> = {};
      for (const t of saved.value) {
        // the slots as the team stores them, so each pin meets its own member
        nextSlots[t.id] = await teamHaves({ characterIds: (t.raw.characterIds ?? t.characterIds) as Array<string | null>, buildIds: t.buildIds }, chars, echoes, { auto: autoTeamBuffs.value });
        await slice();
        if (mine !== generation) return;
      }
      for (const k of Object.keys(haves)) if (!(k in next)) delete haves[k];
      Object.assign(haves, next);
      for (const k of Object.keys(slotHaves)) if (!(k in nextSlots)) delete slotHaves[k];
      Object.assign(slotHaves, nextSlots);
      havesReady.value = true;
    } finally {
      if (mine === generation) havesRunning.value = false;
    }
  }
  const startHaves = (): Promise<void> => (havesJob = refreshHaves());

  // ---- activation: nothing runs until a page asks, and nothing watches the stores once the last page has gone (the
  // calculator mutates the character store on every edit; a deep watcher left behind would walk it each time)
  let active = 0;
  let debounce: ReturnType<typeof setTimeout> | null = null;
  let stopWatching: (() => void) | null = null;
  const refresh = (): void => {
    hydrate();
    void startHaves();
    void measureSaved();
    void measurePlayed();
  };
  const onDataChange = (): void => {
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(refresh, 500);
  };
  function activate(): void {
    active += 1;
    if (active !== 1) return;
    // the watchers belong to the shared scope, not to the component that happened to activate first
    stopWatching = scope.run(() => {
      const a = watch([characters, () => inventoryStore.echoes, stored, autoTeamBuffs], onDataChange, { deep: true });
      const b = watch(accounts.key, onDataChange);
      return () => (a(), b());
    })!;
    refresh();
  }
  function release(): void {
    active = Math.max(0, active - 1);
    if (active || !stopWatching) return;
    stopWatching();
    stopWatching = null;
    if (debounce) clearTimeout(debounce);
  }

  // ---- views
  /** `named` null: a composition without a name of its own is named as on every other page (`teamLabel`), its main damage
   *  dealer first once it is measured */
  function viewFrom(ids: string[], id: string, named: string | null, source: TeamView["source"], slots: SlotHave[] | null, acc: RileyAccount = account.value): TeamView {
    const key = compositionKey(ids);
    const state = measures[keyOf(ids, acc)] ?? null;
    const energy = state?.status === "ok" ? state.energy : null;
    const main = energy?.members.find((m) => m.mainDps);
    const name = named ?? teamLabel(ids, main && memberIdOf(main, ids));
    const checks = energy && havesReady.value ? memberChecks(energy, slots ?? haves, ids) : null;
    return { key, id, name, source, characterIds: ids, state, energy, checks };
  }
  const savedTeams = computed(() => saved.value.map((t) => viewFrom(t.characterIds, t.id, t.name, "saved", slotHaves[t.id] ?? null, t.account)));
  const checkedTeams = computed(() => {
    const p = prefix.value;
    const out: TeamView[] = [];
    for (const [key, state] of Object.entries(measures)) {
      if (!key.startsWith(p) || state.status !== "ok") continue;
      // the key carries the ids it was asked with (a Rover form as the player has it); his slot order for display
      const asked = key.slice(p.length).split("+").filter(Boolean);
      if (savedKeys.value.has(threeOf(asked)) || !state.energy.members.every((m) => m.owned)) continue;
      const ids = state.energy.members.map((m) => memberIdOf(m, asked));
      out.push(viewFrom(ids, compositionKey(ids), null, "checked", null));
    }
    return out.sort((a, b) => (b.energy?.total ?? 0) - (a.energy?.total ?? 0));
  });
  const playedTeams = computed(() =>
    played.value.map((t) => {
      const view = viewFrom(t.characterIds, compositionKey(t.characterIds), null, "played", null, accounts.ofComposition(t.characterIds));
      return t.only ? { ...view, only: countsFor(t) } : view;
    }),
  );
  /** the teams the needs read, each with only the members it counts for: a played team marked for some members speaks
   *  for them alone (its measurement stays whole on the view, for the page to show) */
  const countedTeams = computed(() => [...savedTeams.value, ...playedTeams.value].map((t) => (t.only && t.energy ? { ...t, energy: countedEnergy(t.energy, t.characterIds, t.only) } : t)));
  const floors = computed(() => {
    const all = countedTeams.value;
    return characterFloors(
      // the saved teams first: on a tie of need and build, a saved team names the floor as it always did
      all.map((t) => ({ id: t.id, name: t.name, characterIds: t.characterIds, energy: t.energy, source: t.source === "played" ? ("played" as const) : ("saved" as const) })),
      // each team's own build of the member (its pin): where two teams tie on the need, the floor's row is the build with less
      (teamId, characterId) => all.find((t) => t.id === teamId)?.checks?.find((c) => c.characterId === characterId)?.have ?? null,
    );
  });
  const noNeed = computed(() => membersWithoutNeed(countedTeams.value));
  // what the needs rest on beyond the saved teams: each played team and its members' needs once measured. A team being
  // measured again (a recheck) or failed reads as its last needs, one never measured as "-": the epoch moves when the
  // list changes or a measurement with other needs arrives, and never on a render or a recheck that gives the same needs
  const lastNeeds = new Map<string, string>();
  const needsEpoch = computed(() =>
    playedTeams.value
      .map((t) => {
        // only the members the mark counts for: a teammate's need is not this mark's business, and the epoch moves when
        // `only` changes
        const energy = t.energy && t.only ? countedEnergy(t.energy, t.characterIds, t.only) : t.energy;
        const key = `${t.key}${t.only ? `[${t.only.join(",")}]` : ""}`;
        if (energy) lastNeeds.set(key, energy.members.map((m) => `${m.appKey}:${m.need == null ? "-" : Math.round(m.need * 100) / 100}`).join(","));
        return `${key}=${lastNeeds.get(key) ?? "-"}`;
      })
      .sort()
      .join(";"),
  );
  const summary = computed(() => energySummary(savedTeams.value.map((t) => ({ checks: t.checks }))));
  const busy = computed(() => havesRunning.value || savedTeams.value.some((t) => t.state?.status === "loading") || playedTeams.value.some((t) => t.state?.status === "loading"));

  function viewOf(characterIds: ReadonlyArray<string | null>, name?: string, options: { teamId?: string | null } = {}): TeamView {
    const ids = characterIds.filter((id): id is string => Boolean(id));
    const savedTeam = savedTeamFor(saved.value, ids, { id: options.teamId });
    if (savedTeam) return savedTeams.value.find((t) => t.id === savedTeam.id)!;
    return viewFrom(ids, compositionKey(ids), name ?? null, "checked", null);
  }

  /** the latest builds'-ER job, followed through when a data change superseded the one being awaited */
  async function havesSettled(): Promise<void> {
    for (let i = 0; i < 5 && havesJob; i++) {
      const job = havesJob;
      await job;
      if (job === havesJob) return;
    }
  }

  async function ready(timeoutMs = 20000): Promise<void> {
    // a one-shot read when no page keeps the check active (nothing left watching afterwards)
    if (!active) hydrate();
    const haves = active && havesJob ? havesSettled() : startHaves().then(havesSettled);
    const work = Promise.all([measureSaved(), measurePlayed(), haves]).then(() => undefined);
    await Promise.race([work, new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))]);
  }

  async function recheck(): Promise<void> {
    rileyClient().clear();
    await Promise.all([measureSaved({ force: true }), measurePlayed({ force: true }), startHaves()]);
  }

  // ---- the opt-in scan: every composition the account can field, on a small worker pool
  const scan = reactive<ScanState>({ status: "idle", done: 0, total: 0, message: "" });
  let scanAbort: AbortController | null = null;
  async function scanAll(options: { force?: boolean } = {}): Promise<void> {
    if (scan.status === "running") return;
    const abort = (scanAbort = new AbortController());
    const signal = abort.signal;
    const acc = account.value;
    Object.assign(scan, { status: "running", done: 0, total: 0, message: "" });
    const pool: RileyClient[] = [];
    try {
      const base = rileyClient();
      const [list, blocked] = await Promise.all([base.teams(signal), base.blocked(signal)]);
      // a Rover under the key this account plays: a team row looks its measurement up by its own members' keys
      const todo = scanCandidates(list, acc, blocked, isFreeCharacter, (k) => accountKeyOf(k, characters.value)).filter((c) => {
        const key = keyOf(c.characterIds, acc);
        const kept = options.force ? null : disk.get(key);
        if (kept) measures[key] = kept.m;
        return !kept;
      });
      scan.total = todo.length;
      const width = Math.max(1, Math.min(3, Math.floor((globalThis.navigator?.hardwareConcurrency || 4) / 2), todo.length));
      for (let i = 0; i < width; i++) pool.push(createRileyClient({ memo: 0 }));
      let next = 0;
      let failed = 0;
      await Promise.all(
        pool.map(async (client) => {
          while (next < todo.length && !signal.aborted) {
            const c = todo[next++]!;
            const key = keyOf(c.characterIds, acc);
            try {
              const m = await measureKeys(engineOfClient(client, acc, signal), c.teamKeys);
              measures[key] = m;
              remember(key, m);
            } catch (error) {
              if (signal.aborted) break;
              failed += 1;
              measures[key] = { status: "error", message: error instanceof Error ? error.message : String(error) };
            }
            scan.done += 1;
          }
        }),
      );
      scan.status = signal.aborted ? "cancelled" : "done";
      if (failed && !signal.aborted) scan.message = `${failed} of ${todo.length} teams could not be checked. Run the check again to try them.`;
    } catch (error) {
      scan.status = signal.aborted ? "cancelled" : "error";
      if (!signal.aborted) scan.message = error instanceof Error ? error.message : String(error);
    } finally {
      for (const client of pool) client.dispose();
      if (scanAbort === abort) scanAbort = null;
      scheduleSave();
    }
  }
  function cancelScan(): void {
    scanAbort?.abort();
  }

  return {
    account,
    accountKey: accounts.key,
    commit,
    savedTeams,
    checkedTeams,
    playedTeams,
    isPlayed,
    isPlayedWhole,
    markPlayed,
    unmarkPlayed,
    floors,
    noNeed,
    summary,
    haves,
    havesReady,
    busy,
    scan,
    activate,
    release,
    measure,
    measureSaved,
    viewOf,
    floorFor: (characterId) => floorOfKit(floors.value, characterId),
    ready,
    recheck,
    scanAll,
    cancelScan,
    needsEpoch,
  };
}
