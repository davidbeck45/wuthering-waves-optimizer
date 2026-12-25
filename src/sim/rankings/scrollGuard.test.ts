// The guard against Riley's own touch watcher (vendor/wuwa_calc page/cellpick.ts), loaded from his source: a finger
// the browser takes for a scroll picks nothing, a finger held still is still his long press, a tap still his tap.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

type WatchTouch = (e: PointerEvent, cell: Element | null, tap: () => void, long?: () => void) => void;
interface Cellpick {
  watchTouch: WatchTouch;
  HOLD: number;
}
// jsdom has no matchMedia, and his page modules read the pointer's kind once, as they load (page/dom.ts)
globalThis.matchMedia ??= ((query: string) => ({
  matches: false, media: query, onchange: null,
  addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
})) as unknown as typeof matchMedia;
// ...nor the observers his page sets up as it loads (page/layer.ts)
class Unobserved {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}
globalThis.ResizeObserver ??= Unobserved as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver ??= Unobserved as unknown as typeof IntersectionObserver;

/** his module from the pinned submodule; a fresh copy after `vi.resetModules()` */
const load = async (): Promise<Cellpick> => (await import("@skittle/page/cellpick")) as Cellpick;
/** … with all it imports: 3 s on this machine alone, and more than the 5 s a test has when it is busy. So it loads before the tests. */
const LOADS_MS = 30_000;

/** a cell of his log: 142 × 33, the width of a Time column at 130 % text */
function cell(): Element {
  const el = document.createElement("div");
  el.getBoundingClientRect = () => ({ left: 200, top: 400, right: 342, bottom: 433, width: 142, height: 33, x: 200, y: 400, toJSON: () => ({}) });
  return el;
}
const down = (x = 260, y = 416): PointerEvent => ({ clientX: x, clientY: y, pointerType: "touch" }) as PointerEvent;
const send = (type: string, props: Record<string, unknown> = {}): void => {
  const e = new Event(type);
  for (const [k, v] of Object.entries(props)) Object.defineProperty(e, k, { value: v });
  window.dispatchEvent(e);
};
/** the browser took the finger for a scroll: it cancels the pointer (the touch goes on) */
const scrollTaken = (pointerType = "touch"): void => send("pointercancel", { pointerType });
/** the finger, moved a little: still inside the cell it landed on */
const nudge = (x = 262, y = 420): void => send("touchmove", { touches: [{ clientX: x, clientY: y }] });

afterEach(() => {
  vi.useRealTimers();
});

describe("without the guard, his watcher reads a slow scroll as a long press", () => {
  let cellpick: Cellpick;
  beforeAll(async () => void (cellpick = await load()), LOADS_MS);

  it("a finger the browser scrolls with, still inside its cell at half a second, picks the cell", () => {
    const { watchTouch, HOLD } = cellpick;
    vi.useFakeTimers();
    const tap = vi.fn();
    const long = vi.fn();
    watchTouch(down(), cell(), tap, long);
    nudge();
    scrollTaken();
    vi.advanceTimersByTime(HOLD + 1);
    // the copy buttons came up under a scrolling finger (2026-12-07)
    expect(long).toHaveBeenCalledTimes(1);
    send("touchend");
    expect(tap).not.toHaveBeenCalled();
  });
});

describe("with the guard, installed before his page loads as the app does", () => {
  let his: Cellpick;
  let farMoves = 0;
  beforeAll(async () => {
    // his module again, fresh, with the guard ahead of its listeners: the one loaded above keeps no watch of its own
    vi.resetModules();
    const guard = await import("./scrollGuard");
    guard.guardTouchScroll();
    guard.guardTouchScroll(); // a second mount installs nothing more
    window.addEventListener("touchmove", (e) => {
      if ((e as TouchEvent).touches?.[0]?.clientX === -1e7) farMoves++;
    });
    his = await load();
  }, LOADS_MS);

  it("a finger the browser scrolls with picks nothing, and its lift is no tap", () => {
    vi.useFakeTimers();
    const tap = vi.fn();
    const long = vi.fn();
    his.watchTouch(down(), cell(), tap, long);
    nudge();
    farMoves = 0;
    scrollTaken();
    vi.advanceTimersByTime(his.HOLD * 3);
    send("touchend");
    expect(long, "his copy buttons under a scrolling finger").not.toHaveBeenCalled();
    expect(tap).not.toHaveBeenCalled();
    expect(farMoves, "one far move per cancelled touch, though the guard was asked twice").toBe(1);
  });

  it("a finger held still is still his long press", () => {
    vi.useFakeTimers();
    const tap = vi.fn();
    const long = vi.fn();
    his.watchTouch(down(), cell(), tap, long);
    nudge();
    vi.advanceTimersByTime(his.HOLD + 1);
    expect(long).toHaveBeenCalledTimes(1);
    send("touchend");
    expect(tap).not.toHaveBeenCalled();
  });

  it("a quick tap is still his tap", () => {
    vi.useFakeTimers();
    const tap = vi.fn();
    const long = vi.fn();
    his.watchTouch(down(), cell(), tap, long);
    vi.advanceTimersByTime(120);
    send("touchend");
    expect(tap).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(his.HOLD * 2);
    expect(long).not.toHaveBeenCalled();
  });

  it("a mouse or a pen that is cancelled sends no touch", () => {
    farMoves = 0;
    scrollTaken("mouse");
    scrollTaken("pen");
    expect(farMoves).toBe(0);
  });
});
