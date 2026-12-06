// Wuthering Tools+ — "is this weapon / resonator on a banner running now?" for the pages that point at the Pull advisor
// (/weapons' banner chip, a resonator's brief). Kuro's own banner feed is the only source (banners.ts); a banner that has
// ended, or not started, is not running (`advisorTargets` reads `isLive` on the clock it is given).
import { advisorTargets, type AdviceTarget } from "./advisor";
import type { ConveneBanner } from "./banners";

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** the running banner target that features this item (a weapon by its app key, a resonator by its app key), or null */
export function runningTargetOf(banners: readonly ConveneBanner[], now: number, kind: AdviceTarget["kind"], key: string | null | undefined): AdviceTarget | null {
  if (!key) return null;
  const hits = advisorTargets(banners, now).filter((t) => t.kind === kind && t.item.key === key);
  hits.sort((a, b) => b.endMs - a.endMs); // the one that runs longest
  return hits[0] ?? null;
}

/** "15 d left", "7 h left", "ends within the hour" */
export function timeLeftText(endMs: number, now: number): string {
  const left = endMs - now;
  if (left >= DAY) return `${Math.floor(left / DAY)} d left`;
  if (left >= HOUR) return `${Math.floor(left / HOUR)} h left`;
  return "ends within the hour";
}

/** the Pull advisor, scrolled to this item's row */
export function advisorLinkOf(target: Pick<AdviceTarget, "id">): { path: string; query: Record<string, string> } {
  return { path: "/convene", query: { tab: "advisor", focus: target.id } };
}
