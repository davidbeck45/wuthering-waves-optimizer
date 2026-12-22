// Wuthering Tools+: the investment plan's progress paints first at once, then at most every 300 ms, and always at the end.
import { describe, expect, it } from "vitest";
import { pacedProgress } from "./pacedProgress";

describe("pacedProgress", () => {
  it("paints the first step, one per 300 ms after it, and the last", () => {
    let now = 1000;
    const due = pacedProgress(300, () => now);
    const painted: number[] = [];
    // 20 steps, 50 ms apart
    for (let done = 1; done <= 20; done++) {
      if (due(done, 20)) painted.push(done);
      now += 50;
    }
    expect(painted).toEqual([1, 7, 13, 19, 20]);
  });
  it("a slow run paints every step", () => {
    let now = 0;
    const due = pacedProgress(300, () => now);
    expect([1, 2, 3].map((n) => ((now += 400), due(n, 3)))).toEqual([true, true, true]);
  });
});
