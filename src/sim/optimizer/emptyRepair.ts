// Wuthering Tools+: an optimizer run that every loadout failed says "your filtering" and names nothing. This finds the
// minimum that cannot be reached, how far the same echoes do get, and what to change so that the next run has rows
// (EmptyRepair.vue shows it). It asks the optimizer itself: the same pool, main echoes and layout, with the minimum's
// own stat as the target. Every offer it returns was searched, or follows from two searches, so it never leads to a
// second empty result.
import { runOptimizerWorkers, type OptimizerRunInput } from "../../workers/optimizerRun";
import { meetsMinStatThreshold } from "../../calculator/meetsMinStatThreshold";
import { fmtInt } from "../display/format";
import { appliedStatFloors } from "./statFloors";

/** The minimums that are also a target the optimizer offers (CalculatorOptimizerTarget.vue). Another one is not named. */
export const FLOOR_STATS: Record<string, { name: string; percent: boolean }> = {
  totalAtk: { name: "ATK", percent: false },
  totalHp: { name: "HP", percent: false },
  totalDef: { name: "DEF", percent: false },
  totalCritRate: { name: "Crit Rate", percent: true },
  totalCritDMG: { name: "Crit DMG", percent: true },
  energyRegen: { name: "Energy Regen", percent: true },
};

export interface StatRow {
  id?: string;
  stat: string | null;
  minValue: number | string | null;
}
/** a minimum in the figures the player types: 131.2 for 131.2% */
export interface Floor {
  stat: string;
  value: number;
}
export type Offer = { kind: "set"; floor: Floor } | { kind: "drop"; stats: string[] };
export interface EmptyFinding {
  /** what was asked for, one entry per stat */
  asked: Floor[];
  /** the minimums no loadout reaches even without the others, and what the echoes do reach */
  short: Array<Floor & { reach: number }>;
  offers: Offer[];
}

/** The most of a target any loadout has that meets `rows`, as the optimizer counts it; null when no loadout does. */
// eslint-disable-next-line no-unused-vars -- the parameters of a function type
export type SearchMost = (stat: string, rows: Floor[]) => Promise<number | null>;

/** One minimum per stat: two rows of one stat ask for the higher. */
export function floorsOf(rows: readonly StatRow[] | null | undefined): Floor[] {
  const out = new Map<string, number>();
  for (const row of appliedStatFloors(rows)) out.set(row.stat!, Math.max(out.get(row.stat!) ?? -Infinity, Number(row.minValue)));
  return [...out].map(([stat, value]) => ({ stat, value }));
}

/** The optimizer's figure as the player would type it, rounded down: a minimum set to it is one the echoes meet. */
export function asTyped(stat: string, most: number): number {
  return FLOOR_STATS[stat]?.percent ? Math.floor(most * 1000 + 1e-6) / 10 : Math.floor(most + 1e-6);
}

export function floorText({ stat, value }: Floor): string {
  return FLOOR_STATS[stat]?.percent ? `${value}%` : fmtInt(value);
}

/** Why every loadout failed, or null when there is no minimum to blame. */
export async function findUnreachable(rows: readonly StatRow[] | null | undefined, most: SearchMost): Promise<EmptyFinding | null> {
  const asked = floorsOf(rows);
  if (!asked.length) return null;
  const known = asked.filter((f) => FLOOR_STATS[f.stat]);
  const short: EmptyFinding["short"] = [];
  for (const floor of known) {
    const best = await most(floor.stat, []);
    if (best === null) return null;
    if (!meetsMinStatThreshold(best, floor.value, floor.stat)) short.push({ ...floor, reach: asTyped(floor.stat, best) });
  }
  const without = (stats: string[]): Floor[] => asked.filter((f) => !stats.includes(f.stat));
  /** does a loadout meet these? One known minimum that is not short was searched already. */
  const canMeet = async (left: Floor[]): Promise<boolean> =>
    !left.length || (left.length === 1 && known.includes(left[0]!)) || (await most(known[0]?.stat ?? "totalAtk", left)) !== null;

  const offers: Offer[] = [];
  const drop = (stats: string[]): void => void offers.push({ kind: "drop", stats });
  if (short.length === 1) {
    const { stat, reach } = short[0]!;
    const others = without([stat]);
    const best = others.length ? await most(stat, others) : null;
    if (!others.length || best !== null) {
      offers.push({ kind: "set", floor: { stat, value: best === null ? reach : asTyped(stat, best) } });
      drop([stat]);
    }
  } else if (short.length > 1) {
    const stats = short.map((f) => f.stat);
    if (await canMeet(without(stats))) drop(stats);
  } else if (asked.length > 1) {
    for (const { stat } of known) if (await canMeet(without([stat]))) drop([stat]);
  } else if (known.length) {
    // the one minimum can be met, so the run was empty for another reason
    return null;
  }
  if (!offers.length) drop(asked.map((f) => f.stat));
  return { asked, short, offers };
}

/** The setup's rows after an offer; a blank row stays as it is. */
export function applyOffer<T extends StatRow>(rows: readonly T[], offer: Offer): T[] {
  if (offer.kind === "drop") return rows.filter((r) => !offer.stats.includes(r.stat ?? ""));
  const { stat, value } = offer.floor;
  return rows.map((r) => (r.stat === stat && Number(r.minValue) > value ? { ...r, minValue: String(value) } : r));
}

/** `SearchMost` on the workers of a real run. `signal` stops the search that is under way. */
export function searchLike(input: OptimizerRunInput, signal: AbortSignal): SearchMost {
  return (stat, rows) =>
    new Promise((resolve, reject) => {
      if (signal.aborted) return reject(new Error("stopped"));
      const failed = (): void => {
        run.cancel();
        reject(new Error("the search could not run"));
      };
      const run = runOptimizerWorkers(
        { ...input, target: `Stat:${stat}`, rotationData: null, topN: 1, minStats: rows.map((f) => ({ stat: f.stat, minValue: f.value })) },
        { onFinished: ({ results }) => resolve(results[0]?.targetValue ?? null), onGeneratorFailed: failed, onAborted: failed, onWorkerFailed: failed },
      );
      signal.addEventListener("abort", () => {
        run.cancel();
        reject(new Error("stopped"));
      });
    });
}
