// Wuthering Tools+ — says "Optimizer finished" to a screen reader (audit a11y-03, the optimizer part; batch 21).
//
// Ryan's optimizer swaps its running view for the results when a run ends, and nothing tells a screen reader: the
// result arrives in silence. A press on "Run Optimizer" (or "Run again" on stale results) starts a watch on the page;
// when the results view appears it announces "Optimizer finished: 13,240 loadouts checked" through the shell's
// polite region (a11y/announcer.ts) and stops. Nothing watches the page until such a press, and the watch gives up
// after ten minutes.

import { announce } from "../a11y/announcer";

export const RUN_BUTTONS = "[data-test-optimizer-workspace-optimize-btn], [data-test-optimizer-rerun]";
const RESULTS = "[data-test-optimizer-workspace-results]";
const LIMIT_MS = 10 * 60 * 1000;

/** The sentence for a results view: its own "Evaluated N loadouts" count when it shows one. */
export function finishedText(results: Element): string {
  const evaluated = results.textContent?.replace(/\s+/g, " ").match(/Evaluated ([\d,.\s]+?) loadouts/);
  const count = evaluated?.[1]?.trim();
  return count ? `Optimizer finished: ${count} loadouts checked` : "Optimizer finished";
}

/** Installed once from installCalculatorPlus(). Returns its undo. */
export function installOptimizerAnnounce(
  doc: Document | undefined = typeof document === "undefined" ? undefined : document,
  say: (text: string) => void = (text) => announce(text),
): () => void {
  if (!doc?.body || typeof MutationObserver === "undefined") return () => {};
  let observer: MutationObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = () => {
    observer?.disconnect();
    observer = null;
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const onPress = (event: Event) => {
    if (!(event.target instanceof Element) || !event.target.closest(RUN_BUTTONS)) return;
    stop();
    // the results of the run before may still be on screen for a moment: only a results view that appears after
    // the running view went in counts
    let sawRunning = false;
    observer = new MutationObserver(() => {
      if (doc.querySelector("[data-test-optimizer-workspace-running]")) {
        sawRunning = true;
        return;
      }
      const results = doc.querySelector(RESULTS);
      if (sawRunning && results) {
        stop();
        say(finishedText(results));
      }
    });
    observer.observe(doc.body, { childList: true, subtree: true });
    timer = setTimeout(stop, LIMIT_MS);
  };
  doc.addEventListener("click", onPress, true);
  return () => {
    stop();
    doc.removeEventListener("click", onPress, true);
  };
}
