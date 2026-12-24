// Wuthering Tools+: a press that takes its own control off the page (a chip, a card, a line with its Undo) leaves the
// keyboard on <body>, and the next Tab starts at the top of the page (README, "Contrast, focus and keyboard").
//
//   await keepPlace(() => toggleBan(id), () => heading);
import { nextTick } from "vue";

/** Focus on `el` without a jump of the page; for a keyboard's press the page follows to it. False: it could not take it. */
export function focusPlace(el: HTMLElement | null | undefined): boolean {
  if (!el?.isConnected) return false;
  el.focus({ preventScroll: true });
  if (el.ownerDocument.activeElement !== el) {
    if (el.hasAttribute("tabindex") || el.matches("a, button, input, select, textarea, summary")) return false;
    el.tabIndex = -1; // a heading: focus from code only
    el.focus({ preventScroll: true });
  }
  if (el.ownerDocument.activeElement !== el) return false;
  if (el.matches(":focus-visible")) el.scrollIntoView?.({ block: "nearest" });
  return true;
}

/** A finger's press does not go back into one of these: the phone's keyboard or list would open. (DaisyUI's `.dropdown`
 *  opens on focus, so no press goes back into that.) */
const TYPED = "input:not([type=checkbox], [type=radio], [type=range]), select, textarea";

/**
 * Runs `change`. If the control that had focus is gone after it, focus goes to what moved into its place in the list
 * (the same position, else the last one), else to the first of `spares` that can take it. A press elsewhere meanwhile
 * keeps its own focus.
 */
export async function keepPlace(change: () => void, spares: () => Array<HTMLElement | null | undefined>): Promise<void> {
  const from = document.activeElement as HTMLElement | null;
  const row = from?.closest("li") ?? null;
  const list = row?.parentElement ?? null;
  const byKey = !!from?.matches(":focus-visible");
  const at = row && list ? Array.prototype.indexOf.call(list.children, row) : -1;
  change();
  await nextTick();
  if (!from || from === document.body || (from.isConnected && document.activeElement === from)) return;
  if (document.activeElement && document.activeElement !== document.body) return;
  const next = list?.isConnected ? list.children[Math.min(at, list.children.length - 1)] : null;
  if (focusPlace(next?.querySelector<HTMLElement>("a[href], button:not(:disabled)"))) return;
  spares().some((el) => (byKey || !el?.matches(TYPED)) && !el?.closest(".dropdown") && focusPlace(el));
}
