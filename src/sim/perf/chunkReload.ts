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
// guard asks for the page's missing files past the cache, which puts the answer of today in its place. Which files:
// - what the browser noted as refused (`watchMissingFiles`), and every file the page asked for ahead and has no good
//   answer for yet. Vite reports the first lost file while most of a page's thirty are still on their way: asking for the
//   known ones alone left Teams dead in four tries of four (2026-12-24, last/upgrade2.md);
// - a worker's script, which is in no list a page can read: `watchWorkers` notes it and asks for it at once, so that
//   the next try gets it, also where the page keeps its work and does not reload.
// The next page pressed within the minute may be held as missing too. It shows its error, and is reloaded once more when
// files that nobody asked for since that reload were refused and all of them are there now: each such reload needs a new
// file, so it ends by itself.

export const CHUNK_RELOAD_KEY = "wtplus:chunkReloadAt";
/** the files asked for past the cache since that reload (sessionStorage, a JSON list) */
export const CHUNK_ASKED_KEY = "wtplus:chunkAsked";
const RETRY_WINDOW_MS = 60_000;
/** the reload waits no longer than this for the missing files */
const ASK_AGAIN_MS = 3_000;
/** what the browser holds as missing is refused at once: by then the watcher has it all */
const REFUSED_BY_MS = 200;

/** What a page says when its worker's script is gone and "Try again" can only fail the same way. */
export const STALE_TAB_ERROR = "This tab is older than the site, so the optimizer cannot start here. Reload the page, then run it again.";

interface ReloadHost {
  addEventListener: (type: string, listener: (event: Event) => void) => void;
  sessionStorage?: Pick<Storage, "getItem" | "setItem">;
  navigator?: { onLine?: boolean };
  document?: { documentElement: Pick<Element, "getAttribute">; querySelectorAll?: (selector: string) => Iterable<unknown> };
  location: { reload: () => void; assign: (url: string) => void; pathname: string; search: string };
  fetch?: (url: string, init: { cache: "reload" }) => Promise<{ ok?: boolean; arrayBuffer?: () => Promise<unknown> } | unknown>;
}

const holds: Array<() => boolean> = [];
/** `busy` says, when asked, whether a reload now would throw away something the player made: then none happens by itself. */
export function holdReload(busy: () => boolean): void {
  holds.push(busy);
}

/** the site's own files that came back as missing, and those that came */
const missing = new Set<string>();
const arrived = new Set<string>();
const ours = (url: string): boolean => /\/assets\//.test(url);
let watcher: { takeRecords: () => ArrayLike<PerformanceEntry> } | null = null;
function noteFiles(entries: ArrayLike<PerformanceEntry>): void {
  for (const { name, responseStatus } of Array.from(entries) as PerformanceResourceTiming[]) {
    if (!ours(name) || !(responseStatus > 0)) continue; // a browser that does not say, or no answer at all
    (responseStatus >= 400 ? missing : arrived).add(name);
    if (responseStatus < 400) missing.delete(name);
  }
}
/** Keeps which of the site's own files came and which did not. A watcher, not the page's list of requests: that is full after 250. */
export function watchMissingFiles(): void {
  try {
    const observer = new PerformanceObserver((list) => noteFiles(list.getEntries()));
    observer.observe({ type: "resource", buffered: true });
    watcher = observer;
  } catch {
    // a browser that does not say: the files the page asked for ahead are all there is to go by
  }
}

/** A worker whose script would not load says so itself: noted, and asked for past the cache at once. The listener is the
 *  worker's first, so whoever started it finds the file noted. */
export function watchWorkers(scope: { Worker?: typeof Worker; fetch?: ReloadHost["fetch"] } = window as never): void {
  const Native = scope.Worker;
  if (!Native) return;
  scope.Worker = class extends Native {
    constructor(script: string | URL, options?: WorkerOptions) {
      super(script, options);
      this.addEventListener("error", (event) => {
        const url = new URL(script, document.baseURI).href;
        if (!workerWouldNotLoad(event) || !ours(url)) return;
        missing.add(url);
        scope.fetch?.(url, { cache: "reload" }).catch(() => undefined);
      });
    }
  };
}

