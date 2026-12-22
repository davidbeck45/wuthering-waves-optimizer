/**
 * Wuthering Tools+: Riley's page modules, imported while their page stands in the document.
 *
 * Each of them looks its page's elements up once, the moment it is first imported (`const app =
 * document.getElementById("app")!` in filterbar.ts, detail.ts, tableactions.ts, sidefit.ts, value.ts and tierlist.ts;
 * loading.ts and layer.ts their `#loading`). On Riley's own site the page is there by then. In the app a page can be
 * left before its modules have arrived (a slow phone, a second press right after the first): out of the document the
 * lookup found nothing, the module threw, and a module that threw once stays failed for the whole visit. Team rankings
 * came back with an error box, Tier list and Roster value came back empty, until a reload (2026-12-21).
 *
 * So a page left while its modules are on their way stays in the document, out of sight and out of reach, until they
 * are in; and one page imports at a time, or the modules of one would take the `#app` of the other.
 */
let line: Promise<unknown> = Promise.resolve();
let importing: HTMLElement | null = null;
let shelf: HTMLElement | null = null;

/** Out of sight, and first in the document: `getElementById` then finds this page's elements before those of the page
 *  on screen, which may be another of Riley's, waiting for its turn. */
function shelve(root: HTMLElement): void {
  if (!shelf) {
    shelf = document.createElement("div");
    shelf.hidden = true;
    shelf.setAttribute("data-wt-page-shelf", "");
  }
  document.body.prepend(shelf);
  shelf.append(root);
}

/** Runs `load` (the page's imports) with `root` in the document, after any other page's have ended. */
export function importForPage<T>(root: HTMLElement, load: () => Promise<T>): Promise<T> {
  const run = line.then(async () => {
    importing = root;
    if (!root.isConnected) shelve(root);
    try {
      return await load();
    } finally {
      importing = null;
      // nobody came back for it meanwhile (the next visit puts it on its page)
      if (shelf?.contains(root)) root.remove();
      shelf?.remove();
    }
  });
  line = run.catch(() => undefined);
  return run;
}

/** The page is left: out of the document, unless its modules are still on their way. */
export function takeOffPage(root: HTMLElement): void {
  if (root === importing) shelve(root);
  else root.remove();
}
