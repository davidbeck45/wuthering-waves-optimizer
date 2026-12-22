// Wuthering Tools+ — /today's state for the page and the /account card: the player's server clock (convene's `server`
// preference — one setting for both pages), a ticking clock, the stored Waveplate count / checklist ticks
// (state.ts), Kuro's news (news.ts, read once a day; the same menu read refreshes convene's banner cache when that is
// stale too) and everything derived from them. The feed and the stored state are module-level, so the card and the
// page share them; the clock runs while any user of it is mounted.
import { computed, effectScope, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from "vue";
import { loadBanners, wallClockMs, type BannerCache } from "../convene/banners";
import { guessServerRegion, type ServerRegionId } from "../convene/prefs";
import { useBannerFeed, useConvenePrefs, useLiveBanners } from "../convene/ui/useConvene";
import { checklistSummary, itemState, setCount, visibleItems, type ChecklistContext } from "./checklist";
import { bucketEvents, buildEventList, cyclesEndingSoon, compareVersions, doubleDropMath, doubleDropsAt, matrixOpensMs, matrixRuleFor, newestVersion, versionEndMs, type TimedEvent } from "./durations";
import { fmtClock24, fmtDate } from "./format";
import { buildIcs, type IcsEvent } from "./ics";
import { loadNews, shareMenuFetch, type NewsFeed } from "./news";
import { loadGameResource, readHeld, type GameResource } from "../gameData/cache";
import { MATRIX_PHASES, TOA_SEASONS, WASTES_SEASONS, type MatrixPhase, type SeasonWindow } from "../gameData/seasons";
import { matrixPhaseName, resolveCycle, type ResolvedCycle } from "./cycleFeed";
import { browserOffsetMinutes, DAY_MS, lastDailyReset, lastWeeklyReset, nextDailyReset, nextWeeklyReset, progressOf, utcLabel } from "./resets";
import { KURO_NOTICE_URL, RULES, doubleDropRuleFor, type ChecklistRule } from "./rules";
import { TODAY_STATE_KEY, readTodayState, writeTodayState, type TodayState } from "./state";
import { projectWaveplates, WAVEPLATES_TYPED_MAX, type WaveplateEntry } from "./waveplates";

// ── stored state (shared, synced across tabs) ───────────────────────────────────────────────────────────────────

const state = ref<TodayState>(readTodayState());
let stateWatching = false;
function startState(): void {
  if (stateWatching) return;
  stateWatching = true;
  effectScope(true).run(() => watch(state, (s) => void writeTodayState(s), { deep: true }));
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => {
      if (e.key === TODAY_STATE_KEY || e.key === null) state.value = readTodayState();
    });
  }
}

// ── the news feed (shared) ──────────────────────────────────────────────────────────────────────────────────────

const news = shallowRef<NewsFeed>(loadNews({ revalidate: false }).feed);
const newsLoading = ref(false);
let refreshing: Promise<void> | null = null;
let seedPromise: Promise<BannerCache> | null = null;
function bannerSeed(): Promise<BannerCache> {
  seedPromise ??= import("../convene/data/shippedBanners").then((m) => m.SHIPPED_BANNERS);
  return seedPromise;
}

// ── the endgame season lists from the game-data feed (shared; a refinement of the rules' anchors) ──────────────
// Read once a day through the shared cache (gameData/cache.ts): the page asks, the /account card reads what is held.
// Nothing on the page waits for them — the rows paint from the cache or the anchors, and the answer only refines them.

