// Wuthering Tools+ — says "Optimizer finished" to a screen reader (audit a11y-03, the optimizer part; batch 21).
//
// Ryan's optimizer swaps its running view for the results when a run ends, and nothing tells a screen reader: the
// result arrives in silence. A press on "Run Optimizer" (or "Run again" on stale results) starts a watch on the page;
// when the results view appears it announces "Optimizer finished: 13,240 loadouts checked" through the shell's
// polite region (a11y/announcer.ts) and stops. A run that ends in the setup view instead says so too: "Optimizer
// finished: " and Ryan's own reason when it found no loadout, "Optimizer stopped: no results" after Cancel or an
// error. Nothing watches the page until such a press, and the watch gives up after ten minutes.

import { announce } from "../a11y/announcer";

export const RUN_BUTTONS = "[data-test-optimizer-workspace-optimize-btn], [data-test-optimizer-rerun]";
const RESULTS = "[data-test-optimizer-workspace-results]";
const EMPTY_REASON = "[data-test-optimizer-workspace-empty-reason]";
const SETUP = "[data-test-optimizer-workspace-optimize-btn]";
export const STOPPED_TEXT = "Optimizer stopped: no results";
const LIMIT_MS = 10 * 60 * 1000;

/** The sentence for a results view: its own count of loadouts when it shows one. Read by shape, not by his words: the
 *  line is translated ("Evaluated 13,240 loadouts in 0:05", "0:05で13,240件の…"), and its two figures sit in spans of
 *  their own, the count all digits and separators, the time with a colon. The sentence is English, so is the number. */
export function finishedText(results: Element): string {
  const figures = Array.from(results.querySelectorAll("span.font-mono"), (el) => (el.textContent ?? "").trim());
  // the line comes first in the view; the rows below it hold figures too, so nothing past its time counts
  const time = figures.findIndex((f) => /^\d+(:\d{2})+$/.test(f));
  const count = time < 0 ? undefined : [figures[time - 1], figures[time + 1]].find((f) => f && /^\d[\d.,\s]*$/.test(f));
  return count ? `Optimizer finished: ${Number(count.replace(/\D/g, "")).toLocaleString("en-US")} loadouts checked` : "Optimizer finished";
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
      if (!sawRunning) return;
      const results = doc.querySelector(RESULTS);
      if (results) {
        stop();
        say(finishedText(results));
        return;
      }
      // back in the setup view: no loadout found (Ryan's reason above the setup), or cancelled / failed
      const reason = doc.querySelector(EMPTY_REASON)?.textContent?.replace(/\s+/g, " ").trim();
      if (reason) {
        stop();
        say(`Optimizer finished: ${reason}`);
      } else if (doc.querySelector(SETUP)) {
        stop();
        say(STOPPED_TEXT);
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
