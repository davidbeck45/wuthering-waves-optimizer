// Wuthering Tools+ — says it when no loadout beats the echoes you wear (batch 31, audit ryan-05).
//
// The optimizer's results always crown a "Best overall" and offer "Equip loadout", also when every row is red against
// the equipped echoes. The usual reason is a minimum the player set: a run leaves out every loadout under it, so the
// equipped echoes were never in the running. One line above the rows says both. It reads Ryan's own comparison (the
// tone of row 1's percentage, the best of the list), so it can never disagree with the rows under it.
import { fmtInt } from "../display/format";
import { appliedStatFloors } from "../optimizer/statFloors";
import { meetsMinStatThreshold } from "../../calculator/meetsMinStatThreshold";

export const RESULTS = "[data-test-optimizer-workspace-results]";
const ROW = "[data-test-optimizer-workspace-leaderboard-row]";
export const VERDICT = "plus-opt-verdict";

/** The minimums the page knows the build's own figure for, with their names. The figures are the command bar's. */
const KNOWN: Record<string, { name: string; percent: boolean }> = {
  totalAtk: { name: "ATK", percent: false },
  totalHp: { name: "HP", percent: false },
  totalDef: { name: "DEF", percent: false },
  totalCritRate: { name: "Crit Rate", percent: true },
  totalCritDMG: { name: "Crit DMG", percent: true },
  energyRegen: { name: "Energy Regen", percent: true },
};

export interface BuildNow {
  minStats: unknown;
  stats: Record<string, number>;
}

/** "Energy Regen 110.0% of 111%" for each minimum the equipped build misses. */
export function missedMinimums({ minStats, stats }: BuildNow): string[] {
  const rows = appliedStatFloors(minStats as Array<{ stat: string; minValue: number | string }>);
  return rows.flatMap((row) => {
    const known = KNOWN[row.stat];
    const have = stats[row.stat];
    if (!known || !Number.isFinite(have) || meetsMinStatThreshold(have, row.minValue, row.stat)) return [];
    // rounded down, so 110.96% is never shown as 111.0% beside a minimum of 111%
    const shown = known.percent ? `${(Math.floor(have! * 1000 + 1e-6) / 10).toFixed(1)}%` : fmtInt(Math.floor(have!));
    return [`${known.name} ${shown} of ${known.percent ? `${Number(row.minValue)}%` : fmtInt(Number(row.minValue))}`];
  });
}

/** The line for a results view, or null when a loadout beats (or equals) what is equipped, or nothing compares. */
export function verdictText(results: Element, build: () => BuildNow): string | null {
  if (results.querySelector(`${ROW} [data-delta-tone]`)?.getAttribute("data-delta-tone") !== "negative") return null;
  const missed = missedMinimums(build());
  if (!missed.length) return "Your equipped echoes deal more than any of these.";
  return `Your equipped echoes deal more. This run left them out: they miss your ${missed.length > 1 ? "minimums" : "minimum"}, ${missed.join(" and ")}.`;
}

/** Writes, rewrites or removes the line above the rows. */
export function showVerdict(root: ParentNode, build: () => BuildNow): void {
  const results = root.querySelector(RESULTS);
  const rows = results?.querySelector(ROW)?.parentElement;
  if (!results || !rows) return;
  const text = verdictText(results, build);
  const old = results.querySelector(`.${VERDICT}`);
  if (!text) return old?.remove();
  if (old?.textContent === text) return;
  const line = old ?? results.ownerDocument.createElement("p");
  line.className = VERDICT;
  line.textContent = text;
  if (!old) rows.before(line);
}
