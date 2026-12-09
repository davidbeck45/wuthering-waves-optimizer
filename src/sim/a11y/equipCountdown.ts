// Wuthering Tools+ — keyboard focus and a spoken line for Ryan's 3-second "Equip loadout" (#762, batch 26 check-ryan;
// src/sim/README.md, "Contrast, focus and keyboard").
//
// His OptimizerEquipButton swaps the Equip button for an "Equipping…" row with a Cancel button (v-if / v-else), so the
// button a keyboard player pressed leaves the page and focus falls to <body>: Tab starts again from the top and Cancel
// is out of reach in the three seconds. His "Equipping…" live region is created together with its text, which a
// screen reader does not announce. Rather than edit his component (a merge conflict on his next change), this listens
// for a press from outside: when the pressed button is gone and focus fell to <body>, it moves focus to the Cancel that
// took its place (and back to Equip after Cancel), and says it through plus's announcer. Escape on that Cancel cancels.

import { announce } from "./announcer";

const CANCEL = "[data-test-loadout-equip-cancel]";
const PENDING = "[data-test-loadout-equip-pending]";

// eslint-disable-next-line no-unused-vars -- parameter names of a type
let installed: { doc: Document; onClick: (e: Event) => void; onKey: (e: KeyboardEvent) => void } | null = null;

const lostFocus = (doc: Document): boolean => !doc.activeElement || doc.activeElement === doc.body;

/** After a press: if the pressed button left the page and focus fell to <body>, the control that took its place. */
export function afterPress(doc: Document, pressed: Element, container: Element | null, wasCancel: boolean, sameAs: readonly string[] = []): HTMLElement | null {
  if (pressed.isConnected || !container || !lostFocus(doc)) return null;
  if (!wasCancel) {
    const cancel = container.querySelector<HTMLElement>(CANCEL);
    if (!cancel || !container.querySelector(PENDING)) return null;
    cancel.focus();
    announce("Equipping this loadout in 3 seconds. Press Cancel to stop it.", false, doc);
    return cancel;
  }
  // the Equip button that came back carries the same data-test attributes as the Cancel did
  const again = Array.from(container.querySelectorAll<HTMLElement>("button")).find((b) => !b.hasAttribute("disabled") && !b.matches(CANCEL) && sameAs.length > 0 && sameAs.every((a) => b.hasAttribute(a)));
  if (!again) return null;
  again.focus();
  announce("Equip cancelled.", false, doc);
  return again;
}

/** Listens on the document (capture) for presses on Ryan's Equip and Cancel. Safe to call more than once. */
export function installEquipFocus(doc: Document | undefined = typeof document === "undefined" ? undefined : document): void {
  if (!doc || installed?.doc === doc) return;
  const onClick = (e: Event): void => {
    const target = e.target instanceof Element ? e.target.closest("button") : null;
    if (!target) return;
    const wasCancel = target.matches(CANCEL);
    // Equip: its parent then holds the pending row. Cancel: the pending row goes too, so the row's parent.
    const container = wasCancel ? target.closest(PENDING)?.parentElement ?? null : target.parentElement;
    if (!container) return;
    const sameAs = wasCancel ? target.getAttributeNames().filter((a) => a.startsWith("data-test") && a !== "data-test-loadout-equip-cancel") : [];
    // after his handler and Vue's re-render (a 0 ms timer runs after both)
    setTimeout(() => afterPress(doc, target, container, wasCancel, sameAs), 0);
  };
  // Escape while focus is on the countdown's Cancel stops the equip, as Escape closes everything else
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    const cancel = e.target instanceof Element ? e.target.closest<HTMLElement>(CANCEL) : null;
    if (!cancel) return;
    e.preventDefault();
    cancel.click();
  };
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("keydown", onKey);
  installed = { doc, onClick, onKey };
}

/** For tests. */
export function resetEquipFocus(): void {
  if (installed) {
    installed.doc.removeEventListener("click", installed.onClick, true);
    installed.doc.removeEventListener("keydown", installed.onKey);
  }
  installed = null;
}
