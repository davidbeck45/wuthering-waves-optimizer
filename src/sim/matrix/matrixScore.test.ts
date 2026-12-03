// @vitest-environment node
// Riley's Neutral Matrix Score, ported: the constants are his (read back out of his page's source, so a Riley sync that
// moves them fails here with the line to copy), and the walk gives what his function gives.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BOSSES_PER_ROUND, MATRIX_CIRCUIT, MATRIX_DAMAGE, MATRIX_ROTATIONS, MATRIX_ROUNDS, MIMIC_BONUS, matrixReach, matrixScore, roundEnds, scoreOfDpr } from "./matrixScore";

const source = readFileSync(fileURLToPath(new URL("../../../vendor/wuwa_calc/src/page/value.ts", import.meta.url)), "utf8");
const num = (s: string): number => Number(s.replace(/_/g, ""));

describe("the constants are his", () => {
  it("MATRIX_ROUNDS, row for row", () => {
    const block = source.match(/const MATRIX_ROUNDS = \[([\s\S]*?)\];/);
    expect(block, "value.ts no longer declares MATRIX_ROUNDS as a literal: read his new model and port it").toBeTruthy();
    const rows = [...block![1]!.matchAll(/\{\s*hp:\s*([\d_]+),\s*last:\s*([\d_]+),\s*perPoint:\s*([\d_]+)\s*\}/g)].map((m) => ({ hp: num(m[1]!), last: num(m[2]!), perPoint: num(m[3]!) }));
    expect(rows.length).toBeGreaterThan(0);
    expect(MATRIX_ROUNDS).toEqual(rows);
  });

  it("MATRIX_DAMAGE: four rotations under 1.2", () => {
    const m = source.match(/const MATRIX_DAMAGE = ([\d.]+) \* ([\d.]+);/);
    expect(m, "value.ts no longer declares MATRIX_DAMAGE as a product").toBeTruthy();
    expect([Number(m![1]), Number(m![2])]).toEqual([MATRIX_ROTATIONS, MATRIX_CIRCUIT]);
    expect(MATRIX_DAMAGE).toBeCloseTo(4.8, 10);
  });

  it("five bosses a round, 1000 points when the fifth falls, floored once", () => {
    expect(source).toContain("for (let boss = 0; boss < 5 && damage > 0; boss++)");
    expect(source).toContain("if (dealt === full && boss === 4) points += 1000;");
    expect(source).toContain("return Math.floor(points);");
    expect(source).toContain("const scoreOf = (dpr: number): number => matrixScore(dpr * MATRIX_DAMAGE);");
    expect([BOSSES_PER_ROUND, MIMIC_BONUS]).toEqual([5, 1000]);
  });
});

describe("the walk", () => {
  const [r1, r2, r3] = MATRIX_ROUNDS;
  const round1 = r1!.hp * 4 + r1!.last;
  const round2 = r2!.hp * 4 + r2!.last;

  it("nothing dealt, nothing scored", () => {
    expect(matrixScore(0)).toBe(0);
    expect(scoreOfDpr(0)).toBe(0);
    expect(scoreOfDpr(-5)).toBe(0);
  });

  it("inside the first boss: its HP at the round's price", () => {
    expect(matrixScore(1_200_000)).toBe(1000);
    expect(matrixScore(r1!.hp)).toBe(Math.floor(r1!.hp / r1!.perPoint));
  });

  it("the fifth boss falling adds its bonus, the moment the round ends", () => {
    expect(matrixScore(round1 - 1)).toBe(Math.floor((round1 - 1) / r1!.perPoint));
    expect(matrixScore(round1)).toBe(Math.floor(round1 / r1!.perPoint + MIMIC_BONUS));
  });

  it("the next round costs fewer HP a point, and the last round repeats for good", () => {
    expect(matrixScore(round1 + r2!.perPoint * 10)).toBe(Math.floor(round1 / r1!.perPoint + MIMIC_BONUS + 10));
    const round3 = r3!.hp * 4 + r3!.last;
    const three = round1 / r1!.perPoint + round2 / r2!.perPoint + round3 / r3!.perPoint + 3 * MIMIC_BONUS;
    expect(matrixScore(round1 + round2 + round3)).toBe(Math.floor(three));
    expect(matrixScore(round1 + round2 + round3 * 2)).toBe(Math.floor(three + round3 / r3!.perPoint + MIMIC_BONUS));
  });

  it("more damage never scores less", () => {
    let last = 0;
    for (let d = 0; d < 400_000_000; d += 1_234_567) {
      const s = matrixScore(d);
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });

  it("scoreOfDpr is his scoreOf: the DPR times 4.8", () => {
    expect(scoreOfDpr(1_000_000)).toBe(matrixScore(4_800_000));
  });
});

describe("where the damage stops", () => {
  const [r1, r2] = MATRIX_ROUNDS;
  it("names the round and boss, and how far into it", () => {
    expect(matrixReach(0)).toEqual({ round: 1, boss: 1, into: 0, roundsCleared: 0, bossesDown: 0 });
    expect(matrixReach(r1!.hp / 2)).toMatchObject({ round: 1, boss: 1, into: 0.5, bossesDown: 0 });
    expect(matrixReach(r1!.hp)).toMatchObject({ round: 1, boss: 2, into: 0, bossesDown: 1 });
    expect(matrixReach(r1!.hp * 4 + r1!.last / 4)).toMatchObject({ round: 1, boss: 5, into: 0.25, bossesDown: 4 });
  });

  it("a cleared round moves to the next one's first boss", () => {
    const [end1, end2, end3] = roundEnds();
    expect(end1).toBe(r1!.hp * 4 + r1!.last);
    expect(end2).toBe(end1! + r2!.hp * 4 + r2!.last);
    expect(matrixReach(end1!)).toMatchObject({ round: 2, boss: 1, into: 0, roundsCleared: 1, bossesDown: 5 });
    expect(matrixReach(end3! + 1)).toMatchObject({ round: 4, boss: 1, roundsCleared: 3, bossesDown: 15 });
    expect(roundEnds(5)).toHaveLength(5);
    expect(roundEnds(5)[4]! - roundEnds(5)[3]!).toBe(roundEnds(5)[3]! - roundEnds(5)[2]!);
  });

  it("a wild figure ends", () => {
    expect(matrixReach(Number.MAX_SAFE_INTEGER * 1e6).round).toBeGreaterThan(1000);
  });
});
