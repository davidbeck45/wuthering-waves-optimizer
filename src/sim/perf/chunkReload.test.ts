import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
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
  it("reloads once on a failed chunk import, which fails all the same: a cancelled event would hand out nothing in the file's place", () => {
    const { host, fire, store } = fakeHost();
    installChunkReload(host, () => 1_000_000);
    const event = fire();
    expect(host.location.reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(false);
    expect(store.get(CHUNK_RELOAD_KEY)).toBe("1000000");
  });

  it("does not loop: a second failure within a minute surfaces normally", () => {
    const { host, fire, store } = fakeHost();
    store.set(CHUNK_RELOAD_KEY, String(1_000_000));
    installChunkReload(host, () => 1_030_000);
    fire();
    expect(host.location.reload).not.toHaveBeenCalled();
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
    fire();
    expect(host.location.reload).not.toHaveBeenCalled();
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
    fire();
    installChunkReload({ ...host, sessionStorage: undefined }, () => 1_000_000);
    fire();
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
    fire();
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

  it("holds the reload back three seconds at most, and an answer of any kind not at all", async () => {
    vi.useFakeTimers();
    const slow = fakeHost();
    expect(reloadOnce("/teams", { ...slow.host, fetch: () => new Promise(() => undefined) }, () => 1_000_000)).toBe(true);
    await vi.advanceTimersByTimeAsync(2_900);
    expect(slow.host.location.assign).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(slow.host.location.assign).toHaveBeenCalledWith("/teams");
    const still = fakeHost();
    reloadOnce(null, { ...still.host, fetch: () => Promise.resolve({ ok: false }) }, () => 1_000_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(still.host.location.reload).toHaveBeenCalledTimes(1);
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

  it("one question for a whole pool: eight solvers asked for the same file nine times", async () => {
    const fetch = vi.fn((_: string, __: unknown) => Promise.resolve({ ok: true }));
    const scope = { Worker: FakeWorker as unknown as typeof Worker, fetch };
    watchWorkers(scope);
    const pool = Array.from({ length: 8 }, () => new scope.Worker("/assets/solver.worker-Cd34.js") as unknown as FakeWorker);
    for (const w of pool) w.fail(new Event("error"));
    expect(fetch).toHaveBeenCalledTimes(1);
    // a later try that fails again asks again
    await new Promise((r) => setTimeout(r, 0));
    pool[0].fail(new Event("error"));
    expect(fetch).toHaveBeenCalledTimes(2);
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

describe("a page still in the player's hands while its files are asked for", () => {
  const lost = "https://site.test/assets/TeamsView-1.js";
  let guard: typeof import("./chunkReload");
  let said: ReturnType<typeof vi.fn<() => void>>;
  let toPage: (path: string, from?: string) => void;
  let toward: (fullPath: string) => void;
  beforeEach(async () => {
    vi.resetModules(); // a page loaded afresh
    guard = await import("./chunkReload");
    vi.stubGlobal("PerformanceObserver", undefined);
    vi.useFakeTimers();
    said = vi.fn<() => void>();
    let after: (to?: { path: string }, from?: { path: string }, failure?: unknown) => void = () => undefined;
    guard.watchPendingRoute({ beforeEach: (fn) => void (toward = (fullPath) => fn({ fullPath })), afterEach: (fn) => void (after = fn), onError: () => undefined });
    toPage = (path, from = "/privacy") => after({ path }, { path: from });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  /** the page's one lost file, answered as `fetch` says; whoever asked for it keeps quiet until the reload is called off */
  const press = (fetch: () => Promise<unknown>, target: string | null = "/teams", at = 1_000_000, before?: number) => {
    const { host, store } = fakeHost();
    if (before !== undefined) store.set(guard.CHUNK_RELOAD_KEY, String(before));
    const head = { documentElement: document.createElement("html"), querySelectorAll: () => [{ href: lost }] };
    const page = { ...host, fetch, document: head as typeof head & { activeElement?: unknown } };
    const coming = guard.reloadOnce(target, page, () => at);
    guard.ifCalledOff(said);
    return { page, store, coming };
  };
  const in2s = (answer: unknown = { ok: true }) => () => new Promise((resolve) => setTimeout(() => resolve(answer), 2_000));

  it("keeps what is on the screen when the network refuses every question, says so, and lets the next press try again", async () => {
    const { page, store, coming } = press(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(coming).toBe(true);
    expect(guard.reloadUnderWay()).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(page.location.assign, "it would put the browser's error page over the page being read").not.toHaveBeenCalled();
    expect(said).toHaveBeenCalledTimes(1);
    expect(guard.reloadUnderWay()).toBe(false);
    expect(store.get(guard.CHUNK_RELOAD_KEY), "none happened").toBe("0");
  });

  it("does not take back a page the player opened meanwhile", async () => {
    const { page, store } = press(in2s(), "/teams", 1_000_000, 500_000);
    await vi.advanceTimersByTimeAsync(700);
    toPage("/today");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(page.location.assign).not.toHaveBeenCalled();
    expect(said).toHaveBeenCalledTimes(1);
    expect(store.get(guard.CHUNK_RELOAD_KEY)).toBe("500000");
  });

  it("a tab or a filter pressed meanwhile is no other page: the reload comes", async () => {
    const { page } = press(in2s(), null);
    toPage("/privacy", "/privacy");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(page.location.reload).toHaveBeenCalledTimes(1);
  });

  it("does not throw away work begun meanwhile", async () => {
    let busy = false;
    guard.holdReload(() => busy);
    const { page } = press(in2s());
    busy = true;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(page.location.assign).not.toHaveBeenCalled();
    expect(said).toHaveBeenCalledTimes(1);
  });

  it("speaks again after Stay on \"Leave site?\": five seconds later the page is still there", async () => {
    const hold = (event: Event): void => event.preventDefault(); // echoes of a scan not added yet
    window.addEventListener("beforeunload", hold);
    const { page } = press(in2s());
    page.location.assign.mockImplementation(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
    await vi.advanceTimersByTimeAsync(2_000);
    window.removeEventListener("beforeunload", hold);
    expect(page.location.assign).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(4_900);
    expect(said).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(said).toHaveBeenCalledTimes(1);
    expect(guard.reloadUnderWay()).toBe(false);
  });

  it("gives a slow new page its time when nobody was asked: it was called lost while it was on its way", async () => {
    const { page } = press(in2s());
    page.location.assign.mockImplementation(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
    await vi.advanceTimersByTimeAsync(2_000 + 30_000);
    expect(said).not.toHaveBeenCalled();
    expect(guard.reloadUnderWay()).toBe(true);
    await vi.advanceTimersByTimeAsync(5_100);
    expect(said).toHaveBeenCalledTimes(1);
  });

  it("goes to the page pressed last, whether it is still loading or its files were missing too", async () => {
    const still = press(in2s(), "/teams");
    toward("/today");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(still.page.location.assign.mock.calls).toEqual([["/today"]]);
    window.dispatchEvent(new Event("pagehide"));
    toPage("/today");
    const both = press(in2s(), "/teams");
    guard.reloadOnce("/today", both.page, () => 1_000_400);
    guard.reloadOnce(null, both.page, () => 1_000_500); // a panel's file as well: no page of its own
    await vi.advanceTimersByTimeAsync(2_000);
    expect(both.page.location.assign.mock.calls).toEqual([["/today"]]);
  });

  describe("a stylesheet that did not come", () => {
    const styles = (name = "TeamsView-1") => {
      const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `https://site.test/assets/${name}.css` });
      document.head.append(link);
      return link;
    };
    const now = () => document.head.querySelector<HTMLLinkElement>('link[href*="TeamsView-1"]')!;
    beforeEach(() => guard.watchMissingFiles());
    afterEach(() => document.head.replaceChildren());

    it("is asked for once more in its own place before the page is, and the page waits for it", async () => {
      const [before, dead, after] = [styles("a"), styles(), styles("z")];
      expect(guard.fetchLostStyles(), "nothing is missing: no wait").toBeUndefined();
      dead.dispatchEvent(new Event("error"));
      const load = vi.fn(() => Promise.resolve("the page"));
      const page = guard.dressed(load);
      expect([...document.head.children]).toEqual([before, now(), after]);
      expect(now()).not.toBe(dead);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(load).not.toHaveBeenCalled();
      now().dispatchEvent(new Event("load"));
      expect(await page).toBe("the page");
      expect(guard.fetchLostStyles()).toBeUndefined();
    });

    it("is waited for three seconds at most, and asked for again at the next press when it failed again", async () => {
      styles().dispatchEvent(new Event("error"));
      const first = guard.fetchLostStyles();
      expect(guard.fetchLostStyles(), "one question at a time").toBe(first);
      now().dispatchEvent(new Event("error"));
      await first;
      const second = now();
      const slow = vi.fn();
      void guard.fetchLostStyles()!.then(slow);
      expect(now()).not.toBe(second);
      await vi.advanceTimersByTimeAsync(2_900);
      expect(slow).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(slow).toHaveBeenCalled();
    });

    it("a page pressed twice that opened without it is loaded anew all the same: nothing is taken back", async () => {
      const { page } = press(in2s(), "/teams");
      styles().dispatchEvent(new Event("error"));
      toPage("/teams");
      page.location.pathname = "/teams";
      await vi.advanceTimersByTimeAsync(2_000);
      expect(page.location.reload).toHaveBeenCalledTimes(1);
      expect(said).not.toHaveBeenCalled();
    });

    it("… and one that opened whole at the second press stays", async () => {
      const { page } = press(in2s(), "/teams");
      toPage("/teams");
      page.location.pathname = "/teams";
      await vi.advanceTimersByTimeAsync(2_000);
      expect(page.location.reload).not.toHaveBeenCalled();
      expect(said).toHaveBeenCalledTimes(1);
    });
  });

  it("says nothing on a page that did go and is brought back by Back", async () => {
    press(in2s());
    await vi.advanceTimersByTimeAsync(2_000);
    window.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(6_000);
    expect(said).not.toHaveBeenCalled();
  });

  it("goes to the page Back asked for: the router has put the old address back by the time the files are here", async () => {
    const { page } = press(in2s(), "/teams");
    page.location.pathname = "/teams"; // Back changes the address first
    await vi.advanceTimersByTimeAsync(500);
    page.location.pathname = "/privacy";
    await vi.advanceTimersByTimeAsync(2_000);
    expect(page.location.assign).toHaveBeenCalledWith("/teams");
    expect(page.location.reload).not.toHaveBeenCalled();
  });

  describe("the second try within the minute", () => {
    class Observer {
      observe = vi.fn();
      takeRecords = () => [{ name: lost, responseStatus: 404 }];
    }
    /** @param field what the caret stands in */
    const second = async (field?: { type: string; value: string }) => {
      vi.stubGlobal("PerformanceObserver", Observer);
      guard.watchMissingFiles();
      const fetch = vi.fn(in2s());
      const { page, coming } = press(fetch, null, 1_030_000, 1_000_000);
      page.document.activeElement = field;
      guard.reloadOnce(null, page, () => 1_030_000); // and once more, as each worker of a pool does
      expect(coming).toBe(false);
      await vi.advanceTimersByTimeAsync(2_500);
      expect(fetch, "one question per file").toHaveBeenCalledTimes(1);
      return page.location.reload;
    };
    it("comes when the file is there again", async () => expect(await second()).toHaveBeenCalledTimes(1));
    it("comes over an empty search box", async () => expect(await second({ type: "search", value: "" })).toHaveBeenCalledTimes(1));
    it("stands aside while the player types", async () => expect(await second({ type: "text", value: "wt1_a" })).not.toHaveBeenCalled());
    it("a ticked box is no text", async () => expect(await second({ type: "checkbox", value: "on" })).toHaveBeenCalledTimes(1));
  });
});

describe("a route the failed chunk was for", () => {
  it("goes there rather than back to the page it left: a reload dropped the click that caused it", () => {
    const { host, fire } = fakeHost();
    installChunkReload(host, () => 1_000_000, () => "/my-rankings?tab=2#row");
    fire();
    expect(host.location.assign).toHaveBeenCalledWith("/my-rankings?tab=2#row");
    expect(host.location.reload).not.toHaveBeenCalled();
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
    fire();
    expect(host.location.assign).not.toHaveBeenCalled();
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
