// Wuthering Tools+ — a link with a #hash lands its target under the fixed header, not behind it (batch 21, check-shell).
// The router's own jump (main.ts scrollBehavior `{ el: to.hash }`, Ryan's) puts the target's top at the window's top with
// window.scrollTo, which ignores scroll-padding-top and scroll-margin-top, so the header (--nav-h, 55 to 80 px) covers
// the target's first lines: /backups#restore-file from the welcome card and every empty page, /scanners#wavescan, a
// brief's section links. Worse, a page whose content arrives after the jump (/backups reads its list from IndexedDB)
// pushes the target down, out of the window: David's account at 412 px landed with Restore from a file below the fold.
// So after the router's jump this looks again a few times over five seconds and, while the target is not just under the
// header, scrolls it there with scrollIntoView, which keeps the page's scroll-padding (a11y.css: --nav-h) and the
// target's own scroll-margin.
//
// Left alone: a move without a hash, Back and Forward (the browser's saved position wins, as in scrollBehavior), and
// everything once the player touches, wheels, presses a key or clicks: from then on the place is theirs.
import type { Router } from "vue-router";

export interface HashLandingOptions {
  win?: Window;
}

/** the fixed header's height in px (Nav.vue keeps --nav-h current) */
export function headerHeight(win: Window): number {
  return parseFloat(win.getComputedStyle(win.document.documentElement).getPropertyValue("--nav-h")) || 0;
}

/** The element a hash names (an id, as the router reads it), or null. */
export function hashTarget(doc: Document, hash: string): HTMLElement | null {
  if (!hash || hash.length < 2) return null;
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    /* keep it as written */
  }
  const el = doc.getElementById(id);
  return el instanceof HTMLElement ? el : null;
}

/**
 * The target needs a scroll: its top is behind the header, or it sits lower down while the page could still scroll
 * further (a scroll-margin of up to 24 px under the header is the page's own choice).
 */
export function needsLanding(top: number, navH: number, scrollY: number, maxScroll: number): boolean {
  if (top < navH - 1) return true;
  return top > navH + 24 && scrollY < maxScroll - 1;
}

/**
 * when to look after the move (ms): after the router's jump, then while a lazy page's content arrives (/backups writes
 * the day's first backup a few seconds after load, a card above the target)
 */
const LOOKS = [120, 400, 900, 1600, 2400, 3500, 5000];

export function installHashLanding(router: Pick<Router, "afterEach">, opts: HashLandingOptions = {}): () => void {
  const win = opts.win ?? (typeof window === "undefined" ? undefined : window);
  if (!win) return () => undefined;
  let popped = false;
  const onPop = (): void => {
    popped = true;
  };
  win.addEventListener("popstate", onPop);
  let timers: Array<ReturnType<typeof setTimeout>> = [];
  const cancel = (): void => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  // the player took over: their place wins
  const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  INPUT.forEach((type) => win.addEventListener(type, cancel, { capture: true, passive: true }));
  const stop = router.afterEach((to, _from, failure) => {
    const fromHistory = popped;
    popped = false;
    cancel();
    if (failure || !to.hash || fromHistory) return;
    const look = (): void => {
      const el = hashTarget(win.document, to.hash);
      if (!el) return;
      const root = win.document.documentElement;
      if (needsLanding(el.getBoundingClientRect().top, headerHeight(win), win.scrollY, root.scrollHeight - win.innerHeight)) el.scrollIntoView({ block: "start" });
    };
    // the first look comes after the router's jump, which runs a tick after this hook
    timers = LOOKS.map((ms) => setTimeout(look, ms));
  });
  return () => {
    cancel();
    win.removeEventListener("popstate", onPop);
    INPUT.forEach((type) => win.removeEventListener(type, cancel, { capture: true }));
    stop();
  };
}
