// Wuthering Tools+ — recover from a stale tab after a deploy (perf track, 2026-10-12).
//
// Most pages, the damage chart and the echo importer now load as separate chunks (see src/sim/README.md, "Bundle
// diet"). A tab opened before a deploy still runs the old index.html, whose chunk names no longer exist, so the next
// lazy import fails. Vite's preload helper announces that as a `vite:preloadError` event on window; reloading once
// picks up the new build (index.html is served no-store). The error is left alone (it surfaces as before) when:
// - a reload already happened in the last minute, so a chunk that is really broken shows its error instead of looping;
// - sessionStorage cannot record the reload (storage blocked), since nothing would then stop that loop. In such a browser
//   perf/appShell.ts puts storage that lasts as long as the page in its place: it takes the note and forgets it with the
//   reload, so `data-wt-storage="blocked"` counts as no storage at all;
// - the browser is offline: the import failed for want of a network, and a reload would only show the offline page;
// - a page holds work that lives only in this tab (`holdReload`): echoes read from screenshots and not added yet.
//
// A chunk a navigation was waiting on goes to that route, not back to the page it left, or the click that found the
// missing chunk is lost (hunt round 1, 2026-11-06). A worker's script goes missing the same way and raises no such
// event: the worker's own `error` is the only sign, so its callers ask for the same guarded reload (`workerWouldNotLoad`,
// `reloadOnce`). A page that holds work a reload would lose says to reload instead (`STALE_TAB_ERROR`).
//
// A reload does not ask for a file the browser holds as "not found". Until batch 36 Vercel let it keep that answer for a
// year (api/gone.ts), so after a rollback, or a build that has the file again, the page stayed dead however often it was
// reloaded, and clearing the site's data to get out of it would have taken the account along. So before it reloads, the
// guard asks for each missing file past the cache, which puts the answer of today in its place.

export const CHUNK_RELOAD_KEY = "wtplus:chunkReloadAt";
const RETRY_WINDOW_MS = 60_000;
/** the reload waits no longer than this for the missing files */
const ASK_AGAIN_MS = 3_000;

/** What a page says when its worker's script is gone and "Try again" can only fail the same way. */
export const STALE_TAB_ERROR = "This tab is older than the site, so the optimizer cannot start here. Reload the page, then run it again.";

interface ReloadHost {
  addEventListener: (type: string, listener: (event: Event) => void) => void;
  sessionStorage?: Pick<Storage, "getItem" | "setItem">;
  navigator?: { onLine?: boolean };
  document?: { documentElement: Pick<Element, "getAttribute"> };
  location: { reload: () => void; assign: (url: string) => void; pathname: string; search: string };
  fetch?: (url: string, init: { cache: "reload" }) => Promise<unknown>;
}

const holds: Array<() => boolean> = [];
/** `busy` says, when asked, whether a reload now would throw away something the player made: then none happens by itself. */
export function holdReload(busy: () => boolean): void {
  holds.push(busy);
}

const missing = new Set<string>();
let watcher: { takeRecords: () => ArrayLike<PerformanceEntry> } | null = null;
function noteMissing(entries: ArrayLike<PerformanceEntry>): void {
  for (const e of Array.from(entries)) if ((e as PerformanceResourceTiming).responseStatus >= 400 && /\/assets\//.test(e.name)) missing.add(e.name);
}
/** Keeps the site's own files that came back as missing. A watcher, not the page's list of requests: that is full after 250. */
export function watchMissingFiles(): void {
  try {
    const observer = new PerformanceObserver((list) => noteMissing(list.getEntries()));
    observer.observe({ type: "resource", buffered: true });
    watcher = observer;
  } catch {
    // a browser that does not say: the reload is all there is
  }
}
/** The missing files, asked for once more past the browser's cache; null when there are none. */
function askAgain(host: ReloadHost): Promise<unknown> | null {
  if (watcher) noteMissing(watcher.takeRecords());
  if (!missing.size || !host.fetch) return null;
  const answers = [...missing].map((url) => host.fetch!(url, { cache: "reload" }));
  return Promise.race([Promise.allSettled(answers), new Promise((resolve) => setTimeout(resolve, ASK_AGAIN_MS))]);
}

let underWay = false;
/** A guarded reload has been asked for and this page is about to go: a failed load on it needs no words. */
export const reloadUnderWay = (): boolean => underWay;

/** The one guarded reload: to `target` when that is another page of this site, else this page again. False when the
 *  guard stands aside (see the top of this file) and the caller's own error has to speak. */
export function reloadOnce(target: string | null = null, host: ReloadHost = window, now: () => number = Date.now): boolean {
  if (host.navigator?.onLine === false || holds.some((busy) => busy())) return false;
  const at = now();
  try {
    const storage = host.sessionStorage;
    if (!storage || host.document?.documentElement.getAttribute("data-wt-storage") === "blocked") return false;
    const last = Number(storage.getItem(CHUNK_RELOAD_KEY)) || 0;
    if (at - last < RETRY_WINDOW_MS) return false;
    storage.setItem(CHUNK_RELOAD_KEY, String(at));
  } catch {
    return false; // storage blocked: no way to guard against a reload loop
  }
  const elsewhere = target !== null && /^\/(?!\/)/.test(target) && target.split("#")[0] !== `${host.location.pathname}${host.location.search}`;
  underWay = true;
  const go = (): void => (elsewhere ? host.location.assign(target) : host.location.reload());
  const asked = askAgain(host);
  if (asked) void asked.then(go);
  else go();
  return true;
}

export function installChunkReload(host: ReloadHost = window, now: () => number = Date.now, pendingRoute: () => string | null = () => null): void {
  host.addEventListener("vite:preloadError", (event) => {
    if (reloadOnce(pendingRoute(), host, now)) event.preventDefault();
  });
}

interface RouteHooks {
  beforeEach: (guard: (to: { fullPath: string }) => void) => unknown;
  afterEach: (hook: () => void) => unknown;
  onError: (hook: () => void) => unknown;
}

/** The route a navigation is on its way to, while one is. A lazy route's chunk fails between these hooks. `afterEach`
 *  does not run for a navigation that throws, so `onError` clears it too. */
export function watchPendingRoute(router: RouteHooks): () => string | null {
  let pending: string | null = null;
  router.beforeEach((to) => {
    pending = to.fullPath;
  });
  const settled = (): void => {
    pending = null;
  };
  router.afterEach(settled);
  router.onError(settled);
  return () => pending;
}

/** A worker whose script would not load fires a bare `error` Event; one that threw while running fires an ErrorEvent
 *  carrying the message. Only the first is a tab older than the site (or a blocked script), and such a worker is dead. */
export function workerWouldNotLoad(event: Event | { message?: string } | null | undefined): boolean {
  return !(event as { message?: string } | null | undefined)?.message;
}

// (workerFailureMessage, the one answer for Ryan's Optimize team's search and loadout count, was retired 2026-11-30 with
// his #749: nothing else called it.)
