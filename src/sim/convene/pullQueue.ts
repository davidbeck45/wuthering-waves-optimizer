// Wuthering Tools+ — targets one after another out of the same pulls (batch 36, P1): the chance to have the first, then
// the first and the second, and so on. The odds are advisor.ts's (Ryan's 5★ curve, walked exactly).
//
// - The first target of a pool starts from the player's pity and guarantee; a later one in the same pool from 0 and a
//   new 50/50; another pool from its own pity.
// - Astrite buys either kind of pull. A Radiant Tide pulls resonators only and a Forging Tide weapons only, so each kind
//   uses up its own tides first and Astrite pays the rest.
// - Banners end on different days: each target has the Astrite of its own end. A target that is not reached by then
//   ends the line, so a later chance is never above an earlier one. Pure.
import { featuredCost, type PoolPityInput } from "./advisor";

export interface QueueTarget {
  kind: "resonator" | "weapon";
  poolType: number;
  alwaysFeatured: boolean;
  /** pulls the player's Astrite buys until this target's banner ends */
  astritePulls: number;
}

export interface QueueOptions {
  pity: Record<number, PoolPityInput | undefined>;
  /** Radiant Tides in hand: resonators only */
  radiant?: number;
  /** Forging Tides in hand: weapons only */
  forging?: number;
}

/** P(this target and every one before it), in the order given */
export function queueChances(targets: readonly QueueTarget[], opts: QueueOptions): number[] {
  const radiant = opts.radiant ?? 0;
  const forging = opts.forging ?? 0;
  const seen = new Set<number>();
  // grid[r][w]: P(every target so far reached with r resonator pulls and w weapon pulls)
  let grid: number[][] = [[1]];
  return targets.map((t) => {
    const state = seen.has(t.poolType) ? undefined : opts.pity[t.poolType];
    seen.add(t.poolType);
    const { pmf } = featuredCost({ alwaysFeatured: t.alwaysFeatured, pity: state?.pity ?? 0, guaranteed: state?.guaranteed ?? false, copies: 1 });
    const affordable = (r: number, w: number): boolean => Math.max(0, r - radiant) + Math.max(0, w - forging) <= t.astritePulls;
    const next: number[][] = [];
    let reached = 0;
    grid.forEach((row, r) =>
      row.forEach((p, w) => {
        if (!p) return;
        for (let n = 1; n < pmf.length; n++) {
          let r2 = t.kind === "resonator" ? r + n : r;
          let w2 = t.kind === "weapon" ? w + n : w;
          if (!affordable(r2, w2)) break;
          // with both kinds of tide used up only the sum counts: kept as one row, or eight wishes hold a phone for a second
          if (r2 >= radiant && w2 > forging) [r2, w2] = [r2 + w2 - forging, forging];
          const q = p * pmf[n]!;
          const into = (next[r2] ??= []);
          into[w2] = (into[w2] ?? 0) + q;
          reached += q;
        }
      }),
    );
    grid = next;
    return Math.min(1, reached);
  });
}
