// Wuthering Tools+ — Escape closes Ryan's dropdowns in the chrome and gives focus back to their trigger (batch 21,
// a11y-04): the phone's More, the rail's Theme and More, the phone header's sections. They are DaisyUI focus
// dropdowns, open while focus is inside them, so Escape did nothing and moving focus back to the trigger would have
// kept them open. Escape marks the dropdown shut (`wt-dd-shut`, hidden in ui/screens/shell.css) and focuses the
// trigger; the mark goes when focus leaves the dropdown, or the trigger is pressed or keyed open again.
import { openChromeDropdown } from "./overlayBack";

export const SHUT = "wt-dd-shut";

/** the dropdown's trigger: its first focusable child that is not inside the content */
export function triggerOf(dd: HTMLElement): HTMLElement | null {
  for (const el of Array.from(dd.querySelectorAll<HTMLElement>("[tabindex], button, summary, a[href]"))) {
    if (!el.closest(".dropdown-content") && el.getAttribute("tabindex") !== "-1") return el;
  }
  return null;
}

export function installDropdownEscape(doc: Document = document): () => void {
  const onKey = (event: KeyboardEvent): void => {
    const shut = doc.querySelector<HTMLElement>(`.${SHUT}`);
    if (shut && (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") && shut.contains(event.target as Node)) {
      shut.classList.remove(SHUT);
      return;
    }
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const dd = openChromeDropdown(doc);
    if (!dd || dd.classList.contains(SHUT)) return;
    const trigger = triggerOf(dd);
    dd.classList.add(SHUT);
    event.preventDefault();
    event.stopPropagation();
    trigger?.focus({ preventScroll: true });
    if (!trigger) (doc.activeElement as HTMLElement | null)?.blur();
  };
  const onFocusOut = (event: FocusEvent): void => {
    const shut = doc.querySelector<HTMLElement>(`.${SHUT}`);
    if (shut && !shut.contains(event.relatedTarget as Node | null)) shut.classList.remove(SHUT);
  };
  const onPointer = (event: PointerEvent): void => {
    const shut = doc.querySelector<HTMLElement>(`.${SHUT}`);
    if (shut && shut.contains(event.target as Node)) shut.classList.remove(SHUT);
  };
  doc.addEventListener("keydown", onKey);
  doc.addEventListener("focusout", onFocusOut);
  doc.addEventListener("pointerdown", onPointer);
  return () => {
    doc.removeEventListener("keydown", onKey);
    doc.removeEventListener("focusout", onFocusOut);
    doc.removeEventListener("pointerdown", onPointer);
  };
}
