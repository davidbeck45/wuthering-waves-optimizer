// Wuthering Tools+ Echo Lab — when to stop tuning an echo. The question at +5, +10, +15 and +20 is whether the Tuners for
// the next line are better spent on this echo or on a new one, so its chance to beat the echo worn is set against the
// chance a brand-new echo has. How far it may fall below that is fitted: the four shares cost at most 1 % more Tuners per
// better echo than the cheapest possible order, worked backwards from +25 (stopRule.test.ts; on the 33 slots they were
// fitted on: 0.1 % in the middle, 0.2 % at worst). They are fitted on Tuners, not on EXP.
//
// Chances are counted, never sampled: a slot near its end has a chance of 0.1 %, where a thousand tries say nothing.
// Costs are the levelling table's (levelingCost.ts), after what feeding a dropped echo returns. Pure.
import { ECHO_LEVEL_EXP, FEED_EXP_REFUND, FEED_TUNER_REFUND, LEVELS_PER_TUNE, TUNERS_PER_TUNE } from "../../echoes/levelingCost";
import { SUBSTAT_KEYS, type SubstatKey } from "../substats/substatWeights";
import type { LineModel } from "./lineModel";
import { choose, tierOdds } from "./rolls";

export const MAX_LINES = 5;

/** Go on while the chance is at least this share of a new echo's, by the lines open (+5 per line). An echo with no line
 *  yet is held to the first: it cost nothing so far, and nothing is known of it but its set and main stat. */
export const GO_ON_SHARE: readonly number[] = [0.8, 0.8, 0.55, 0.4, 0.3];

/** The chance an echo with `lines` lines open needs, to be worth the next one. */
export const neededChance = (pNew: number, lines: number): number => pNew * (GO_ON_SHARE[lines] ?? 0);

/** Worth the next line: its chance to beat the echo worn holds up against a brand-new echo's. */
export const goOn = (pBeat: number, pNew: number, lines: number): boolean => pBeat > 0 && pBeat >= neededChance(pNew, lines) - 1e-12;

/** What an echo has to become: which substats count, and which lines make it a better one. */
export interface TuneGoal {
  /** the substats that count: the chance of each value, lowest first */
  live: ReadonlyArray<readonly number[]>;
  /** how many of the thirteen change nothing */
  dead: number;
  /** do these lines win? `tiers[i]` = which value of the i-th counting substat is on the echo, from 1; 0 = none. Better
   *  values and further lines never turn a win into a loss */
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  wins: (tiers: ArrayLike<number>) => boolean;
}

/** An echo part of the way: the lines open, and which of the counting substats they are. */
export interface TuneState {
  lines: number;
  tiers: ArrayLike<number>;
}

export const newEcho = (goal: TuneGoal): TuneState => ({ lines: 0, tiers: new Uint8Array(goal.live.length) });

/** The chance that an echo in this state ends up winning at +25. */
export function winChance(goal: TuneGoal, state: TuneState = newEcho(goal)): number {
  const { live, wins } = goal;
  const tiers = Uint8Array.from(state.tiers);
  if (wins(tiers)) return 1;
  const open: number[] = [];
  let held = 0;
  for (let i = 0; i < live.length; i++) {
    if (tiers[i]) held += 1;
    else open.push(i);
  }
  const deadLeft = goal.dead - (state.lines - held);
  const draws = MAX_LINES - state.lines;
  const all = choose(open.length + deadLeft, draws);
  if (draws <= 0 || all <= 0) return 0;
  const best = Uint8Array.from(tiers);
  // the substats are drawn in one order (by index), so each set of lines is met once
  const from = (start: number, left: number, p: number): number => {
    // even the best values of everything still open would not do: nothing below here wins
    best.set(tiers);
    for (let k = start; k < open.length; k++) best[open[k]] = live[open[k]].length;
    if (!wins(best)) return 0;
    let sum = 0;
    for (let k = start; k < open.length; k++) {
      const i = open[k];
      const odds = live[i];
      for (let t = odds.length; t >= 1; t--) {
        tiers[i] = t;
        if (wins(tiers)) sum += p * odds[t - 1] * (choose(open.length - k - 1 + deadLeft, left - 1) / all);
        else if (left === 1) break; // a lower value does not win either
        else {
          const below = from(k + 1, left - 1, p * odds[t - 1]);
          if (below === 0) break;
          sum += below;
        }
      }
      tiers[i] = 0;
    }
    return sum;
  };
  return from(0, draws, 1);
}

