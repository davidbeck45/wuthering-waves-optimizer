import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installRouteProgress, PROGRESS_DELAY_MS } from "./routeProgress";

function fakeRouter() {
  const before: Array<(to?: unknown) => unknown> = [];
  const after: Array<(to?: unknown) => void> = [];
  const errors: Array<() => void> = [];
  const add = <T>(list: T[]) => (h: T) => {
    list.push(h);
    return () => list.splice(list.indexOf(h), 1);
  };
  return {
    beforeEach: add(before),
    afterEach: add(after),
    onError: add(errors),
    start: (to?: unknown) => before.forEach((h) => h(to)),
    settle: (to?: unknown) => after.forEach((h) => h(to)),
    fail: () => errors.forEach((h) => h()),
  };
}

describe("routeProgress: the bar shows only for a move that waits", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("a quick move never shows it", () => {
    const r = fakeRouter();
    const show = vi.fn();
    installRouteProgress(r as never, show);
    r.start();
    vi.advanceTimersByTime(PROGRESS_DELAY_MS - 10);
    r.settle();
    vi.advanceTimersByTime(1000);
    expect(show).not.toHaveBeenCalledWith(true);
  });

  it("a slow move shows it after the delay, and the end hides it", () => {
    const r = fakeRouter();
    const show = vi.fn();
    installRouteProgress(r as never, show);
    r.start();
    vi.advanceTimersByTime(PROGRESS_DELAY_MS + 1);
    expect(show).toHaveBeenLastCalledWith(true);
    r.settle();
    expect(show).toHaveBeenLastCalledWith(false);
  });

  it("a failed move hides it too, and so does the stop", () => {
    const r = fakeRouter();
    const show = vi.fn();
    const stop = installRouteProgress(r as never, show);
    r.start();
    vi.advanceTimersByTime(500);
    r.fail();
    expect(show).toHaveBeenLastCalledWith(false);
    r.start();
    stop();
    vi.advanceTimersByTime(500);
    expect(show).toHaveBeenLastCalledWith(false);
  });

  it("a move cancelled by a second press does not hide the bar while the second page still loads", () => {
    const r = fakeRouter();
    const show = vi.fn();
    installRouteProgress(r as never, show);
    const first = { path: "/matrix" };
    const second = { path: "/energy" };
    r.start(first);
    vi.advanceTimersByTime(PROGRESS_DELAY_MS + 1);
    r.start(second); // the second press while /matrix's code loads
    vi.advanceTimersByTime(PROGRESS_DELAY_MS + 1);
    r.settle(first); // /matrix's code arrives: the router ends that move as cancelled
    expect(show).toHaveBeenLastCalledWith(true);
    r.settle(second);
    expect(show).toHaveBeenLastCalledWith(false);
  });
});
