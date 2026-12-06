// Wuthering Tools+ — a thin bar at the top while a page's code loads (batch 21, shell-08). A lazy page showed the old
// page, unchanged, until the new one arrived: on a phone network that is seconds with nothing to say a tap landed.
// Shown only once a move has waited 150 ms (a page already loaded never flashes it), gone when the move ends, fails or
// is stopped. A move that a second press cancelled ends only its own wait: the bar stays for the move still loading
// (vue-router hands beforeEach and afterEach the same `to` object). PlusShell renders it and hides it under an open dialog (a guard's "Leave this page?" is a wait too).
import type { Router } from "vue-router";

export const PROGRESS_DELAY_MS = 150;

type Hooks = Pick<Router, "beforeEach" | "afterEach" | "onError">;

export function installRouteProgress(router: Hooks, show: (on: boolean) => void, delayMs = PROGRESS_DELAY_MS): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let current: unknown = null;
  const end = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    show(false);
  };
  const stopBefore = router.beforeEach((to) => {
    current = to;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      show(true);
    }, delayMs);
    return true;
  });
  const stopAfter = router.afterEach((to) => {
    // a move cancelled by a newer one: the newer one is still loading
    if (to !== current) return;
    end();
  });
  const stopError = router.onError(end);
  return () => {
    end();
    stopBefore();
    stopAfter();
    stopError();
  };
}
