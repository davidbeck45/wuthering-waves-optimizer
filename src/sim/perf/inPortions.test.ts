import { describe, expect, it } from "vitest";
import { inPortions } from "./backgroundRun";

const keys = (n: number): string[] => Array.from({ length: n }, (_, i) => `t${i}`);

async function run(n: number, opts: { size: number; first?: number }, known = new Map<string, string>()) {
  const asked: number[] = [];
  const seen: number[] = [];
  const answers = await inPortions(keys(n), known, {
    ...opts,
    ask: async (portion) => (asked.push(portion.length), portion.map((k) => k.toUpperCase())),
    onPortion: () => seen.push(known.size),
  });
  return { asked, seen, answers };
}

describe("inPortions", () => {
  it("asks for a small first portion, then full ones, and says so between them", async () => {
    const { asked, seen, answers } = await run(100, { size: 48, first: 12 });
    expect(asked).toEqual([12, 48, 40]);
    expect(seen).toEqual([12, 60]);
    expect(answers).toEqual(keys(100).map((k) => k.toUpperCase()));
  });

  it("a list no longer than one full portion still shows something on the way", async () => {
    expect((await run(40, { size: 48, first: 12 })).seen).toEqual([12]);
    expect((await run(40, { size: 48 })).seen).toEqual([]); // what a small account saw: nothing until the end
    expect((await run(9, { size: 48, first: 12 })).asked).toEqual([9]);
  });

  it("a run taken up again shows what it has and goes on with full portions", async () => {
    const known = new Map(keys(12).map((k) => [k, k.toUpperCase()]));
    const { asked, seen } = await run(70, { size: 48, first: 12 }, known);
    expect(asked).toEqual([48, 10]);
    expect(seen).toEqual([12, 60]);
  });
});
