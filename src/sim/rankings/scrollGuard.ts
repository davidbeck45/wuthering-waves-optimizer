/**
 * A finger that scrolls one of Riley's grids picks nothing (2026-12-07).
 *
 * His page/cellpick.ts `watchTouch` reads a finger that is still down half a second after it landed, and still within
 * one cell's size of where it landed, as a long press: it picks the cell and raises the copy buttons ("Copy as Image",
 * "Copy to Sheets", "Copy to Discord"). A drag sideways across a 142 px column, or a slow drag down the log, is still
 * "within the cell" at half a second, so the buttons came up under a finger that was scrolling, and the next tap then
 * only shut them (its click swallowed for 0.6 s). His watcher does hear the browser take the gesture for a scroll
 * (`pointercancel` sets its `scrolled`), but keeps its timer running.
 *
 * The one thing that ends his watch early is his own window `touchmove` listener, once the finger has left the cell.
 * So when the browser takes a touch for scrolling, that listener is told the finger is far away: a `touchmove` made
 * here and sent to the window alone (it travels no further, and his is the only `touchmove` listener the page has).
 * A finger that rests where it landed is still his long press, and a tap still his tap.
 */

/** Far enough from any cell that his `|dx| <= cell width && |dy| <= cell height` test fails. */
const FAR = -1e7;

/** The event his `touchmove` listener reads: `touches[0]`'s place and nothing else. */
export function farTouchMove(): Event {
  const event = new Event("touchmove");
  Object.defineProperty(event, "touches", { value: [{ clientX: FAR, clientY: FAR }] });
  return event;
}

let guarded = false;
/** Install once. Before or after his module loads: his own `pointercancel` listener only sets a flag. */
export function guardTouchScroll(win: Window = window): void {
  if (guarded) return;
  guarded = true;
  win.addEventListener(
    "pointercancel",
    (e) => {
      if (e.pointerType === "touch") win.dispatchEvent(farTouchMove());
    },
    true,
  );
}
