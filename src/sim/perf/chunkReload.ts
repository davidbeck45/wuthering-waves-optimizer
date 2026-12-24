// Wuthering Tools+ — recover from a stale tab after a deploy (perf track, 2026-10-12).
//
// Most pages, the damage chart and the echo importer now load as separate chunks (see src/sim/README.md, "Bundle
// diet"). A tab opened before a deploy still runs the old index.html, whose chunk names no longer exist, so the next
// lazy import fails. Vite's preload helper announces that as a `vite:preloadError` event on window; reloading once
// picks up the new build (index.html is served no-store). The import fails for whoever asked for it all the same: until
// batch 36 the event was cancelled, Vite then hands out `undefined` in the file's place, and a page that stayed after all
// had panels that were neither there nor failed. No reload when:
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
// file, so it ends by itself. It stands aside while the player has typed something into a field.
//
// Asking takes up to three seconds, and the page is still in the player's hands meanwhile (last/reload.md). The reload is
// called off, and the failed load gets its words after all (`ifCalledOff`), when:
// - the player has opened another page by then: it would take that press back. One that is still loading is where the
//   reload goes: the page pressed last, not the one that failed first (last/guard2.md);
// - the page has begun to hold work;
// - every question was refused by the network itself: there is none, whatever the browser says, and a reload would put the
//   browser's error page over the page being read;
// - the page is still here five seconds after the reload was asked for, and "Leave site?" was asked: the answer was Stay.
//   Without that question the new page is only slow, and thirty seconds more are its time.
// Until then a failed load says nothing (`reloadUnderWay`): the reload may well bring what is missing.
//
// A stylesheet that failed is not asked for again when the page stays: Vite has it down as asked for, and its dead link
// stays in the head. The page pressed again came with its script alone, a bare list with one warning sign as wide as the
// phone (last/guard2.md). So before a page or a panel is asked for once more (perf/pageLoad.ts, perf/lazyPanel.ts),
// `fetchLostStyles` puts a fresh link in the place of each dead one and waits for its answer.

export const CHUNK_RELOAD_KEY = "wtplus:chunkReloadAt";
/** the files asked for past the cache since that reload (sessionStorage, a JSON list) */
export const CHUNK_ASKED_KEY = "wtplus:chunkAsked";
const RETRY_WINDOW_MS = 60_000;
/** the reload waits no longer than this for the missing files */
const ASK_AGAIN_MS = 3_000;
/** what the browser holds as missing is refused at once: by then the watcher has it all */
const REFUSED_BY_MS = 200;
/** a page that is still here this long after its reload was asked for stays, if the player was asked and said so … */
const STAYS_MS = 5_000;
/** … and if nobody asked, the new page may still be on its way for so long */
const SLOW_MS = 30_000;

/** What a page says when its worker's script is gone and "Try again" can only fail the same way. */
export const STALE_TAB_ERROR = "This tab is older than the site, so the optimizer cannot start here. Reload the page, then run it again.";

interface ReloadHost {
  addEventListener: (type: string, listener: (event: Event) => void) => void;
  sessionStorage?: Pick<Storage, "getItem" | "setItem">;
  navigator?: { onLine?: boolean };
  document?: { documentElement: Pick<Element, "getAttribute">; querySelectorAll?: (selector: string) => Iterable<unknown>; activeElement?: unknown };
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
/** the site's own stylesheets that did not come (see the top of this file) */
const bare = new Set<HTMLLinkElement>();
function noteBare({ target }: Event): void {
  if (target instanceof HTMLLinkElement && target.rel === "stylesheet" && ours(target.href)) bare.add(target);
}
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
  document.addEventListener("error", noteBare, true); // on its way down: an `error` of a link does not come up again
  try {
    const observer = new PerformanceObserver((list) => noteFiles(list.getEntries()));
    observer.observe({ type: "resource", buffered: true });
    watcher = observer;
  } catch {
    // a browser that does not say: the files the page asked for ahead are all there is to go by
  }
}

/** A worker whose script would not load says so itself: noted, and asked for past the cache at once, one question for all
 *  the workers of a pool. The listener is the worker's first, so whoever started it finds the file noted. */
export function watchWorkers(scope: { Worker?: typeof Worker; fetch?: ReloadHost["fetch"] } = window as never): void {
  const Native = scope.Worker;
  if (!Native) return;
  const asking = new Set<string>();
  scope.Worker = class extends Native {
    constructor(script: string | URL, options?: WorkerOptions) {
      super(script, options);
      this.addEventListener("error", (event) => {
        const url = new URL(script, document.baseURI).href;
        if (!workerWouldNotLoad(event) || !ours(url)) return;
        missing.add(url);
        if (asking.has(url)) return;
        asking.add(url);
        const done = (): void => void asking.delete(url);
        scope.fetch?.(url, { cache: "reload" }).then(done, done);
      });
    }
  };
}

