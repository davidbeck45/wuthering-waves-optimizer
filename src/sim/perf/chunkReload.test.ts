import { describe, it, expect, vi } from "vitest";
import { CHUNK_ASKED_KEY, CHUNK_RELOAD_KEY, holdReload, installChunkReload, reloadOnce, watchMissingFiles, watchPendingRoute, watchWorkers, workerWouldNotLoad } from "./chunkReload";

function fakeHost() {
  const listeners: Record<string, ((event: Event) => void)[]> = {};
  const store = new Map<string, string>();
  return {
    host: {
      addEventListener: (type: string, listener: (event: Event) => void) => {
        (listeners[type] ??= []).push(listener);
      },
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
      },
      location: { reload: vi.fn(), assign: vi.fn(), pathname: "/inventory", search: "" },
    },
    fire: () => {
      const event = new Event("vite:preloadError", { cancelable: true });
      for (const listener of listeners["vite:preloadError"] ?? []) listener(event);
      return event;
    },
    store,
  };
}

describe("installChunkReload", () => {
  it("reloads once on a failed chunk import and swallows the error", () => {
    const { host, fire, store } = fakeHost();
    installChunkReload(host, () => 1_000_000);
    const event = fire();
    expect(host.location.reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    expect(store.get(CHUNK_RELOAD_KEY)).toBe("1000000");
  });

  it("does not loop: a second failure within a minute surfaces normally", () => {
    const { host, fire, store } = fakeHost();
    store.set(CHUNK_RELOAD_KEY, String(1_000_000));
    installChunkReload(host, () => 1_030_000);
    const event = fire();
    expect(host.location.reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("reloads again once the minute has passed", () => {
    const { host, fire, store } = fakeHost();
    store.set(CHUNK_RELOAD_KEY, String(1_000_000));
    installChunkReload(host, () => 1_061_000);
    fire();
    expect(host.location.reload).toHaveBeenCalledTimes(1);
  });

  it("leaves the error alone offline: a reload would only show the browser's offline page", () => {
    const { host, fire, store } = fakeHost();
    installChunkReload({ ...host, navigator: { onLine: false } }, () => 1_000_000);
    const event = fire();
    expect(host.location.reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(store.has(CHUNK_RELOAD_KEY)).toBe(false);
  });

  it("does not reload when sessionStorage is blocked (nothing could stop a reload loop)", () => {
    const { host, fire } = fakeHost();
    const blocked = {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    };
    installChunkReload({ ...host, sessionStorage: blocked }, () => 1_000_000);
    expect(fire().defaultPrevented).toBe(false);
    installChunkReload({ ...host, sessionStorage: undefined }, () => 1_000_000);
    expect(fire().defaultPrevented).toBe(false);
    expect(host.location.reload).not.toHaveBeenCalled();
  });
});

describe("a file the browser holds as missing", () => {
  const URL_GONE = "https://site.test/assets/TeamsView-Ab12cd34.js";
  let queue: Array<{ name: string; responseStatus?: number }> = [];
  class Observer {
    observe = vi.fn();
    takeRecords = (): typeof queue => queue.splice(0);
  }

  it("is asked for past the cache before the reload, which would only get the kept answer again; nothing else is", async () => {
    vi.stubGlobal("PerformanceObserver", Observer);
    watchMissingFiles();
    queue = [
      { name: "https://site.test/assets/index-Ab12cd34.js", responseStatus: 200 },
      { name: "https://site.test/assets/old-browser.js" },
      { name: "https://elsewhere.test/pic.png", responseStatus: 404 },
      { name: URL_GONE, responseStatus: 404 },
    ];
    const { host, fire } = fakeHost();
    let answer = (_: unknown): void => undefined;
    const fetch = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    installChunkReload({ ...host, fetch }, () => 1_000_000);
    expect(fire().defaultPrevented).toBe(true);
    expect(fetch.mock.calls).toEqual([[URL_GONE, { cache: "reload" }]]);
    expect(host.location.reload).not.toHaveBeenCalled();
    answer({ ok: true });
    await vi.waitFor(() => expect(host.location.reload).toHaveBeenCalledTimes(1));
  });

  /** the page's head as Vite leaves it: every file of the lazy page, asked for before the first of them fails */
  const head = (...names: string[]) => ({
    documentElement: document.createElement("html"),
    querySelectorAll: () => names.map((n) => ({ href: `https://site.test/assets/${n}` })),
  });
  const good = { ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) };

  it("asks for every file the page wanted ahead and has not got, not only for the one known to be missing", async () => {
    // the first lost file is reported while the others are on their way: with that one alone mended, the page stayed dead
    vi.stubGlobal("PerformanceObserver", Observer);
    watchMissingFiles();
    queue = [
      { name: "https://site.test/assets/view-1.css", responseStatus: 404 },
      { name: "https://site.test/assets/vendor-1.js", responseStatus: 200 },
    ];
    const { host, store } = fakeHost();
    const fetch = vi.fn((_: string) => Promise.resolve(good));
    reloadOnce("/teams", { ...host, fetch, document: head("view-1.css", "vendor-1.js", "view-1.js", "shared-1.js") }, () => 1_000_000);
    await vi.waitFor(() => expect(host.location.assign).toHaveBeenCalledWith("/teams"));
    const asked = fetch.mock.calls.map(([url]) => url.replace(/.*assets./, ""));
    expect(asked).toEqual(expect.arrayContaining(["view-1.css", "view-1.js", "shared-1.js"]));
    expect(asked).not.toContain("vendor-1.js");
    expect(JSON.parse(store.get(CHUNK_ASKED_KEY)!)).toContain("https://site.test/assets/shared-1.js");
  });

  it("the next page within the minute is mended too, once, when its own files are there now", async () => {
    vi.resetModules(); // a page loaded afresh: no reload of its own is on its way
    const page2 = await import("./chunkReload");
    vi.stubGlobal("PerformanceObserver", Observer);
    page2.watchMissingFiles();
    const gone = "https://site.test/assets/second-1.js";
    const page = (answer: unknown) => {
      const at = fakeHost();
      at.store.set(CHUNK_RELOAD_KEY, String(1_000_000));
      at.store.set(CHUNK_ASKED_KEY, JSON.stringify(["https://site.test/assets/view-1.js"]));
      const fetch = vi.fn((_: string) => Promise.resolve(answer));
      return { ...at, fetch, press: () => page2.reloadOnce(null, { ...at.host, fetch, document: head("second-1.js") }, () => 1_020_000) };
    };
    // still missing: the page's own error stays, and nothing reloads
    queue = [{ name: gone, responseStatus: 404 }];
    const still = page({ ok: false });
    expect(still.press()).toBe(false);
    await vi.waitFor(() => expect(still.fetch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(still.host.location.reload).not.toHaveBeenCalled();
    // there now: one more reload
    const back = page(good);
    expect(back.press()).toBe(false);
    await vi.waitFor(() => expect(back.host.location.reload).toHaveBeenCalledTimes(1));
    expect(JSON.parse(back.store.get(CHUNK_ASKED_KEY)!)).toEqual(expect.arrayContaining([gone, "https://site.test/assets/view-1.js"]));
    // the same files again: asked for already, so this one is broken for another reason and its error stays
    vi.resetModules();
    const page3 = await import("./chunkReload");
    page3.watchMissingFiles();
    queue = [{ name: gone, responseStatus: 404 }];
    const fetch = vi.fn(() => Promise.resolve(good));
    page3.reloadOnce(null, { ...back.host, fetch, document: head("second-1.js") }, () => 1_030_000);
    await new Promise((r) => setTimeout(r, 300));
    expect(fetch).not.toHaveBeenCalled();
    expect(back.host.location.reload).toHaveBeenCalledTimes(1);
  });

  it("holds the reload back three seconds at most, and a failed answer not at all", async () => {
    vi.useFakeTimers();
    const slow = fakeHost();
    expect(reloadOnce("/teams", { ...slow.host, fetch: () => new Promise(() => undefined) }, () => 1_000_000)).toBe(true);
    await vi.advanceTimersByTimeAsync(2_900);
    expect(slow.host.location.assign).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(slow.host.location.assign).toHaveBeenCalledWith("/teams");
    const offline = fakeHost();
    reloadOnce(null, { ...offline.host, fetch: () => Promise.reject(new TypeError("Failed to fetch")) }, () => 1_000_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(offline.host.location.reload).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("a browser that keeps no such list reloads as before", () => {
    vi.stubGlobal("PerformanceObserver", undefined);
    expect(() => watchMissingFiles()).not.toThrow();
    vi.unstubAllGlobals();
  });
});

describe("a worker whose script would not load", () => {
  class FakeWorker {
    listeners: Array<(event: Event) => void> = [];
    script: string | URL;
    constructor(script: string | URL) {
      this.script = script;
    }
    addEventListener(_: string, listener: (event: Event) => void): void {
      this.listeners.push(listener);
    }
    fail(event: Event): void {
      for (const l of this.listeners) l(event);
    }
  }
  const start = (script: string) => {
    const fetch = vi.fn((_: string, __: unknown) => Promise.resolve({ ok: true }));
    const scope = { Worker: FakeWorker as unknown as typeof Worker, fetch };
    watchWorkers(scope);
    return { fetch, worker: new scope.Worker(script) as unknown as FakeWorker };
  };

  it("is asked for past the cache at once: it is in no list the page can read, and a reload got the kept answer again", async () => {
    const { fetch, worker } = start("/assets/processor.worker-Ab12.js");
    worker.fail(new Event("error"));
    const url = `${location.origin}/assets/processor.worker-Ab12.js`;
    expect(fetch.mock.calls).toEqual([[url, { cache: "reload" }]]);
    // and the reload its owner asks for waits for it
    const { host } = fakeHost();
    const again = vi.fn((_: string) => Promise.resolve({ ok: true }));
    reloadOnce("/?screen=optimizer", { ...host, fetch: again }, () => 1_000_000);
    expect(again.mock.calls.map(([u]) => u)).toContain(url);
    await vi.waitFor(() => expect(host.location.assign).toHaveBeenCalledWith("/?screen=optimizer"));
  });

  it("one that threw while running, or is not the site's file, is left alone", () => {
    const threw = start("/assets/solver.worker-Ab12.js");
    threw.worker.fail(new ErrorEvent("error", { message: "x is not a function" }));
    expect(threw.fetch).not.toHaveBeenCalled();
    const other = start("blob:https://site.test/1");
    other.worker.fail(new Event("error"));
    expect(other.fetch).not.toHaveBeenCalled();
  });
});

describe("a route the failed chunk was for", () => {
  it("goes there rather than back to the page it left: a reload dropped the click that caused it", () => {
    const { host, fire } = fakeHost();
    installChunkReload(host, () => 1_000_000, () => "/my-rankings?tab=2#row");
    const event = fire();
    expect(host.location.assign).toHaveBeenCalledWith("/my-rankings?tab=2#row");
    expect(host.location.reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it("reloads when no navigation is under way: a chunk a page asked for, the page stays", () => {
    const { host, fire } = fakeHost();
    installChunkReload(host, () => 1_000_000, () => null);
    fire();
    expect(host.location.reload).toHaveBeenCalledTimes(1);
    expect(host.location.assign).not.toHaveBeenCalled();
  });

  it("reloads when the route is this very address: assigning a URL with a hash to itself would not load anything", () => {
    const { host, fire } = fakeHost();
    installChunkReload(host, () => 1_000_000, () => "/inventory#list");
    fire();
    expect(host.location.reload).toHaveBeenCalledTimes(1);
    expect(host.location.assign).not.toHaveBeenCalled();
  });

  it("never leaves the site: a protocol-relative path is not a route", () => {
    const { host, fire } = fakeHost();
    installChunkReload(host, () => 1_000_000, () => "//elsewhere.example/x");
    fire();
    expect(host.location.assign).not.toHaveBeenCalled();
    expect(host.location.reload).toHaveBeenCalledTimes(1);
  });

  it("the guard still holds on the way to a route", () => {
    const { host, fire, store } = fakeHost();
    store.set(CHUNK_RELOAD_KEY, String(1_000_000));
    installChunkReload(host, () => 1_030_000, () => "/my-rankings");
    const event = fire();
    expect(host.location.assign).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});

describe("watchPendingRoute", () => {
  function fakeRouter() {
    const hooks: { before?: (to: { fullPath: string }) => void; after?: () => void; error?: () => void } = {};
    return {
      hooks,
      router: {
        beforeEach: (fn: (to: { fullPath: string }) => void) => void (hooks.before = fn),
        afterEach: (fn: () => void) => void (hooks.after = fn),
        onError: (fn: () => void) => void (hooks.error = fn),
      },
    };
  }

  it("names the route only while a navigation is under way", () => {
    const { router, hooks } = fakeRouter();
    const pending = watchPendingRoute(router);
    expect(pending()).toBeNull();
    hooks.before!({ fullPath: "/account" });
    expect(pending()).toBe("/account");
    hooks.after!();
    expect(pending()).toBeNull();
  });

  it("forgets a navigation that threw: afterEach never runs for one, and a later chunk must not go there", () => {
    const { router, hooks } = fakeRouter();
    const pending = watchPendingRoute(router);
    hooks.before!({ fullPath: "/account" });
    hooks.error!();
    expect(pending()).toBeNull();
  });
});

describe("reloadOnce", () => {
  it("says whether a reload is on its way, so the caller knows to show its own message", () => {
    const { host, store } = fakeHost();
    expect(reloadOnce(null, host, () => 1_000_000)).toBe(true);
    expect(host.location.reload).toHaveBeenCalledTimes(1);
    expect(store.get(CHUNK_RELOAD_KEY)).toBe("1000000");
    expect(reloadOnce(null, host, () => 1_030_000)).toBe(false);
    expect(host.location.reload).toHaveBeenCalledTimes(1);
  });

  it("goes to the target it is given: a plain reload lands a calculator tab back on Character", () => {
    const { host } = fakeHost();
    expect(reloadOnce("/?screen=optimizer", host, () => 1_000_000)).toBe(true);
    expect(host.location.assign).toHaveBeenCalledWith("/?screen=optimizer");
  });

  it("stands aside offline and with storage blocked", () => {
    const { host } = fakeHost();
    expect(reloadOnce(null, { ...host, navigator: { onLine: false } }, () => 1_000_000)).toBe(false);
    expect(reloadOnce(null, { ...host, sessionStorage: undefined }, () => 1_000_000)).toBe(false);
    expect(host.location.reload).not.toHaveBeenCalled();
  });

  it("stands aside when the storage only lasts as long as the page: a reload would forget it happened and reload again", () => {
    const { host, store } = fakeHost();
    const root = document.createElement("html");
    root.setAttribute("data-wt-storage", "blocked");
    expect(reloadOnce(null, { ...host, document: { documentElement: root } }, () => 1_000_000)).toBe(false);
    expect(host.location.reload).not.toHaveBeenCalled();
    expect(store.has(CHUNK_RELOAD_KEY)).toBe(false);
  });

  it("stands aside while a page holds something only this tab has, and only then", () => {
    let unsaved = true;
    holdReload(() => unsaved);
    const { host, store } = fakeHost();
    expect(reloadOnce(null, host, () => 1_000_000)).toBe(false);
    expect(store.has(CHUNK_RELOAD_KEY)).toBe(false);
    unsaved = false;
    expect(reloadOnce(null, host, () => 1_000_000)).toBe(true);
    expect(host.location.reload).toHaveBeenCalledTimes(1);
  });
});

describe("workerWouldNotLoad", () => {
  it("tells a script that never loaded from one that threw: only the second carries a message", () => {
    expect(workerWouldNotLoad(new Event("error"))).toBe(true);
    expect(workerWouldNotLoad({})).toBe(true);
    expect(workerWouldNotLoad(null)).toBe(true);
    expect(workerWouldNotLoad({ message: "Uncaught TypeError: x is not a function" })).toBe(false);
  });
});
