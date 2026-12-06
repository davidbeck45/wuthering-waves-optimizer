// Wuthering Tools+ — after a move to another page, focus goes to that page's heading and its name is said (batch 21,
// shell-07). Before, focus stayed on <body> (or on the link just pressed, which a phone's bottom bar keeps) and a screen
// reader heard nothing: the page had changed without a word. Now a keyboard's next Tab starts at the top of the new
// page, and the polite live region (a11y/announcer.ts) says its name.
//
// Left alone: the visit's first page (the browser reads it), a change of query or hash on the same page (a tab or a
// section, which keeps its own focus), a move a guard stopped, a page that put focus somewhere of its own while it
// loaded (/rankings' search), and focus inside the Ask panel or a dialog (a link pressed there keeps the panel).
import type { Router } from "vue-router";
import { announce } from "../a11y/announcer";

type Say = (text: string, urgent?: boolean) => void;

/** the page's content box: the marked `.content` (shellA11y.markMain), else a <main> */
function mainOf(doc: Document): HTMLElement | null {
  return doc.querySelector<HTMLElement>("[data-wt-main]") ?? doc.querySelector<HTMLElement>("main");
}

/** The page's first visible h1 inside the content box. */
export function pageHeading(doc: Document): HTMLElement | null {
  const main = mainOf(doc);
  if (!main) return null;
  for (const h of Array.from(main.querySelectorAll<HTMLElement>("h1"))) {
    if (h.getClientRects().length > 0) return h;
  }
  return null;
}

/** Focus is somewhere a move must not take it from: the Ask panel, an open dialog. */
export function focusIsHeld(doc: Document): boolean {
  const active = doc.activeElement as HTMLElement | null;
  return !!active?.closest?.("[data-test-ai-panel], dialog[open], [aria-modal='true']");
}

/** Move focus to the heading without scrolling; the heading takes focus only from code (tabindex -1). */
export function focusHeading(h: HTMLElement): void {
  if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
  h.setAttribute("data-wt-route-focus", "");
  h.focus({ preventScroll: true });
}

export interface RouteFocusOptions {
  /** the page's name for a path (paletteItems.pageTitleOf); else the heading's text */
  title: (path: string) => string | null;
  say?: Say;
  doc?: Document;
  /** how long to wait for a lazy page's heading */
  waitMs?: number;
}

export function installRouteFocus(router: Pick<Router, "afterEach">, opts: RouteFocusOptions): () => void {
  const say = opts.say ?? announce;
  const waitMs = opts.waitMs ?? 2500;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = router.afterEach((to, from, failure) => {
    if (timer) clearTimeout(timer);
    timer = null;
    const doc = opts.doc ?? (typeof document === "undefined" ? undefined : document);
    if (!doc || failure || !from.matched.length || to.path === from.path) return;
    const before = doc.activeElement;
    const started = Date.now();
    const settle = (): void => {
      timer = null;
      const heading = pageHeading(doc);
      if (!heading && Date.now() - started < waitMs) {
        timer = setTimeout(settle, 100);
        return;
      }
      const name = opts.title(to.path) ?? heading?.textContent?.trim() ?? null;
      if (name) say(name);
      if (!heading || focusIsHeld(doc)) return;
      const active = doc.activeElement;
      // focus moved since the move began: the page chose a place of its own while it loaded (/rankings' search), or the
      // player already pressed on into something (the bottom bar's More, a focus dropdown a steal would close)
      if (active && active !== before && active !== doc.body) return;
      focusHeading(heading);
    };
    // the new page renders after this hook: look once it has
    timer = setTimeout(settle, 50);
  });
  return () => {
    if (timer) clearTimeout(timer);
    stop();
  };
}
