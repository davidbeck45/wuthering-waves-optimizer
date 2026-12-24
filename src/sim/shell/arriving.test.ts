import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARRIVING_MS, installArriving } from "./arriving";

describe("the mark that keeps the frame still while a page arrives", () => {
  let move: (to: { path: string }, from: { path: string }) => void;
  const root = document.documentElement;
  const marked = () => root.hasAttribute("data-wt-arriving");
  beforeEach(() => {
    vi.useFakeTimers();
    installArriving({ afterEach: (guard: never) => ((move = guard), () => undefined) } as never, root);
  });
  afterEach(() => {
    vi.useRealTimers();
    root.removeAttribute("data-wt-arriving");
  });

  it("is on for a move to another page and goes by itself", () => {
    move({ path: "/today" }, { path: "/energy" });
    expect(marked()).toBe(true);
    vi.advanceTimersByTime(ARRIVING_MS);
    expect(marked()).toBe(false);
  });

  it("stays on through a second move, counted from that one", () => {
    move({ path: "/today" }, { path: "/energy" });
    vi.advanceTimersByTime(ARRIVING_MS - 10);
    move({ path: "/kit" }, { path: "/today" });
    vi.advanceTimersByTime(ARRIVING_MS - 10);
    expect(marked()).toBe(true);
    vi.advanceTimersByTime(10);
    expect(marked()).toBe(false);
  });

  it("is not set by a change of the query or the hash", () => {
    move({ path: "/rankings" }, { path: "/rankings" });
    expect(marked()).toBe(false);
  });
});