/** What one better echo costs on average, the echoes dropped on the way fed into the next. */
export interface TuneCost {
  tuners: number;
  exp: number;
  /** echoes started per better one */
  echoes: number;
}

const expAt = (lines: number): number => ECHO_LEVEL_EXP[lines * LEVELS_PER_TUNE];
const TO_THE_END = { tuners: MAX_LINES * TUNERS_PER_TUNE, exp: expAt(MAX_LINES) };

/** The cost of a better echo when every try goes to +25. Null when no echo can win. */
export function costToTheEnd(pNew: number): TuneCost | null {
  if (!(pNew > 0)) return null;
  const failed = (1 - pNew) / pNew;
  return {
    tuners: TO_THE_END.tuners * (1 + failed * (1 - FEED_TUNER_REFUND)),
    exp: TO_THE_END.exp * (1 + failed * (1 - FEED_EXP_REFUND)),
    echoes: 1 / pNew,
  };
}

/**
 * The cost of a better echo when each is dropped as soon as `keepOn` says so (default: the rule above). `keepOn` hears the
 * echo's chance, a new echo's and the lines open. Null when no echo wins that way.
 */
// eslint-disable-next-line no-unused-vars -- the parameters of a function type
export function costOfStopping(goal: TuneGoal, keepOn: (pBeat: number, pNew: number, lines: number) => boolean = goOn): TuneCost | null {
  const { live, wins } = goal;
  const pNew = winChance(goal);
  if (!(pNew > 0)) return null;
  const size = live.length;
  const tiers = new Uint8Array(size);
  const best = new Uint8Array(size);
  const place = live.map((_, i) => 9 ** i);
  const fed = (lines: number) => ({ tuners: -FEED_TUNER_REFUND * TUNERS_PER_TUNE * lines, exp: -FEED_EXP_REFUND * expAt(lines) });
  /** what follows from here: the chance if it went to +25, and with the rule at work the chance it wins and the cost still to come */
  interface Ahead {
    p: number;
    win: number;
    tuners: number;
    exp: number;
  }
  const lost: Ahead[] = Array.from({ length: MAX_LINES + 1 }, (_, n) => ({ p: 0, win: 0, ...fed(n) }));
  const won: Ahead[] = Array.from({ length: MAX_LINES + 1 }, (_, n) => ({ p: 1, win: 1, tuners: (MAX_LINES - n) * TUNERS_PER_TUNE, exp: TO_THE_END.exp - expAt(n) }));
  const seen: Array<Map<number, Ahead>> = Array.from({ length: MAX_LINES - 1 }, () => new Map());

  // with one line to come the chance says it all: only that is kept, for the hundred thousands of states there are
  const seenLast = new Map<number, number>();
  const lastChance = (held: number, code: number): number => {
    const known = seenLast.get(code);
    if (known !== undefined) return known;
    let sum = 0;
    for (let i = 0; i < size; i++) {
      if (tiers[i]) continue;
      const odds = live[i];
      for (let t = odds.length; t >= 1; t--) {
        tiers[i] = t;
        if (!wins(tiers)) break;
        sum += odds[t - 1];
      }
      tiers[i] = 0;
    }
    const p = sum / (size - held + goal.dead - (MAX_LINES - 1 - held));
    seenLast.set(code, p);
    return p;
  };

  const ahead = (lines: number, held: number, code: number): Ahead => {
    if (wins(tiers)) return won[lines];
    const known = lines < MAX_LINES - 1 ? seen[lines].get(code) : undefined;
    if (known) return known;
    if (lines === MAX_LINES - 1) {
      const p = lastChance(held, code);
      if (p === 0) return lost[lines];
      if (!keepOn(p, pNew, lines)) return { p, win: 0, ...fed(lines) };
      const back = fed(MAX_LINES);
      return { p, win: p, tuners: TUNERS_PER_TUNE + (1 - p) * back.tuners, exp: expAt(MAX_LINES) - expAt(lines) + (1 - p) * back.exp };
    }
    best.set(tiers);
    for (let i = 0; i < size; i++) if (!best[i]) best[i] = live[i].length;
    if (!wins(best)) return lost[lines];
    const deadLeft = goal.dead - (lines - held);
    const pool = size - held + deadLeft;
    const out: Ahead = { p: 0, win: 0, tuners: 0, exp: 0 };
    const add = (w: number, a: Ahead): void => {
      out.p += w * a.p;
      out.win += w * a.win;
      out.tuners += w * a.tuners;
      out.exp += w * a.exp;
    };
    if (deadLeft > 0) add(deadLeft / pool, ahead(lines + 1, held, code));
    for (let i = 0; i < size; i++) {
      if (tiers[i]) continue;
      const odds = live[i];
      let rest = 1; // the chance of this value or a lower one: once a line can no longer win, neither can a lower value
      for (let t = odds.length; t >= 1; t--) {
        tiers[i] = t;
        const a = ahead(lines + 1, held + 1, code + t * place[i]);
        if (a === lost[lines + 1]) {
          add(rest / pool, a);
          break;
        }
        add(odds[t - 1] / pool, a);
        rest -= odds[t - 1];
      }
      tiers[i] = 0;
    }
    const go = lines === 0 || keepOn(out.p, pNew, lines);
    const result: Ahead = go
      ? { p: out.p, win: out.win, tuners: out.tuners + TUNERS_PER_TUNE, exp: out.exp + expAt(lines + 1) - expAt(lines) }
      : { p: out.p, win: 0, ...fed(lines) };
    seen[lines].set(code, result);
    return result;
  };
  const run = ahead(0, 0, 0);
  return run.win > 0 ? { tuners: run.tuners / run.win, exp: run.exp / run.win, echoes: 1 / run.win } : null;
}

