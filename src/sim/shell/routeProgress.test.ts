import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fileBusy, installRouteProgress, PROGRESS_DELAY_MS, waitsForFile } from "./routeProgress";

/** the guarded reload (perf/chunkReload.ts): on its way or not, and who is told when it is called off */
const reload = vi.hoisted(() => ({ coming: false, calledOff: [] as Array<() => void> }));
vi.mock("../perf/chunkReload", () => ({ reloadUnderWay: () => reload.coming, ifCalledOff: (then: () => void) => void (reload.coming && reload.calledOff.push(then)) }));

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
  afterEach(() => {
    vi.useRealTimers();
    Object.assign(reload, { coming: false, calledOff: [] });
  });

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

  it("a page whose files are gone keeps it until the reload that gets them, or until that is called off", () => {
    const r = fakeRouter();
    const show = vi.fn();
    installRouteProgress(r as never, show);
    const page = { path: "/teams" };
    r.start(page);
    reload.coming = true;
    r.fail(); // before the bar has shown at all: it still comes
    vi.advanceTimersByTime(PROGRESS_DELAY_MS + 3_000);
    expect(show.mock.calls).toEqual([[true]]);
    reload.calledOff.forEach((then) => then());
    expect(show).toHaveBeenLastCalledWith(false);
    // a second page is loading by the time it is called off: its bar stays
    r.start(page);
    r.fail();
    r.start({ path: "/today" });
    vi.advanceTimersByTime(PROGRESS_DELAY_MS + 1);
    reload.calledOff.forEach((then) => then());
    expect(show).toHaveBeenLastCalledWith(true);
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

  it("a page that waits for a file of its own shows it after the same wait, once", () => {
    waitsForFile(true);
    vi.advanceTimersByTime(PROGRESS_DELAY_MS - 1);
    expect(fileBusy.value).toBe(false);
    waitsForFile(false);
    vi.advanceTimersByTime(1000);
    expect(fileBusy.value, "it came in time: no flash").toBe(false);
    waitsForFile(true);
    waitsForFile(true);
    vi.advanceTimersByTime(PROGRESS_DELAY_MS);
    expect(fileBusy.value).toBe(true);
    waitsForFile(false);
    vi.advanceTimersByTime(1000);
    expect(fileBusy.value).toBe(false);
  });
});