const SEASON_LISTS: Record<string, GameResource<SeasonWindow[]>> = { toa: TOA_SEASONS, ww: WASTES_SEASONS };
function heldLists(): Record<string, SeasonWindow[] | null> {
  return Object.fromEntries(Object.entries(SEASON_LISTS).map(([id, res]) => [id, readHeld(res).data]));
}
const seasonLists = shallowRef<Record<string, SeasonWindow[] | null>>(heldLists());
/** when each list was last asked for in this tab: a failed read is not asked again for 15 minutes (no retry loop) */
const seasonAskedAt: Record<string, number> = {};
const SEASON_RETRY_MS = 15 * 60_000;
/** the Matrix's phases (names only: the feed gives them no dates) */
const matrixPhases = shallowRef<MatrixPhase[] | null>(readHeld(MATRIX_PHASES).data);
function refreshSeasonLists(): void {
  const t = Date.now();
  if (t - (seasonAskedAt.matrix ?? -Infinity) >= SEASON_RETRY_MS) {
    const { held, refreshed } = loadGameResource(MATRIX_PHASES);
    if (held.data && !matrixPhases.value) matrixPhases.value = held.data;
    if (refreshed) {
      seasonAskedAt.matrix = t;
      void refreshed.then((h) => {
        if (h.data && JSON.stringify(h.data) !== JSON.stringify(matrixPhases.value)) matrixPhases.value = h.data;
      });
    }
  }
  for (const [id, res] of Object.entries(SEASON_LISTS)) {
    if (t - (seasonAskedAt[id] ?? -Infinity) < SEASON_RETRY_MS) continue;
    const { held, refreshed } = loadGameResource(res);
    if (held.data && !seasonLists.value[id]) seasonLists.value = { ...seasonLists.value, [id]: held.data };
    if (!refreshed) continue;
    seasonAskedAt[id] = t;
    void refreshed.then((h) => {
      // a failed read keeps what is held (h.data is the held copy then)
      if (h.data && JSON.stringify(h.data) !== JSON.stringify(seasonLists.value[id])) seasonLists.value = { ...seasonLists.value, [id]: h.data };
    });
  }
}

// ── a ticking clock (1 s while a user is mounted and the tab is visible) ──────────────────────────────────────

const clock = ref(Date.now());
let clockUsers = 0;
let clockTimer: ReturnType<typeof setInterval> | null = null;
function tick(): void {
  clock.value = Date.now();
}
function onVisibility(): void {
  if (typeof document !== "undefined" && document.visibilityState === "visible") tick();
}
function useClock(): Ref<number> {
  onMounted(() => {
    clockUsers += 1;
    tick();
    if (!clockTimer) {
      clockTimer = setInterval(() => {
        if (typeof document === "undefined" || document.visibilityState !== "hidden") tick();
      }, 1000);
      document.addEventListener("visibilitychange", onVisibility);
    }
  });
  onBeforeUnmount(() => {
    clockUsers -= 1;
    if (clockUsers <= 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
      document.removeEventListener("visibilitychange", onVisibility);
    }
  });
  return clock;
}

/** save a text file (the .ics) through a temporary link */
export function downloadText(filename: string, text: string, type = "text/calendar;charset=utf-8"): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface VersionPhase {
  startMs: number;
  endMs: number | null;
  approx: boolean;
  /** Kuro stated the end (rules.versionEnds), not the 40-day estimate */
  stated: boolean;
  /** the phase has not opened yet: `startMs` is still to come */
  opensLater: boolean;
}

/** "3.7" → 307, so phases count across "3.9" → "3.10" */
function versionIndex(v: string): number {
  const [a = 0, b = 0] = v.split(".").map(Number);
  return a * 100 + b;
}

export interface UseTodayOptions {
  /** read Kuro's feed when the cache is stale (the page); false: the cache only (the /account card) */
  network?: boolean;
}