/** below this a "better" echo is the line model's own rounding */
const NOTHING = 1e-6;

/** A slot's goal, read off the line model of an echo in it: lines that make the build do more than `base`. */
export interface SlotGoal extends TuneGoal {
  /** the counting substats, in the order `tiers` lists them */
  keys: SubstatKey[];
}

/**
 * `pool`: the substats that can still come (all thirteen for an echo whose model starts from no line; for a model that
 * stands on the lines an echo already has, the ones it lacks).
 */
export function slotGoal(model: LineModel, base: number, pool: readonly SubstatKey[] = SUBSTAT_KEYS): SlotGoal {
  const at = pool.map((key) => ({ key, index: SUBSTAT_KEYS.indexOf(key) })).filter(({ index }) => model.share[index] !== null);
  const n = SUBSTAT_KEYS.length;
  const mult = at.map(({ index }) => (model.worth[index] as number[]).map((w) => 1 + w));
  const share = at.map(({ index }) => model.share[index] as number[]);
  const pair = at.map((a) => at.map((b) => model.pair[a.index * n + b.index]));
  const target = model.ctx > 0 ? (base * (1 + NOTHING)) / model.ctx : Infinity;
  const held = new Uint8Array(at.length);
  return {
    keys: at.map((a) => a.key),
    live: at.map((a) => tierOdds(a.key).probs),
    dead: pool.length - at.length,
    wins: (tiers) => {
      let factor = 1;
      let n = 0;
      for (let i = 0; i < mult.length; i++) {
        const t = tiers[i];
        if (!t) continue;
        factor *= mult[i][t - 1];
        const pairs = pair[i];
        const own = share[i][t - 1];
        for (let k = 0; k < n; k++) {
          const j = held[k];
          factor *= 1 + pairs[j] * own * share[j][tiers[j] - 1];
        }
        held[n++] = i;
      }
      return factor > target;
    },
  };
}

/** The state an echo with these lines is in. A value the game does not roll counts as the nearest one. */
export function stateOf(goal: SlotGoal, lines: ReadonlyArray<{ key: string; value: number }>): TuneState {
  const tiers = new Uint8Array(goal.keys.length);
  for (const line of lines) {
    const i = goal.keys.indexOf(line.key as SubstatKey);
    if (i < 0) continue;
    const { values } = tierOdds(goal.keys[i]);
    let nearest = 0;
    values.forEach((v, t) => {
      if (Math.abs(v - line.value) < Math.abs(values[nearest] - line.value)) nearest = t;
    });
    tiers[i] = nearest + 1;
  }
  return { lines: lines.length, tiers };
}
