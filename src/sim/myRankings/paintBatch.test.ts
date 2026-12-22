import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { paintBatch } from "./paintBatch";

describe("paintBatch", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("draws the first at once and the rest together, in the order they came", () => {
    const drawn: number[][] = [];
    const batch = paintBatch<number>((items) => drawn.push(items), 300);
    batch.add(1);
    batch.add(2);
    batch.add(3);
    expect(drawn).toEqual([[1]]);
    vi.advanceTimersByTime(300);
    expect(drawn).toEqual([[1], [2, 3]]);
    vi.advanceTimersByTime(1000);
    batch.add(4); // long after the last picture: at once again
    expect(drawn).toEqual([[1], [2, 3], [4]]);
  });

  it("draws the rest on request and nothing twice; what is dropped never lands", () => {
    const drawn: number[][] = [];
    const batch = paintBatch<number>((items) => drawn.push(items), 300);
    batch.add(1);
    batch.add(2);
    batch.flush();
    vi.advanceTimersByTime(1000);
    expect(drawn).toEqual([[1], [2]]);
    batch.add(3);
    batch.add(4);
    batch.drop();
    vi.advanceTimersByTime(1000);
    expect(drawn).toEqual([[1], [2], [3]]);
  });
});
