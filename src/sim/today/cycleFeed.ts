// Wuthering Tools+ — which window an endgame row shows (the Tower of Adversity, the Whimpering Wastes): the game's own
// season list (the game-data feed, src/sim/gameData/seasons.ts) when it holds a season running now on the player's
// server clock, else the rules' anchor (`cycleWindow`, every 28 days from a typed date) as before. Never a mix of the
// two for one row: the start, the end and the number all come from one source, and the result says which.
//
// When both exist and their next resets differ by more than an hour, the feed's dates win and the result carries the
// anchor's date, so the card can say the usual 28-day rhythm would have said another day (the case it must not hide).
//
// Pure: no Vue, no storage, no network.
import { currentWindow, nextWindow, windowEndMs, windowStartMs, type MatrixPhase, type SeasonWindow } from "../gameData/seasons";
import { plainText } from "../gameData/text";
import { cycleWindow, DAY_MS, HOUR_MS, type CycleWindow } from "./resets";
import type { CycleRule } from "./rules";

export type CycleSource = "feed" | "anchor";

export interface ResolvedCycle extends CycleWindow {
  source: CycleSource;
  /** feed only: the anchor's next reset when it differs from the feed's by more than an hour */
  anchorNextMs: number | null;
  /** feed only: the season after this one, when the list has it starting the moment this one ends */
  nextSeason: number | null;
}

/** a season shorter or longer than this is not believed (the cycles run 28 days) */
export const MIN_SEASON_DAYS = 7;
export const MAX_SEASON_DAYS = 60;
/** two sources agree when their next resets are within this */
export const DISAGREE_MS = HOUR_MS;

function believable(w: SeasonWindow, offsetHours: number): boolean {
  const days = (windowEndMs(w, offsetHours) - windowStartMs(w, offsetHours)) / DAY_MS;
  return days >= MIN_SEASON_DAYS && days <= MAX_SEASON_DAYS;
}

/** another season in the list shares time with this one: the list contradicts itself, and neither is believed */
function overlapsAnother(w: SeasonWindow, list: readonly SeasonWindow[], offsetHours: number): boolean {
  const start = windowStartMs(w, offsetHours);
  const end = windowEndMs(w, offsetHours);
  return list.some((o) => o !== w && o.id !== w.id && windowStartMs(o, offsetHours) < end && windowEndMs(o, offsetHours) > start);
}

/** the anchor's window, marked as such */
function fromAnchor(rule: Pick<CycleRule, "anchor" | "periodDays" | "anchorSeason">, now: number, offsetHours: number): ResolvedCycle | null {
  const w = cycleWindow(rule, now, offsetHours);
  return w ? { ...w, source: "anchor", anchorNextMs: null, nextSeason: null } : null;
}

/**
 * The window a cycle row shows at `now`: the feed's running season, or — without a list, with no season running now
 * (past the list's end, between two), or with a running season that is not believable or shares time with another
 * season in the list — the anchor's.
 */
export function resolveCycle(
  rule: Pick<CycleRule, "anchor" | "periodDays" | "anchorSeason">,
  list: readonly SeasonWindow[] | null | undefined,
  now: number,
  offsetHours: number,
): ResolvedCycle | null {
  const running = list?.length ? currentWindow(list, now, offsetHours) : null;
  if (!running || !believable(running, offsetHours) || overlapsAnother(running, list!, offsetHours)) return fromAnchor(rule, now, offsetHours);
  const startMs = windowStartMs(running, offsetHours);
  const nextMs = windowEndMs(running, offsetHours);
  const anchor = cycleWindow(rule, now, offsetHours);
  const after = nextWindow(list!, now, offsetHours);
  return {
    startMs,
    nextMs,
    // cycles since the feed's own first season in the list is meaningless to a reader; the index stays the anchor's
    // count only as a number nothing on the page shows (CycleWindow's shape), 0 without an anchor
    index: anchor?.index ?? 0,
    season: running.id,
    source: "feed",
    anchorNextMs: anchor && Math.abs(anchor.nextMs - nextMs) > DISAGREE_MS ? anchor.nextMs : null,
    nextSeason: after && windowStartMs(after, offsetHours) === nextMs && believable(after, offsetHours) ? after.id : null,
  };
}

/**
 * The game data's name for the Matrix phase the row already counts ("S2 Phase 4"): the `phaseNumber`-th phase, by
 * the list's order, of the cycle the rules name — matched by the cycle's name and number both. null when the list has
 * no such cycle, fewer phases than the number, or more phases than the rules give the cycle (then the count and the
 * list disagree, and the row shows its own count only). The feed gives the Matrix no dates: this is a name, nothing
 * else on the row changes.
 */
export function matrixPhaseName(
  phases: readonly MatrixPhase[] | null | undefined,
  rule: { cycle: string; cycleNumber: number },
  phaseNumber: number | null,
  phasesInCycle: number,
): string | null {
  if (!phases?.length || phaseNumber == null || !(phaseNumber >= 1)) return null;
  const mine = phases.filter((p) => p.cycle === rule.cycle && p.cycleId === rule.cycleNumber).sort((a, b) => a.id - b.id);
  if (mine.length > phasesInCycle) return null;
  const name = plainText(mine[phaseNumber - 1]?.name ?? "").trim();
  return name ? name : null;
}
