import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installRouteFocus, pageHeading } from "./routeFocus";

type Hook = (to: { path: string }, from: { path: string; matched: unknown[] }, failure?: unknown) => void;

function fakeRouter() {
  const hooks: Hook[] = [];
  return {
    afterEach: (h: Hook) => {
      hooks.push(h);
      return () => hooks.splice(hooks.indexOf(h), 1);
    },
    move: (to: string, from: string, first = false, failure?: unknown) => hooks.forEach((h) => h({ path: to }, { path: from, matched: first ? [] : [{}] }, failure)),
  };
}

/** jsdom lays nothing out: an element with a `data-visible` attribute has a box */
function visibleBoxes(): void {
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (this: HTMLElement) {
    return (this.hasAttribute("data-visible") ? [{}] : []) as unknown as DOMRectList;
  });
}

describe("routeFocus: a move to another page focuses its heading and says its name", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    visibleBoxes();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("finds the first visible h1 in the content box", () => {
    document.body.innerHTML = `<h1 data-visible>Outside</h1><div data-wt-main><h1>Hidden</h1><h1 data-visible id="t">Shown</h1></div>`;
    expect(pageHeading(document)?.id).toBe("t");
  });

  it("focuses the heading once a lazy page renders it, and says the page's name", () => {
    const router = fakeRouter();
    const say = vi.fn();
    installRouteFocus(router as never, { title: (p) => (p === "/today" ? "Today" : null), say });
    document.body.innerHTML = `<div data-wt-main></div>`;
    router.move("/today", "/account");
    vi.advanceTimersByTime(300);
    expect(say).not.toHaveBeenCalled();
    document.querySelector("[data-wt-main]")!.innerHTML = `<h1 data-visible id="h">Today</h1>`;
    vi.advanceTimersByTime(150);
    expect(document.activeElement?.id).toBe("h");
    expect(document.getElementById("h")!.getAttribute("tabindex")).toBe("-1");
    expect(say).toHaveBeenCalledWith("Today");
  });

  it("leaves the first page, a query change and a stopped move alone", () => {
    const router = fakeRouter();
    const say = vi.fn();
    installRouteFocus(router as never, { title: () => "X", say });
    document.body.innerHTML = `<div data-wt-main><h1 data-visible id="h">X</h1></div>`;
    router.move("/today", "/", true);
    router.move("/today", "/today");
    router.move("/weapons", "/today", false, new Error("stopped"));
    vi.advanceTimersByTime(3000);
    expect(say).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);
  });

  it("keeps focus a page placed itself, and focus inside the Ask panel; still says the name", () => {
    const router = fakeRouter();
    const say = vi.fn();
    installRouteFocus(router as never, { title: () => "Rankings", say });
    document.body.innerHTML = `<div data-wt-main><h1 data-visible id="h">Rankings</h1><input id="q" /></div><section data-test-ai-panel><a id="a" href="#">x</a></section>`;
    router.move("/rankings", "/account");
    document.getElementById("q")!.focus();
    vi.advanceTimersByTime(100);
    expect(document.activeElement?.id).toBe("q");

    document.getElementById("a")!.focus();
    router.move("/today", "/rankings");
    vi.advanceTimersByTime(100);
    expect(document.activeElement?.id).toBe("a");
    expect(say).toHaveBeenCalledTimes(2);
  });

  it("a page with no heading is still named, from the title list, and nothing is focused", () => {
    const router = fakeRouter();
    const say = vi.fn();
    installRouteFocus(router as never, { title: () => "Weapons", say, waitMs: 500 });
    document.body.innerHTML = `<div data-wt-main><p>no heading</p></div>`;
    router.move("/weapons", "/account");
    vi.advanceTimersByTime(1000);
    expect(say).toHaveBeenCalledWith("Weapons");
    expect(document.activeElement).toBe(document.body);
  });

  it("keeps focus the player moved into the chrome while the page loaded (a focus dropdown would close)", () => {
    const router = fakeRouter();
    const say = vi.fn();
    installRouteFocus(router as never, { title: () => "Today", say });
    document.body.innerHTML = `<nav><div class="dropdown"><div tabindex="0" id="more">More</div></div></nav><div data-wt-main></div>`;
    router.move("/today", "/account");
    document.getElementById("more")!.focus();
    document.querySelector("[data-wt-main]")!.innerHTML = `<h1 data-visible>Today</h1>`;
    vi.advanceTimersByTime(300);
    expect(document.activeElement?.id).toBe("more");
  });
});