let dressing: Promise<void> | undefined;
/** Asks once more for the stylesheets that did not come, each in its own place in the head, and waits for them, three
 *  seconds at most. Nothing to wait for when all are there. */
export function fetchLostStyles(): Promise<void> | undefined {
  if (dressing || !bare.size) return dressing;
  const asked = [...bare].map(
    (link) =>
      new Promise<void>((answered) => {
        const again = link.cloneNode() as HTMLLinkElement;
        for (const end of ["load", "error"]) again.addEventListener(end, () => answered());
        if (link.isConnected) link.replaceWith(again);
        else answered();
      }),
  );
  bare.clear();
  dressing = Promise.race([Promise.all(asked), new Promise((late) => setTimeout(late, ASK_AGAIN_MS))]).then(() => {
    dressing = undefined;
  });
  return dressing;
}
/** `load`, once those stylesheets have answered. */
export const dressed = <T>(load: () => Promise<T>): Promise<T> => fetchLostStyles()?.then(load) ?? load();

/** The files this page wanted and did not get, or not yet. Vite puts all of a page's files into the head before the first can fail. */
function lostFiles(host: ReloadHost): string[] {
  if (watcher) noteFiles(watcher.takeRecords());
  const ahead = [...(host.document?.querySelectorAll?.('link[rel="modulepreload"], link[rel="stylesheet"]') ?? [])].map((link) => (link as HTMLLinkElement).href);
  return [...new Set([...missing, ...ahead.filter((url) => ours(url) && !arrived.has(url))])];
}

/** `files` once more past the browser's cache, for three seconds at most: what each answered in that time, and whether the
 *  network refused every one. */
async function askAgain(files: readonly string[], host: ReloadHost): Promise<{ answers: Map<string, boolean>; noNetwork: boolean }> {
  const answers = new Map<string, boolean>();
  const asked = files.map(async (url) => {
    const answer = (await host.fetch!(url, { cache: "reload" })) as { ok?: boolean; arrayBuffer?: () => Promise<unknown> } | null | undefined;
    answers.set(url, answer?.ok !== false);
    await answer?.arrayBuffer?.(); // to the end, so that the page finds the whole file after the reload
  });
  const all = Promise.allSettled(asked).then((ends) => !answers.size && ends.every((end) => end.status === "rejected"));
  const noNetwork = await Promise.race([all, new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ASK_AGAIN_MS))]);
  return { answers, noNetwork };
}

