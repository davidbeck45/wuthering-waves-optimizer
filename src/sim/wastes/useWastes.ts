// Wuthering Tools+ — the Whimpering Wastes page's state (src/sim/README.md, "Whimpering Wastes"): the season list and
// the running season's detail out of the game-data feed, on the player's server clock.
//
// The server region is Convene's preference, the one /today reads (useConvenePrefs: `server`, or the browser's guess
// while it is unset) — no second region setting. Changing it here changes it there.
//
// The release guard: the detail is asked for only for the window `currentWindow` gives on that clock, never for the
// feed's own `current` flag and never for the next season. The next season's START DATE feeds a countdown, nothing
// more. With no list held (first visit, feed down) the reset comes from /today's own anchor for the mode
// (today/data/rules.json, "ww") through `cycleWindow`, and no detail is asked for at all.
import { computed, onBeforeUnmount, onMounted, shallowRef } from "vue";
import { useConvenePrefs } from "../convene/ui/useConvene";
import { guessServerRegion, serverOffsetHours, type ServerRegionId } from "../convene/prefs";
import { currentWindow, nextWindow, WASTES_SEASONS, windowEndMs, windowStartMs, type SeasonWindow } from "../gameData/seasons";
import { useGameResource, type UseGameResourceOptions } from "../gameData/useGameResource";
import type { GameResource } from "../gameData/cache";
import { cycleWindow } from "../today/resets";
import rules from "../today/data/rules.json";
import { wastesSeasonResource, type WastesSeason } from "./wastesData";

const WASTES_RULE = (rules as { cycles: Array<{ id: string; anchor: string; periodDays: number }> }).cycles.find((c) => c.id === "ww") ?? null;

function browserOffsetMinutes(): number {
  try {
    return -new Date().getTimezoneOffset();
  } catch {
    return 480;
  }
}

export interface WastesClock {
  /** the season running now, from the list; null when the list is not held or no season runs */
  current: SeasonWindow | null;
  /** when the running season ends (or, without a list, /today's anchor says the mode resets), epoch ms */
  endsAt: number | null;
  startsAt: number | null;
  /** the first season that has not begun: its number and start, for a countdown only */
  next: SeasonWindow | null;
  nextAt: number | null;
  /** the reset came from /today's anchor, not from the game's list */
  fromAnchor: boolean;
}

export function useWastes(opts: UseGameResourceOptions & { tickMs?: number } = {}) {
  const prefs = useConvenePrefs();
  const serverId = computed<ServerRegionId>({
    get: () => prefs.value.server ?? guessServerRegion(browserOffsetMinutes()),
    set: (id) => (prefs.value = { ...prefs.value, server: id }),
  });
  const offsetHours = computed(() => serverOffsetHours(serverId.value));

  // minute resolution: the countdown and the season change at the reset
  const now = shallowRef(Date.now());
  let timer: ReturnType<typeof setInterval> | null = null;
  onMounted(() => {
    timer = setInterval(() => (now.value = Date.now()), opts.tickMs ?? 30_000);
  });
  onBeforeUnmount(() => {
    if (timer) clearInterval(timer);
  });

  const list = useGameResource(WASTES_SEASONS, opts);

  const clock = computed<WastesClock>(() => {
    const t = now.value;
    const o = offsetHours.value;
    const seasons = list.data.value;
    if (seasons) {
      const current = currentWindow(seasons, t, o);
      const next = nextWindow(seasons, t, o);
      return {
        current,
        startsAt: current ? windowStartMs(current, o) : null,
        endsAt: current ? windowEndMs(current, o) : null,
        next,
        nextAt: next ? windowStartMs(next, o) : null,
        fromAnchor: false,
      };
    }
    const w = WASTES_RULE ? cycleWindow(WASTES_RULE, t, o) : null;
    return { current: null, startsAt: w?.startMs ?? null, endsAt: w?.nextMs ?? null, next: null, nextAt: null, fromAnchor: !!w };
  });

  // one resource object per season, so a tick of the clock asks for nothing new
  let lastResource: GameResource<WastesSeason> | null = null;
  const seasonResource = computed<GameResource<WastesSeason> | null>(() => {
    const id = clock.value.current?.id ?? null;
    if (id === null) return (lastResource = null);
    if (lastResource?.name !== `wastes:${id}`) lastResource = wastesSeasonResource(id);
    return lastResource;
  });
  const detail = useGameResource(seasonResource, opts);

  /** the running season's content, only when it is that season's */
  const season = computed<WastesSeason | null>(() => {
    const d = detail.data.value;
    const id = clock.value.current?.id;
    return d && id === d.season ? d : null;
  });

  const loading = computed(() => list.loading.value || detail.loading.value);
  /** nothing to show yet and no failure either: the first read has not answered (or not started: before the mount) */
  const listPending = computed(() => !list.data.value && !list.held.value.error);
  const seasonPending = computed(() => !!clock.value.current && !season.value && !detail.held.value.error);
  /** the sentence for a failed read, list first */
  const error = computed(() => (!list.data.value ? list.held.value.error : null) ?? (clock.value.current ? detail.held.value.error : null));

  /** Retry: the list when it is missing, else the season */
  async function retry(): Promise<void> {
    if (!list.data.value) await list.refresh(true);
    else await detail.refresh(true);
  }

  return { serverId, offsetHours, now, list, detail, clock, season, loading, listPending, seasonPending, error, retry };
}
