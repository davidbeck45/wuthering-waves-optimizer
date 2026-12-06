import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashTarget, installHashLanding, needsLanding } from "./hashLanding";

type Hook = (to: { hash: string }, from: unknown, failure?: unknown) => void;

function fakeRouter() {
  const hooks: Hook[] = [];
  return {
    afterEach: (h: Hook) => {
      hooks.push(h);
      return () => hooks.splice(hooks.indexOf(h), 1);
    },
    move: (hash: string, failure?: unknown) => hooks.forEach((h) => h({ hash }, {}, failure)),
  };
}

describe("hashLanding: a #hash target lands under the fixed header", () => {
  let scrolled: string[];
  beforeEach(() => {
    vi.useFakeTimers();
    scrolled = [];
    document.documentElement.style.setProperty("--nav-h", "60px");
    // jsdom has no scrollIntoView
    (HTMLElement.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.id);
    };
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView;
    document.body.innerHTML = "";
  });

  it("reads the target the way the router does", () => {
    document.body.innerHTML = `<section id="restore-file"></section><p id="a b"></p>`;
    expect(hashTarget(document, "#restore-file")?.id).toBe("restore-file");
    expect(hashTarget(document, "#a%20b")?.id).toBe("a b");
    expect(hashTarget(document, "#")).toBeNull();
    expect(hashTarget(document, "#nope")).toBeNull();
  });

  it("needs a scroll when the top is behind the header, or lower down while the page can still scroll", () => {
    expect(needsLanding(0, 60, 900, 2000)).toBe(true); // the router's jump: top at the window's top, under a 60 px header
    expect(needsLanding(64, 60, 900, 2000)).toBe(false); // already just under the header
    expect(needsLanding(80, 60, 900, 2000)).toBe(false); // its own scroll-margin under the header
    expect(needsLanding(843, 60, 167, 561)).toBe(true); // content arrived above it after the jump (/backups, 412 px)
    expect(needsLanding(700, 60, 561, 561)).toBe(false); // the page's end: it cannot come higher
  });

  it("scrolls the target in after the router's jump, once a lazy page draws it", () => {
    const r = fakeRouter();
    const stop = installHashLanding(r as unknown as Parameters<typeof installHashLanding>[0]);
    r.move("#restore-file");
    vi.advanceTimersByTime(300);
    expect(scrolled).toEqual([]);
    document.body.innerHTML = `<section id="restore-file"></section>`; // jsdom: top 0, behind the 60 px header
    vi.advanceTimersByTime(200);
    expect(scrolled).toEqual(["restore-file"]);
    stop();
  });

  it("stops once the player touches, scrolls or types", () => {
    document.body.innerHTML = `<section id="restore-file"></section>`;
    const r = fakeRouter();
    const stop = installHashLanding(r as unknown as Parameters<typeof installHashLanding>[0]);
    r.move("#restore-file");
    window.dispatchEvent(new Event("touchstart"));
    vi.advanceTimersByTime(3000);
    expect(scrolled).toEqual([]);
    stop();
  });

  it("leaves Back and Forward, a move without a hash and a failed move alone", () => {
    document.body.innerHTML = `<section id="restore-file"></section>`;
    const r = fakeRouter();
    const stop = installHashLanding(r as unknown as Parameters<typeof installHashLanding>[0]);
    window.dispatchEvent(new PopStateEvent("popstate"));
    r.move("#restore-file");
    r.move("");
    r.move("#restore-file", new Error("guard"));
    vi.advanceTimersByTime(3000);
    expect(scrolled).toEqual([]);
    r.move("#restore-file"); // the next push is not Back
    vi.advanceTimersByTime(200);
    expect(scrolled).toEqual(["restore-file"]);
    stop();
  });
});