export function useToday(opts: UseTodayOptions = {}) {
  startState();
  const nowSec = useClock();
  /** minute resolution for everything but the ticking clock face */
  const now = computed(() => Math.floor(nowSec.value / 60_000) * 60_000);

  // ── region ──
  const prefs = useConvenePrefs();
  const bannerFeed = useBannerFeed();
  const { serverId, offsetHours } = bannerFeed;
  const regionGuessed = computed(() => prefs.value.server == null);
  const guessedRegion = computed<ServerRegionId>(() => guessServerRegion(browserOffsetMinutes()));
  function setRegion(id: ServerRegionId): void {
    serverId.value = id;
  }

  // ── resets ──
  const resets = computed(() => {
    const o = offsetHours.value;
    const t = now.value;
    const dailyStart = lastDailyReset(t, o, RULES.resets.hour);
    const weeklyStart = lastWeeklyReset(t, o, RULES.resets.hour, RULES.resets.weekday);
    return {
      daily: { startMs: dailyStart, nextMs: nextDailyReset(t, o, RULES.resets.hour), progress: progressOf(dailyStart, dailyStart + DAY_MS, t) },
      weekly: { startMs: weeklyStart, nextMs: nextWeeklyReset(t, o, RULES.resets.hour, RULES.resets.weekday), progress: progressOf(weeklyStart, weeklyStart + 7 * DAY_MS, t) },
    };
  });

  // ── news, events ──
  const releases = computed(() => news.value.cache.releases);
  const newest = computed(() => newestVersion(releases.value));
  const events = computed<TimedEvent[]>(() =>
    buildEventList(Object.values(news.value.cache.articles), { offsetHours: offsetHours.value, releases: releases.value, now: now.value }),
  );
  const buckets = computed(() => bucketEvents(events.value, now.value));
  const liveDoubleDrops = computed(() => doubleDropsAt(events.value, now.value));
  const upcomingDoubleDrops = computed(() =>
    buckets.value.upcoming.filter((e) => e.kind === "double-drop").map((e) => ({ event: e, rule: doubleDropRuleFor(e.name) })).filter((x) => x.rule),
  );
  const fetchedAt = computed(() => (news.value.cache.fetchedAt > 0 ? news.value.cache.fetchedAt : null));
  const newsError = computed(() => news.value.error);
  const hasNews = computed(() => Object.keys(news.value.cache.articles).length > 0);

  /**
   * Read Kuro's feed when the /today cache is stale (or `force`), and bring convene's banner cache up to date when that
   * one is stale — one shared menu read for both; the shared banner list then rebuilds from the cache.
   */
  async function refresh(force = false): Promise<void> {
    if (refreshing) return refreshing;
    const fetchImpl = shareMenuFetch(globalThis.fetch.bind(globalThis));
    const n = loadNews({ fetchImpl, force });
    news.value = { ...n.feed, error: news.value.error };
    newsLoading.value = !!n.refreshed;
    refreshing = (async () => {
      // without the shipped seed a banner refresh would fetch every Convene notice ever posted: skip it then
      const seed = await bannerSeed().catch(() => null);
      const b = seed ? loadBanners({ seed, fetchImpl, serverOffsetHours: offsetHours.value, listAll: true }) : { refreshed: null };
      if (!n.refreshed && !b.refreshed) return;
      try {
        const [fresh] = await Promise.all([n.refreshed ?? Promise.resolve(null), b.refreshed ?? Promise.resolve(null)]);
        if (fresh) news.value = fresh;
        if (b.refreshed) await bannerFeed.load();
      } finally {
        newsLoading.value = false;
      }
    })().finally(() => {
      newsLoading.value = false;
      refreshing = null;
    });
    return refreshing;
  }

  // ── endgame ──
  /** ONE list of windows for the whole page (the card, Ending soon, the timeline, the checklist, the Tower line):
   *  each row's from the game's season list when it holds a running season, else from the anchor (cycleFeed.ts) */
  const cycles = computed(() =>
    RULES.cycles.map((rule) => {
      const w: ResolvedCycle | null = resolveCycle(rule, seasonLists.value[rule.id] ?? null, now.value, offsetHours.value);
      return { rule, window: w, progress: w ? progressOf(w.startMs, w.nextMs, now.value) : 0 };
    }),
  );
  /** the cycles whose rewards reset within 3 days: "Ending soon" lists them under the events */
  const endingCycles = computed(() => cyclesEndingSoon(cycles.value, now.value));
  /** the Endstate Matrix phase: from the live version's update (or the later opening Kuro dated) to its (estimated) end */
  const phase = computed<VersionPhase | null>(() => {
    const v = newest.value;
    const at = v ? releases.value[v] : undefined;
    if (!v || !at) return null;
    const opens = matrixOpensMs(v, offsetHours.value);
    return { startMs: opens ?? wallClockMs(at, 8), endMs: versionEndMs(v, releases.value), approx: true, stated: !!RULES.versionEnds[v], opensLater: opens != null && now.value < opens };
  });
  const matrix = computed(() => {
    const v = newest.value;
    const m = matrixRuleFor(v);
    const inCycle = !!v && compareVersions(v, m.fromVersion) >= 0 && compareVersions(v, m.toVersion) <= 0;
    const p = phase.value;
    const phaseNumber = inCycle ? versionIndex(v!) - versionIndex(m.fromVersion) + 1 : null;
    const phases = versionIndex(m.toVersion) - versionIndex(m.fromVersion) + 1;
    return {
      rule: m,
      version: v,
      inCycle,
      phaseNumber,
      phases,
      /** the game data's name for this phase ("S2 Phase 4"), when its list holds the rules' cycle */
      phaseName: matrixPhaseName(matrixPhases.value, m, phaseNumber, phases),
      lastPhase: inCycle && v === m.toVersion,
      startMs: p?.startMs ?? null,
      /** Kuro dated this phase's opening after the version's update, and it has not come yet */
      opensLater: inCycle && !!p?.opensLater,
      /** only a stated version end is shown as a date */
      endMs: p?.stated ? p.endMs : null,
      progress: p?.stated && p.endMs && !p.opensLater ? progressOf(p.startMs, p.endMs, now.value) : null,
      /** the stated version end has passed but no newer version is known yet (rules.json not refreshed): the phase has
       *  most likely rolled over in game */
      overdue: !!(p?.stated && p.endMs && now.value >= p.endMs),
    };
  });

  // ── banners (convene's feed, the player's clock) ──
  const liveBanners = useLiveBanners(now);

  // ── Waveplates ──
  const waveplates = computed(() => (state.value.waveplates ? projectWaveplates(state.value.waveplates, nowSec.value) : null));
  function setWaveplates(value: number, crystals?: number): void {
    const prev = state.value.waveplates;
    const projected = waveplates.value;
    const entry: WaveplateEntry = { value: Math.min(WAVEPLATES_TYPED_MAX, value), crystals: crystals ?? projected?.crystals ?? prev?.crystals ?? 0, atMs: Date.now() };
    state.value = { ...state.value, waveplates: entry };
  }
  function spendWaveplates(n: number): void {
    const p = waveplates.value;
    if (!p) return;
    setWaveplates(Math.max(0, p.waveplates - n), p.crystals);
  }
  function clearWaveplates(): void {
    state.value = { ...state.value, waveplates: null };
  }

  // ── checklist ──
  const checklistCtx = computed<ChecklistContext>(() => ({
    now: now.value,
    offsetHours: offsetHours.value,
    phase: phase.value,
    cycles: Object.fromEntries(cycles.value.map((c) => [c.rule.id, c.window])),
  }));
  const checklist = computed(() =>
    visibleItems(RULES.checklist, { hidden: state.value.hidden, doubleDropLive: liveDoubleDrops.value.length > 0, matrixClosed: !!phase.value?.opensLater }).map((r) =>
      itemState(r, state.value.ticks[r.id], checklistCtx.value),
    ),
  );
  const hiddenItems = computed(() => RULES.checklist.filter((r) => state.value.hidden.includes(r.id)));
  const checklistDone = computed(() => checklistSummary(checklist.value));
  function setTick(rule: ChecklistRule, n: number): void {
    state.value = { ...state.value, ticks: setCount(state.value.ticks, rule, n, Date.now()) };
  }
  function hideItem(id: string, hidden = true): void {
    const set = new Set(state.value.hidden);
    if (hidden) set.add(id);
    else set.delete(id);
    state.value = { ...state.value, hidden: [...set] };
  }

  // ── display ──
  const timeMode = computed({
    get: () => state.value.timeMode,
    set: (m) => (state.value = { ...state.value, timeMode: m }),
  });
  const showLive = computed({
    get: () => state.value.showLive,
    set: (v) => (state.value = { ...state.value, showLive: v }),
  });

  // ── calendar files ──
  function waveplateIcsEvents(): IcsEvent[] {
    const p = waveplates.value;
    if (!p) return [];
    const out: IcsEvent[] = [];
    if (p.fullAt && p.fullAt > Date.now())
      out.push({
        uid: "waveplates-full",
        start: p.fullAt,
        title: `Waveplates full (${RULES.waveplates.max})`,
        description: `Wuthering Waves: your Waveplates reach ${RULES.waveplates.max}. After that they turn into Waveplate Crystals at half speed.`,
        alarmMinutes: 0,
      });
    if (p.crystalsFullAt && p.crystalsFullAt > Date.now())
      out.push({
        uid: "waveplate-crystals-full",
        start: p.crystalsFullAt,
        title: `Waveplate Crystals full (${RULES.waveplates.crystalMax})`,
        description: "Wuthering Waves: Waveplates and crystals are both full: regeneration is wasted from here.",
        alarmMinutes: 0,
      });
    return out;
  }
  function eventIcs(e: TimedEvent): IcsEvent {
    const url = KURO_NOTICE_URL(e.articleId);
    const started = e.startMs <= Date.now();
    // an absolute date on the clock Kuro states it in ("tomorrow" would be wrong by the time the calendar shows it)
    const off = e.tz === "utc+8" ? 8 : offsetHours.value;
    const endText = `${fmtDate(e.endMs, "server", off)}, ${fmtClock24(e.endMs, "server", off)} (${e.tz === "utc+8" ? "UTC+8" : `server time, ${utcLabel(off)}`})`;
    return {
      uid: `event-${e.articleId}-${e.name}`,
      start: e.endMs - 2 * 3_600_000,
      end: e.endMs,
      title: `${e.name} ends`,
      description: `Wuthering Waves: ${e.name}${e.type ? ` (${e.type})` : ""} ${started ? "ends" : "runs until"} ${endText}. Kuro's notice: ${url}`,
      url,
      alarmMinutes: 12 * 60,
    };
  }
  function downloadWaveplatesIcs(): void {
    const evs = waveplateIcsEvents();
    if (evs.length) downloadText("waveplates.ics", buildIcs(evs));
  }
  function downloadEventIcs(e: TimedEvent): void {
    downloadText(`${e.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "event"}-ends.ics`, buildIcs([eventIcs(e)]));
  }
  function downloadAllIcs(): void {
    const evs = [...waveplateIcsEvents(), ...[...buckets.value.endingSoon, ...buckets.value.live].map(eventIcs)];
    if (evs.length) downloadText("wuthering-waves-deadlines.ics", buildIcs(evs));
  }

  // ── reminders (Notification API, opt-in, only while a tab is open) ──
  // phones only notify through a service worker (Android Chrome's `new Notification()` throws; iOS needs an installed
  // web app), which this site doesn't have — the calendar file is the phone's reminder, so the button is desktop-only
  const notifySupported =
    typeof window !== "undefined" && "Notification" in window && !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent ?? "");
  const notifyDenied = ref(notifySupported && Notification.permission === "denied");
  async function toggleNotify(): Promise<void> {
    if (state.value.notify) {
      state.value = { ...state.value, notify: false };
      return;
    }
    if (!notifySupported) return;
    const p = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    notifyDenied.value = p === "denied";
    state.value = { ...state.value, notify: p === "granted" };
  }

  if (opts.network) {
    // phones restore a tab without reloading it: coming back to it re-checks the feed (a no-op while the caches are fresh)
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refresh();
        refreshSeasonLists();
      }
    };
    onMounted(() => {
      void refresh();
      refreshSeasonLists();
      document.addEventListener("visibilitychange", onVisible);
    });
    onBeforeUnmount(() => document.removeEventListener("visibilitychange", onVisible));
  }

  return {
    state,
    nowSec,
    now,
    serverId,
    offsetHours,
    regionGuessed,
    guessedRegion,
    setRegion,
    resets,
    news,
    newsLoading,
    newsError,
    fetchedAt,
    hasNews,
    refresh,
    events,
    buckets,
    liveDoubleDrops,
    upcomingDoubleDrops,
    doubleDropMath,
    cycles,
    endingCycles,
    matrix,
    liveBanners,
    bannerFeed,
    waveplates,
    setWaveplates,
    spendWaveplates,
    clearWaveplates,
    checklist,
    hiddenItems,
    checklistDone,
    setTick,
    hideItem,
    timeMode,
    showLive,
    downloadWaveplatesIcs,
    downloadEventIcs,
    downloadAllIcs,
    notifySupported,
    notifyDenied,
    toggleNotify,
  };
}

export type TodayModel = ReturnType<typeof useToday>;
export const TODAY_KEY = Symbol("wtplus-today");

/** fire a browser notification when Waveplates fill, while this page is open and the player opted in */
export function useWaveplateReminder(model: TodayModel): void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  watch(
    () => [model.state.value.notify, model.waveplates.value?.fullAt ?? null] as const,
    ([on, fullAt]) => {
      clear();
      if (!on || !fullAt || !model.notifySupported || Notification.permission !== "granted") return;
      const wait = fullAt - Date.now();
      if (wait <= 0 || wait > 2 ** 31 - 1) return;
      timer = setTimeout(() => {
        try {
          new Notification("Waveplates full", { body: `${RULES.waveplates.max} Waveplates: time to spend them.`, tag: "wtplus-waveplates" });
        } catch {
          /* some mobile browsers only notify from a service worker */
        }
      }, wait);
    },
    { immediate: true },
  );
  onBeforeUnmount(clear);
}