/** The files this page wanted and did not get, or not yet. Vite puts all of a page's files into the head before the first can fail. */
function lostFiles(host: ReloadHost): string[] {
  if (watcher) noteFiles(watcher.takeRecords());
  const ahead = [...(host.document?.querySelectorAll?.('link[rel="modulepreload"], link[rel="stylesheet"]') ?? [])].map((link) => (link as HTMLLinkElement).href);
  return [...new Set([...missing, ...ahead.filter((url) => ours(url) && !arrived.has(url))])];
}

/** `files` once more past the browser's cache, for three seconds at most: what each answered in that time. */
async function askAgain(files: readonly string[], host: ReloadHost): Promise<Map<string, boolean>> {
  const answers = new Map<string, boolean>();
  const asked = files.map(async (url) => {
    const answer = (await host.fetch!(url, { cache: "reload" })) as { ok?: boolean; arrayBuffer?: () => Promise<unknown> } | null | undefined;
    answers.set(url, answer?.ok !== false);
    await answer?.arrayBuffer?.(); // to the end, so that the page finds the whole file after the reload
  });
  await Promise.race([Promise.allSettled(asked), new Promise((resolve) => setTimeout(resolve, ASK_AGAIN_MS))]);
  return answers;
}

const askedSince = (storage: Pick<Storage, "getItem">): string[] => {
  try {
    const kept: unknown = JSON.parse(storage.getItem(CHUNK_ASKED_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

/** The second try within the minute (see the top of this file). The caller's error is on the screen meanwhile. */
async function mendAgain(host: ReloadHost, storage: Pick<Storage, "getItem" | "setItem">, go: () => void): Promise<void> {
  const here = `${host.location.pathname}${host.location.search}`;
  await new Promise((resolve) => setTimeout(resolve, REFUSED_BY_MS));
  const before = askedSince(storage);
  const files = lostFiles(host).filter((url) => !before.includes(url));
  const refused = files.filter((url) => missing.has(url));
  if (!refused.length || !host.fetch) return;
  const answers = await askAgain(files, host);
  const stays = `${host.location.pathname}${host.location.search}` === here && !holds.some((busy) => busy());
  if (underWay || !stays || !refused.every((url) => answers.get(url))) return;
  try {
    storage.setItem(CHUNK_ASKED_KEY, JSON.stringify([...before, ...answers.keys()]));
  } catch {
    return; // nothing would end it
  }
  underWay = true;
  go();
}

let underWay = false;
/** A guarded reload has been asked for and this page is about to go: a failed load on it needs no words. */
export const reloadUnderWay = (): boolean => underWay;

/** The one guarded reload: to `target` when that is another page of this site, else this page again. False when the
 *  guard stands aside (see the top of this file) and the caller's own error has to speak. */
export function reloadOnce(target: string | null = null, host: ReloadHost = window, now: () => number = Date.now): boolean {
  if (host.navigator?.onLine === false || holds.some((busy) => busy())) return false;
  const at = now();
  const elsewhere = target !== null && /^\/(?!\/)/.test(target) && target.split("#")[0] !== `${host.location.pathname}${host.location.search}`;
  const go = (): void => (elsewhere ? host.location.assign(target) : host.location.reload());
  const storage = host.sessionStorage;
  try {
    if (!storage || host.document?.documentElement.getAttribute("data-wt-storage") === "blocked") return false;
    const last = Number(storage.getItem(CHUNK_RELOAD_KEY)) || 0;
    if (at - last < RETRY_WINDOW_MS) {
      if (!underWay) void mendAgain(host, storage, go);
      return false;
    }
    storage.setItem(CHUNK_RELOAD_KEY, String(at));
    storage.setItem(CHUNK_ASKED_KEY, "[]");
  } catch {
    return false; // storage blocked: no way to guard against a reload loop
  }
  underWay = true;
  const files = lostFiles(host);
  if (!files.length || !host.fetch) go();
  else
    void askAgain(files, host).then((answers) => {
      try {
        storage.setItem(CHUNK_ASKED_KEY, JSON.stringify([...answers.keys()]));
      } catch {
        // the list stays empty: the next page within the minute asks for one file more than it had to
      }
      go();
    });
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