const askedSince = (storage: Pick<Storage, "getItem">): string[] => {
  try {
    const kept: unknown = JSON.parse(storage.getItem(CHUNK_ASKED_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

let underWay = false;
const calledOff: Array<() => void> = [];
/** A guarded reload has been asked for and this page is about to go: a failed load on it needs no words. */
export const reloadUnderWay = (): boolean => underWay;
/** `then` runs if the reload under way does not come after all (see the top of this file): whoever kept quiet for it speaks. */
export function ifCalledOff(then: () => void): void {
  if (underWay) calledOff.push(then);
}
function callOff(): void {
  underWay = false;
  for (const then of calledOff.splice(0)) then();
}
/** The page went, and what was kept quiet is not to be said when Back brings it from the browser's memory. */
const went = (): void => {
  underWay = false;
  calledOff.length = 0;
};
function leave(go: () => void): void {
  underWay = true;
  let asked = false;
  // the last listener to hear it: whoever holds the page back with "Leave site?" has said so by then
  globalThis.addEventListener?.("beforeunload", (event) => void (asked = event.defaultPrevented || (typeof event.returnValue === "string" && event.returnValue !== "")), { once: true });
  globalThis.addEventListener?.("pagehide", went, { once: true });
  go();
  setTimeout(() => (asked ? callOff() : setTimeout(callOff, SLOW_MS)), STAYS_MS);
}

/** how often the player has come to another page (`watchPendingRoute`), and the page they are on their way to */
let moves = 0;
let pending: string | null = null;
/** where the reload goes when it is not the page on the screen: the last one whose files were missing */
let aim: string | null = null;
const isHere = (path: string, host: ReloadHost): boolean => path.split("#")[0] === `${host.location.pathname}${host.location.search}`;
const holdsWork = (): boolean => holds.some((busy) => busy());
const TYPED_IN = /^(text|search|number|url|email|tel|password|textarea)$/;
/** the player's caret stands in a field with something in it */
function typing(host: ReloadHost): boolean {
  const field = host.document?.activeElement as Partial<HTMLInputElement> | null | undefined;
  return TYPED_IN.test(field?.type ?? "") && !!field?.value?.trim();
}

let mending = false;
/** The second try within the minute (see the top of this file). The caller's error is on the screen meanwhile. */
async function mendAgain(host: ReloadHost, storage: Pick<Storage, "getItem" | "setItem">, go: () => void): Promise<void> {
  if (mending) return;
  mending = true;
  try {
    const began = moves;
    await new Promise((resolve) => setTimeout(resolve, REFUSED_BY_MS));
    const before = askedSince(storage);
    const files = lostFiles(host).filter((url) => !before.includes(url));
    const refused = files.filter((url) => missing.has(url));
    if (!refused.length || !host.fetch) return;
    const { answers } = await askAgain(files, host);
    if (underWay || moves !== began || holdsWork() || typing(host) || !refused.every((url) => answers.get(url))) return;
    storage.setItem(CHUNK_ASKED_KEY, JSON.stringify([...before, ...answers.keys()]));
    leave(go);
  } catch {
    // the list could not be kept: nothing would end it
  } finally {
    mending = false;
  }
}

/** The one guarded reload: to `target` when that is another page of this site, else this page again. False when the
 *  guard stands aside (see the top of this file) and the caller's own error has to speak. */
export function reloadOnce(target: string | null = null, host: ReloadHost = window, now: () => number = Date.now): boolean {
  if (host.navigator?.onLine === false || holdsWork()) return false;
  const at = now();
  const go = (): void => {
    // both are looked at only now: another page may have been pressed since, and after a Back the router has put the old
    // address back by the time the files are here
    const to = pending ?? aim;
    if (to !== null && /^\/(?!\/)/.test(to) && !isHere(to, host)) host.location.assign(to);
    else host.location.reload();
  };
  const storage = host.sessionStorage;
  let last = 0;
  try {
    if (!storage || host.document?.documentElement.getAttribute("data-wt-storage") === "blocked") return false;
    last = Number(storage.getItem(CHUNK_RELOAD_KEY)) || 0;
    if (at - last < RETRY_WINDOW_MS) {
      aim = target ?? (underWay || mending ? aim : null);
      if (!underWay) void mendAgain(host, storage, go);
      return false;
    }
    storage.setItem(CHUNK_RELOAD_KEY, String(at));
    storage.setItem(CHUNK_ASKED_KEY, "[]");
  } catch {
    return false; // storage blocked: no way to guard against a reload loop
  }
  underWay = true;
  aim = target;
  const files = lostFiles(host);
  if (!files.length || !host.fetch) leave(go);
  else {
    const began = moves;
    void askAgain(files, host).then(({ answers, noNetwork }) => {
      // the page that failed, pressed again and open without a stylesheet: a reload of it takes nothing back
      const unfinished = bare.size > 0 && aim !== null && isHere(aim, host);
      const stays = noNetwork || (moves !== began && !unfinished) || holdsWork();
      try {
        storage.setItem(CHUNK_ASKED_KEY, JSON.stringify([...answers.keys()]));
        if (stays) storage.setItem(CHUNK_RELOAD_KEY, String(last)); // no reload happened: the next press may have one
      } catch {
        // the list stays empty: the next page within the minute asks for one file more than it had to
      }
      if (stays) callOff();
      else leave(go);
    });
  }
  return true;
}

export function installChunkReload(host: ReloadHost = window, now: () => number = Date.now, pendingRoute: () => string | null = () => null): void {
  host.addEventListener("vite:preloadError", () => void reloadOnce(pendingRoute(), host, now));
}

interface RouteHooks {
  beforeEach: (guard: (to: { fullPath: string }) => void) => unknown;
  afterEach: (hook: (to?: { path: string }, from?: { path: string }, failure?: unknown) => void) => unknown;
  onError: (hook: () => void) => unknown;
}

/** The route a navigation is on its way to, while one is. A lazy route's chunk fails between these hooks. `afterEach`
 *  does not run for a navigation that throws, so `onError` clears it too. */
export function watchPendingRoute(router: RouteHooks): () => string | null {
  pending = null;
  router.beforeEach((to) => {
    pending = to.fullPath;
  });
  const settled = (): void => {
    pending = null;
  };
  router.afterEach((to, from, failure) => {
    if (!failure && to?.path !== from?.path) moves++;
    settled();
  });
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
