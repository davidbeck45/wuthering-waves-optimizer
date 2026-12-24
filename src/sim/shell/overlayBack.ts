// Wuthering Tools+ — Back closes the chrome's overlays (batch 21, shell-01). With the command palette, the Tools+ menu
// or one of Ryan's focus-driven dropdowns (the phone header's sections, More in the bottom bar, Theme / More on the
// rail) open, a phone's Back left the page and the overlay stayed open over the next one. Each now takes one Back to
// close, as every plus sheet already did (askBackGuard.ts), and a route change by any other way closes them too.
//
// The menu and the dropdowns are DOM state (a <details>' `open`, a focus-driven DaisyUI `.dropdown`), not Vue state:
// read from the document when the guard asks. PlusShell.vue counts every <details> toggle and focus move, so the
// guard's watch sees them open as they open: the tap that opens one on the first page of a visit pads the history
// (sheetHistory.ts), and Back there closes it too instead of leaving the site (sheetBackFirstPage.cy.ts).

/** Ryan's focus-driven dropdowns in the chrome: a `.dropdown` inside the bar, the rail or the phone header. A <details
 *  class="dropdown"> (the classic bar's Tools+) is open only with `open`, never by focus: left out, or a focused closed
 *  summary would swallow a Back. Read from the focused element rather than `:focus-within` (one walk up, no selector
 *  engine differences). */
const CHROME = "nav, .nav-phone-header, #navbar-container .navbar"; // the last one: the classic bar, a <div>
/** the Tools+ menu, any variant (rail, phone bottom bar, classic bar) */
export const OPEN_PLUS_MENU = "details.plus-nav[open]";

export function openPlusMenu(doc: Pick<Document, "querySelector">): HTMLDetailsElement | null {
  return doc.querySelector<HTMLDetailsElement>(OPEN_PLUS_MENU);
}

export function closePlusMenus(doc: Pick<Document, "querySelectorAll">): void {
  doc.querySelectorAll<HTMLDetailsElement>(OPEN_PLUS_MENU).forEach((d) => d.removeAttribute("open"));
}

export function openChromeDropdown(doc: Pick<Document, "activeElement">): HTMLElement | null {
  const active = doc.activeElement as HTMLElement | null;
  const dd = active?.closest?.<HTMLElement>(".dropdown") ?? null;
  if (!dd || dd.tagName === "DETAILS" || !dd.closest(CHROME)) return null;
  return dd;
}

/** a focus-driven dropdown closes when focus leaves it */
export function closeChromeDropdown(doc: Pick<Document, "activeElement">): void {
  if (openChromeDropdown(doc)) (doc.activeElement as HTMLElement).blur();
}
