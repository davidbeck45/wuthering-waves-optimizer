// How the pool tells the bar how far a pass is (batch 33): in groups, the newest share of each team, and nothing after
// the pass is over. Without a Worker (jsdom has none) the pool solves here, in line, which is all these need.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BAR_EVERY_MS, bindEngine, inGroups, solveAll } from "./rileyPool";

type Member = { name: string; mainDps: boolean };
const team = (name: string): Member[] => [{ name, mainDps: true }];
const A = team("A");
const B = team("B");

describe("what the bar hears", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("a hundred words from the workers are one group, each team's newest share", () => {
    const heard = vi.fn();
    const { share } = inGroups(heard);
    for (let i = 1; i <= 50; i++) { share(A, i / 100); share(B, i / 200); }
    expect(heard).not.toHaveBeenCalled();
    vi.advanceTimersByTime(BAR_EVERY_MS);
    expect(heard.mock.calls).toEqual([[A, 0.5], [B, 0.25]]);
    share(A, 0.75);
    vi.advanceTimersByTime(BAR_EVERY_MS - 1);
    expect(heard).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    expect(heard.mock.calls.at(-1)).toEqual([A, 0.75]);
  });

  it("tell() passes on what is waiting at once, and nothing comes after it", () => {
    const heard = vi.fn();
    const { share, tell } = inGroups(heard);
    share(A, 1);
    tell();
    expect(heard.mock.calls).toEqual([[A, 1]]);
    vi.advanceTimersByTime(BAR_EVERY_MS * 4);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("a pass on the pool", () => {
  it("is told in full when it ends, with a word per group and not one per report", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const stored = new Map<string, unknown>();
    bindEngine({
      solveTeam: (_key, _members, _f, _known, onShare) => {
        for (let i = 1; i <= 100; i++) onShare?.(i / 100);
        return { picks: [], rows: [], scores: [], hidden: [], hiddenScores: [] };
      },
      bestKey: (key) => key, picksKey: (key) => key, isProgress: () => false, picksCache: new Map(),
      storeSolved: (key, solved) => { stored.set(key, solved); }, solveFits: () => true,
    });
    const teams = Array.from({ length: 12 }, (_, i): [string, Member[]] => [`t${i}`, team(`T${i}`)]);
    const parts = new Map<Member[], number>();
    let words = 0;
    await solveAll(teams, {}, (members, part) => { words++; parts.set(members, part); });
    expect(stored.size).toBe(12);
    expect(teams.map(([, members]) => parts.get(members)), "every team's last word is in").toEqual(teams.map(() => 1));
    expect(words, "1,212 reports").toBeLessThan(120);
    const atTheEnd = words;
    await new Promise((r) => setTimeout(r, BAR_EVERY_MS + 30));
    expect(words, "nothing arrives after the pass").toBe(atTheEnd);
  });
});
