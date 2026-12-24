// Wuthering Tools+ — the pull plan's inputs and its dates (batch 36, P1): what the player has, until when they save, and
// what they want in which order. Kept inside Convene's preferences (prefs.ts, `plan`), so it has no storage name of its
// own. A player who typed nothing has no plan; the figures then stand on the defaults here. Pure.
import { wallClockMs } from "./banners";
import type { AdviceTarget } from "./advisor";
import { poolOf } from "./pools";
import { RULES, type TodayRules } from "../today/rules";
import { DAY_MS, serverDate } from "../today/resets";

export interface PullPlan {
  /** null = the first banner to end; "version"; a banner's last day "2027-01-14"; the player's own day "own:2027-01-20" */
  by: string | null;
  subscription: boolean;
  /** income lines taken out (income.ts ids) */
  off: string[];
  /** events, codes and the rest, typed by the player */
  extra: number;
  radiant: number;
  forging: number;
  /** AdviceTarget ids in order; the same one twice is two copies */
  targets: string[];
}

export const PLAN_LIMITS = { astrite: 999_999, tides: 9_999, targets: 8 } as const;

export const emptyPullPlan = (): PullPlan => ({ by: null, subscription: false, off: [], extra: 0, radiant: 0, forging: 0, targets: [] });

/** a whole number from 0 to `max`; anything else is 0 */
export function wholeAmount(value: unknown, max: number): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const texts = (value: unknown, max: number): string[] => (Array.isArray(value) ? value.filter((x): x is string => typeof x === "string").slice(0, max) : []);

export function decodePullPlan(o: Record<string, unknown>): PullPlan {
  const by = typeof o.by === "string" ? o.by : "";
  return {
    by: by === "version" || DAY.test(by.replace(/^own:/, "")) ? by : null,
    subscription: o.subscription === true,
    off: texts(o.off, 20),
    extra: wholeAmount(o.extra, PLAN_LIMITS.astrite),
    radiant: wholeAmount(o.radiant, PLAN_LIMITS.tides),
    forging: wholeAmount(o.forging, PLAN_LIMITS.tides),
    targets: texts(o.targets, PLAN_LIMITS.targets),
  };
}

/** the day of a moment on the server's clock, "2027-01-14" */
export const serverDay = (ms: number, offsetHours: number): string => serverDate(ms, offsetHours).toISOString().slice(0, 10);

export interface PlanEnd {
  /** what `PullPlan.by` holds for it */
  value: string;
  endMs: number;
  /** what ends then: "4.0 Phase I", "Version 4.0" */
  what: string;
}

/** the days a player saves for: each running banner's end once, then the version's (the day Kuro gave for the update) */
export function planEnds(targets: readonly AdviceTarget[], now: number, offsetHours: number, rules: TodayRules = RULES): PlanEnd[] {
  // one choice per day: of two banners that end on the same day the later one is kept (each wish still counts to its own)
  const byDay = new Map<string, PlanEnd>();
  for (const t of targets) {
    const value = serverDay(t.endMs, offsetHours);
    if ((byDay.get(value)?.endMs ?? 0) >= t.endMs) continue;
    const collab = poolOf(t.poolType)?.family === "collab";
    byDay.set(value, { value, endMs: t.endMs, what: collab ? "the collab banners" : (t.bannerLabel ?? "the banner") });
  }
  const ends = [...byDay.values()].sort((a, b) => a.endMs - b.endMs);
  const version = Object.entries(rules.versionEnds)
    .map(([v, r]) => ({ value: "version", endMs: wallClockMs(`${r.date} 04:00`, 8), what: `version ${v}` }))
    .filter((e) => e.endMs > now)
    .sort((a, b) => a.endMs - b.endMs)[0];
  return version ? [...ends, version] : ends;
}

/** the end the plan counts to: the one chosen, else the first; four weeks when nothing has a date */
export function chosenEnd(by: string | null, ends: readonly PlanEnd[], now: number, offsetHours: number): PlanEnd {
  const own = by?.startsWith("own:") ? by.slice(4) : null;
  const ownMs = own ? wallClockMs(`${own} 23:59`, offsetHours) : 0;
  // a day that has passed is no plan any more: back to the first end
  if (ownMs > now) return { value: by!, endMs: ownMs, what: "" };
  const fallback = (): PlanEnd => {
    const day = serverDay(now + 28 * DAY_MS, offsetHours);
    return { value: `own:${day}`, endMs: wallClockMs(`${day} 23:59`, offsetHours), what: "" };
  };
  return ends.find((e) => e.value === by) ?? ends[0] ?? fallback();
}

/** what can be wanted while no banner runs: nobody is named before their banner is out */
export function unnamedTargets(endMs: number): AdviceTarget[] {
  const of = (kind: AdviceTarget["kind"], poolType: number, name: string): AdviceTarget => ({
    id: kind,
    bannerId: "",
    bannerLabel: null,
    bannerTitle: null,
    endMs,
    poolType,
    kind,
    alwaysFeatured: kind === "weapon",
    item: { name, key: null },
  });
  return [of("resonator", 1, "A resonator"), of("weapon", 2, "A weapon")];
}
