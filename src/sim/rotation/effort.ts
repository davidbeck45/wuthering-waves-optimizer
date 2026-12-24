// Wuthering Tools+ — how much a rotation asks of the player's hands (batch 14, 2026-12-03).
//
// A team's DPS says what the loop is worth; this says what it costs to play: how many buttons a minute, how often
// the member on field changes, how many presses end on a dodge or a jump. Counted off the cue card's own chips
// (extract.ts), over the loops only: the opener is played once and is no measure of the minute after it.
//
//   presses   attacks, skills, echoes, Liberations, dodges, jumps, Tune Breaks; a folded chain counts its stages
//   swaps     times the member on field changes (the Intro and the Outro a swap plays are that one press)
//   inputs    presses + swaps, and `perMinute` the same over a minute
//   cancels   how many of the presses are cut short by a dodge or a jump. Not one more button: the dodge or the jump
//             that cuts a press is the next press on the card (his `nextInput`; on all 946 teams every cut press is
//             followed by its own Dash, Jump or jump-started chip), so it is counted there, once
//
// What it is not: a rating of timing windows. wuwa_calc times every press on its earliest frame and carries no
// window widths, so a loop with one frame-tight cancel and a loop with forty easy presses can read alike. The page
// says so beside the figure.
import type { RotationModel, Visit } from "./extract";

export type EffortLevel = "light" | "moderate" | "busy" | "intense";

export interface Effort {
  /** what was measured: the loops, or the whole fight where the run has no loop visit */
  basis: "loop" | "fight";
  seconds: number;
  presses: number;
  swaps: number;
  cancels: number;
  /** presses the player holds down (no extra button, said beside the count) */
  holds: number;
  inputs: number;
  /** inputs a minute */
  perMinute: number;
  /** dodge and jump cancels a minute */
  cancelsPerMinute: number;
  /** the share of wuwa_calc's teams this loop is busier than, 0 to 1 */
  percentile: number;
  /** seconds between swaps, on average; null with no swap */
  swapEvery: number | null;
  /** the shortest stay on field, seconds; null with no visit */
  shortestVisit: number | null;
  /** stays on field under `QUICK_SWAP_SECONDS` */
  quickSwaps: number;
  level: EffortLevel;
}

/** A stay on field shorter than this is a quick swap: in, one or two presses, out. */
export const QUICK_SWAP_SECONDS = 1.5;

/** Inputs a minute across wuwa_calc's own list, every 5th percentile from the lowest team to the highest: the loops of
 *  all 946 released teams with no account (everyone S0 on their signature at R1, ChemX32 substats), traced on the fork's
 *  641cbb7 on 2026-12-03. Fixed numbers on purpose: a level that moved with every update of his list would change under
 *  a team nobody touched. Measure again after a large change of his rotations (src/sim/README.md, "Rotation effort"). */
export const EFFORT_PERCENTILES = [56.5, 69.6, 72.8, 75.5, 77.6, 79.2, 81.5, 82.4, 84.0, 85.2, 86.4, 88.1, 89.6, 91.2, 93.2, 95.2, 97.9, 100.2, 104.0, 109.3, 120.6];
export const EFFORT_BASIS = "946 released wuwa_calc teams at S0 on signature weapons, engine 641cbb7";

/** Where a level starts, in inputs a minute: the quartiles of that list. */
export const EFFORT_CUTS: Record<Exclude<EffortLevel, "light">, number> = {
  moderate: EFFORT_PERCENTILES[5]!,
  busy: EFFORT_PERCENTILES[10]!,
  intense: EFFORT_PERCENTILES[15]!,
};

/** The share of wuwa_calc's teams a loop is busier than, 0 to 1 (straight lines between the listed percentiles). */
export function effortPercentile(perMinute: number): number {
  const t = EFFORT_PERCENTILES;
  if (!(perMinute > t[0]!)) return 0;
  if (perMinute >= t[t.length - 1]!) return 1;
  for (let i = 1; i < t.length; i++) {
    if (perMinute < t[i]!) {
      const span = t[i]! - t[i - 1]!;
      return (i - 1 + (span > 0 ? (perMinute - t[i - 1]!) / span : 0)) / (t.length - 1);
    }
  }
  return 1;
}

export const EFFORT_LEVELS: Array<{ level: EffortLevel; label: string; means: string }> = [
  { level: "light", label: "Light", means: "among the quarter of wuwa_calc's teams with the fewest inputs a minute" },
  { level: "moderate", label: "Moderate", means: "below the middle of wuwa_calc's teams" },
  { level: "busy", label: "Busy", means: "above the middle of wuwa_calc's teams" },
  { level: "intense", label: "Intense", means: "among the quarter of wuwa_calc's teams with the most inputs a minute" },
];

export const effortLabel = (level: EffortLevel): string => EFFORT_LEVELS.find((l) => l.level === level)!.label;

export function levelOf(perMinute: number): EffortLevel {
  if (perMinute >= EFFORT_CUTS.intense) return "intense";
  if (perMinute >= EFFORT_CUTS.busy) return "busy";
  if (perMinute >= EFFORT_CUTS.moderate) return "moderate";
  return "light";
}

/** Presses a chip stands for: nothing for what a swap plays by itself (Intro, Outro) and for a wait. */
const pressesOf = (kind: string, count: number): number => (kind === "intro" || kind === "outro" || kind === "wait" ? 0 : Math.max(1, count));

