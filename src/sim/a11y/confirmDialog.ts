// Wuthering Tools+: Ryan's confirm question (ConfirmDialog.vue) from outside (batch 31, a11y-14). It opened with the
// keyboard on its full-screen backdrop button, where no ring shows, and had no name. When it opens, the focus goes to
// Cancel (Enter there changes nothing, as before), the dialog takes its heading as its name, and the backdrop leaves the
// Tab order and the reading order: Escape and Cancel do what it does. PlusShell calls this whenever a dialog changes.
export function dressConfirmDialog(doc: Document): void {
  const dialog = doc.querySelector<HTMLElement>("dialog.confirm-dialog[open]");
  const box = dialog?.querySelector(".modal-box");
  if (!dialog || !box) return;
  const message = box.querySelector("p");
  const heading = box.querySelector("h3") ?? message;
  if (heading) {
    heading.id = "wt-confirm-name";
    dialog.setAttribute("aria-labelledby", heading.id);
  }
  if (message && message !== heading) {
    message.id = "wt-confirm-text";
    dialog.setAttribute("aria-describedby", message.id);
  } else dialog.removeAttribute("aria-describedby");
  const backdrop = dialog.querySelector<HTMLElement>(".modal-backdrop button");
  const active = doc.activeElement;
  // only from the places the browser put it: a person may have moved already
  if (active === backdrop || active === dialog || active === doc.body) {
    box.querySelector<HTMLElement>(".modal-action > button:not(.me-auto)")?.focus();
  }
  backdrop?.setAttribute("tabindex", "-1");
  backdrop?.setAttribute("aria-hidden", "true");
}
