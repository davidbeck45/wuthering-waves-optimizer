// Wuthering Tools+: the frame stands still while a page arrives (ui/screens/shell.css). Every page draws its own nav, so
// after a scroll the new bottom bar was drawn tucked away and slid up over the new page for a quarter of a second. The
// mark on <html> takes the slide away for the moment of the change.
import type { Router } from "vue-router";

/** long enough for the new page's bar to have come to rest, too short for a scroll of the player's own to need it */
export const ARRIVING_MS = 400;

export function installArriving(router: Pick<Router, "afterEach">, root: HTMLElement): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  router.afterEach((to, from) => {
    if (to.path === from.path) return;
    root.dataset.wtArriving = "";
    clearTimeout(timer);
    timer = setTimeout(() => delete root.dataset.wtArriving, ARRIVING_MS);
  });
}