/** The visits a measure runs over: every loop visit (not the fight's cut last swap-in), else the whole fight. */
export function effortVisits(model: Pick<RotationModel, "visits">): { visits: Visit[]; basis: Effort["basis"] } {
  const loops = model.visits.filter((v) => v.section >= 1 && !v.wrap);
  return loops.length ? { visits: loops, basis: "loop" } : { visits: model.visits.filter((v) => !v.wrap), basis: "fight" };
}

export function effortOf(model: Pick<RotationModel, "visits">): Effort {
  const { visits, basis } = effortVisits(model);
  let presses = 0;
  let cancels = 0;
  let holds = 0;
  let seconds = 0;
  let quickSwaps = 0;
  let shortest: number | null = null;
  for (const v of visits) {
    seconds += v.seconds;
    if (v.seconds < QUICK_SWAP_SECONDS) quickSwaps++;
    if (shortest == null || v.seconds < shortest) shortest = v.seconds;
    for (const c of v.chips) {
      presses += pressesOf(c.kind, c.count);
      if (c.cancel === "dodge" || c.cancel === "jump") cancels++;
      else if (c.cancel === "hold") holds++;
    }
  }
  // a loop comes round, so each of its visits begins with the swap that brought its member on field; a fight measured
  // whole begins with its first member already there
  const swaps = visits.length > 1 ? (basis === "loop" ? visits.length : visits.length - 1) : 0;
  const inputs = presses + swaps;
  const perMinute = seconds > 0 ? (inputs * 60) / seconds : 0;
  return {
    basis,
    seconds,
    presses,
    swaps,
    cancels,
    holds,
    inputs,
    perMinute,
    cancelsPerMinute: seconds > 0 ? (cancels * 60) / seconds : 0,
    percentile: effortPercentile(perMinute),
    swapEvery: swaps > 0 && seconds > 0 ? seconds / swaps : null,
    shortestVisit: shortest,
    quickSwaps,
    level: levelOf(perMinute),
  };
}

/** The stretch of the loops with the most presses in it. */
export interface Busiest {
  /** frames on the fight clock: [start, end) */
  start: number;
  end: number;
  presses: number;
  dodges: number;
  jumps: number;
}

const FPS = 60;

/** The five seconds with the most presses, over the loops as they are played one after the other, so a stretch may run
 *  over a loop's end; of two equal ones the first. A count of presses, as `effortOf` counts them: the busiest stretch,
 *  not the hardest (no timing windows are known). `frameOf`: the frame of a press by its row, so a folded chain's
 *  stages count where they are pressed; without it they all count at the chain's first press. */
export function busiest(model: Pick<RotationModel, "visits">, seconds = 5, frameOf: (row: number) => number | null | undefined = () => null): Busiest | null {
  const at: Array<{ frame: number; dodge: boolean; jump: boolean }> = [];
  for (const v of effortVisits(model).visits) {
    for (const c of v.chips) {
      const n = pressesOf(c.kind, c.count);
      for (let i = 0; i < n; i++) {
        // the cut is the last press of a chain
        const last = i === n - 1;
        at.push({ frame: frameOf(c.rows[i] ?? -1) ?? c.frame, dodge: last && c.cancel === "dodge", jump: last && c.cancel === "jump" });
      }
    }
  }
  at.sort((a, b) => a.frame - b.frame);
  let best: Busiest | null = null;
  for (let i = 0, j = 0; i < at.length; i++) {
    const start = at[i]!.frame;
    while (j < at.length && at[j]!.frame < start + seconds * FPS) j++;
    if (best && j - i <= best.presses) continue;
    const inside = at.slice(i, j);
    best = { start, end: start + seconds * FPS, presses: j - i, dodges: inside.filter((p) => p.dodge).length, jumps: inside.filter((p) => p.jump).length };
  }
  return best;
}

/** whole seconds: "0:29" */
const secondOf = (frames: number): string => `${Math.floor(frames / FPS / 60)}:${String(Math.floor(frames / FPS) % 60).padStart(2, "0")}`;
const some = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;
/** "0:29 to 0:34, 13 presses, 1 jump cancel" */
export const busiestText = (b: Busiest): string => [`${secondOf(b.start)} to ${secondOf(b.end)}`, `${b.presses} ${b.presses === 1 ? "press" : "presses"}`, ...(b.dodges ? [some(b.dodges, "dodge cancel")] : []), ...(b.jumps ? [some(b.jumps, "jump cancel")] : [])].join(", ");

/** "148 inputs a minute" — whole numbers; the figure is a count, not a measurement to a decimal. */
export const perMinuteText = (e: Pick<Effort, "perMinute">): string => `${Math.round(e.perMinute)} inputs a minute`;

/** One line for the header, the CLI and the Discord export. */
export function effortLine(e: Effort): string {
  const parts = [`${effortLabel(e.level)}: ${perMinuteText(e)}`];
  const cuts = Math.round(e.cancelsPerMinute);
  if (cuts > 0) parts.push(`${cuts} of them dodge or jump cancels`);
  if (e.swapEvery != null) parts.push(`a swap every ${e.swapEvery.toFixed(1)}s`);
  return parts.join(" · ");
}
