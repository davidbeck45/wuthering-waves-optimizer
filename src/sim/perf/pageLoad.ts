// Wuthering Tools+ — a page whose code never arrived (batch 31, states-03 and states-04).
//
// Every page is a file of its own. When it could not be fetched, perf/chunkReload.ts reloads the tab once (a deploy
// has replaced the files) and then stands aside, offline at once. What was left then: on the visit's first page an
// empty screen with only the Ask button on it, and from another page a press that did nothing and said nothing. This
// remembers which page failed, and perf/PageLoadError.vue says so and tries again.
//
// The same for the shell's own panels (Ask, the search, the share sheet): Vue keeps a failed async component as it is
// for as long as it stays mounted, so Ask stayed dead until a reload, back online too. `shellPanel` closes the panel
// again, so the next press mounts it afresh and asks for its file again.
import { defineAsyncComponent, shallowRef, type Component } from "vue";
import type { Router } from "vue-router";
import { dressed, fetchLostStyles, ifCalledOff, reloadUnderWay } from "./chunkReload";

export interface FailedPage {
  /** the address the player asked for */
  path: string;
  /** its name ("Echo plan"), "" for an address without one */
  title: string;
  /** nothing is on screen: it was the visit's first page */
  first: boolean;
  offline: boolean;
  /** how often this address has failed in a row */
  times: number;
  /** the page is there and one file of its own is not (calculator/pickedKit.ts): what to try again in place of the address */
  again?: () => Promise<void>;
}

export const failedPage = shallowRef<FailedPage | null>(null);
export const dismissFailedPage = (): void => {
  failedPage.value = null;
};

export const isOnline = (): boolean => typeof navigator === "undefined" || navigator.onLine !== false;

interface Watching {
  titleOf: (path: string) => string | null;
  online?: () => boolean;
  /** the guarded reload is on its way: this page is about to go, there is nothing to say on it */
  reloading?: () => boolean;
  /** … unless the reload is called off: then it is said after all */
  otherwise?: (say: () => void) => void;
}

/** Keeps `failedPage` for a router, and lets no page open without a stylesheet that failed before. Installed behind the
 *  loading bar (shell/routeProgress.ts), whose clock then runs while that is asked for again. Returns the stop. */
export function watchFailedPages(router: Pick<Router, "beforeEach" | "onError" | "afterEach">, { titleOf, online = isOnline, reloading = reloadUnderWay, otherwise = ifCalledOff }: Watching): () => void {
  let moves = 0;
  const stopBefore = router.beforeEach(() => fetchLostStyles());
  const stopError = router.onError((_error, to, from) => {
    const pressedAt = moves;
    const say = (): void => {
      if (moves !== pressedAt) return; // on another page by now: that press was the later one
      const before = failedPage.value;
      failedPage.value = {
        path: to.fullPath,
        title: titleOf(to.path) ?? "",
        first: from.matched.length === 0,
        offline: !online(),
        times: before?.path === to.fullPath ? before.times + 1 : 1,
      };
    };
    if (reloading()) otherwise(say);
    else say();
  });
  const stopAfter = router.afterEach((to, from, failure) => {
    if (failure) return;
    if (to.path !== from.path) moves++;
    else if (failedPage.value?.again) return; // the page drops its own ?screen= from the address: its file is as missing as before
    failedPage.value = null;
  });
  return () => {
    stopBefore();
    stopError();
    stopAfter();
  };
}

/** The words under "… could not load": what to do, and why only when it is known. */
export function loadFailureWords(f: Pick<FailedPage, "offline" | "times">): string {
  if (f.offline) return "You are offline. It opens by itself once you are connected.";
  if (f.times > 1) return "It failed again. Check your connection, then reload the page.";
  return "Check your connection, then try again.";
}

/** A full load of `path`. The visit's first page already has its address in the bar, and going to an address with a #
 *  from that same address only scrolls: nothing is fetched and the button does nothing. */
export function reloadTo(path: string, location: Pick<Location, "assign" | "reload" | "pathname" | "search"> = window.location): void {
  if (path.split("#")[0] === `${location.pathname}${location.search}`) location.reload();
  else location.assign(path);
}

/** One of the shell's panels, loaded when it first opens. `onFail` closes it and says so; the next press tries again.
 *  `times` counts the failures in a row: some browsers keep a file that failed as failed until the page is reloaded. */
export function shellPanel(loader: () => Promise<Component | { default: Component }>, onFail: (times: number) => void): Component {
  let times = 0;
  return defineAsyncComponent({
    loader: () =>
      dressed(loader).then((loaded) => {
        times = 0;
        return loaded;
      }),
    onError(_error, _retry, fail) {
      times++;
      const say = (): void => onFail(times);
      if (reloadUnderWay()) ifCalledOff(say);
      else say();
      fail();
    },
  });
}

export function panelFailureText(what: string, times = 1, online = isOnline()): string {
  if (!online) return `${what} needs a connection the first time, and you are offline.`;
  return times > 1 ? `${what} could not load again. Reload the page, then open it once more.` : `${what} could not load. Check your connection, then open it again.`;
}
