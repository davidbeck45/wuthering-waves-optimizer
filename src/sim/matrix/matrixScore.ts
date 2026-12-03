// Wuthering Tools+ — Riley31415's Neutral Matrix Score, the figure his Value page (Roster value here) heads its table
// with: one pool of damage through the Endstate Matrix's bosses in order, a kill's leftover carrying to the next boss,
// each round's HP worth more points. A port of `matrixScore` in vendor/wuwa_calc/src/page/value.ts: that module is his
// page (it draws on import), so its constants are copied here and `matrixScore.test.ts` reads them back out of his
// source — after a Riley sync that moves them the test says which line to copy.
//
// What it is NOT: the phase the game is running. No elements, no boss resistances, the default Power Circuit's +20 %
// for every team, his HP figures (round 3's fifth boss extrapolated). The page says "neutral" wherever it shows it.

export interface MatrixRound {
  /** each of the round's first four bosses */
  hp: number;
  /** the fifth (worth `MIMIC_BONUS` points the moment it falls) */
  last: number;
  /** HP a point costs in this round */
  perPoint: number;
}

/** His `MATRIX_ROUNDS`; the last round repeats for good. */
export const MATRIX_ROUNDS: readonly MatrixRound[] = [
  { hp: 5_612_519, last: 6_173_771, perPoint: 1200 },
  { hp: 9_541_515, last: 12_756_094, perPoint: 1056 },
  { hp: 19_388_952, last: 31_503_760, perPoint: 963 },
];

/** His `MATRIX_DAMAGE`: what one rotation of a team becomes in a Matrix run — four rotations under the default
 *  Power Circuit's 1.2×. */
export const MATRIX_ROTATIONS = 4;
export const MATRIX_CIRCUIT = 1.2;
export const MATRIX_DAMAGE = MATRIX_ROTATIONS * MATRIX_CIRCUIT;

/** Points for the fifth boss falling. */
export const MIMIC_BONUS = 1000;
export const BOSSES_PER_ROUND = 5;

const roundAt = (round: number): MatrixRound => MATRIX_ROUNDS[Math.min(round, MATRIX_ROUNDS.length - 1)]!;

/** The score `damage` reaches (his `matrixScore`, line for line). */
export function matrixScore(damage: number): number {
  let points = 0;
  for (let round = 0; damage > 0; round++) {
    const { hp, last, perPoint } = roundAt(round);
    for (let boss = 0; boss < BOSSES_PER_ROUND && damage > 0; boss++) {
      const full = boss === BOSSES_PER_ROUND - 1 ? last : hp;
      const dealt = Math.min(damage, full);
      points += dealt / perPoint;
      damage -= dealt;
      if (dealt === full && boss === BOSSES_PER_ROUND - 1) points += MIMIC_BONUS;
    }
  }
  return Math.floor(points);
}

/** The Neutral Matrix Score an account whose packed teams add up to `dpr` (Team Avg DPR, summed) reaches. */
export const scoreOfDpr = (dpr: number): number => matrixScore(Math.max(0, dpr) * MATRIX_DAMAGE);

/** Where a pool of damage stops: the round (1-based) and boss (1–5) it is on when it runs out, the share of that
 *  boss's HP it took, and how many whole rounds it cleared. Damage that ends exactly on a kill stands at the next boss
 *  with nothing taken. */
export interface MatrixReach {
  round: number;
  boss: number;
  /** 0–1 of the boss it stopped on */
  into: number;
  roundsCleared: number;
  bossesDown: number;
}

export function matrixReach(damage: number): MatrixReach {
  let left = Math.max(0, damage);
  let down = 0;
  // far past any real account: the walk is bounded so a wild figure cannot spin here
  for (let round = 0; round < 10_000; round++) {
    const { hp, last } = roundAt(round);
    for (let boss = 0; boss < BOSSES_PER_ROUND; boss++) {
      const full = boss === BOSSES_PER_ROUND - 1 ? last : hp;
      if (left < full) return { round: round + 1, boss: boss + 1, into: left / full, roundsCleared: round, bossesDown: down };
      left -= full;
      down++;
    }
  }
  return { round: 10_001, boss: 1, into: 0, roundsCleared: 10_000, bossesDown: down };
}

/** The damage that reaches the end of each of the first `rounds` rounds (cumulative). */
export function roundEnds(rounds = MATRIX_ROUNDS.length): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let r = 0; r < rounds; r++) {
    const { hp, last } = roundAt(r);
    sum += hp * (BOSSES_PER_ROUND - 1) + last;
    out.push(sum);
  }
  return out;
}
