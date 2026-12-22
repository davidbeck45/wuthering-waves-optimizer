// Wuthering Tools+: Ryan's confirm question (ConfirmDialog.vue) from outside (batch 31, a11y-14). It opened with the
// keyboard on its full-screen backdrop button, where no ring shows, and had no name. When it opens, the focus goes to
// Cancel (Enter there changes nothing, as before), the dialog takes its heading as its name, and the backdrop leaves the
// Tab order and the reading order: Escape and Cancel do what it does. PlusShell calls this whenever a dialog changes.
//
// The dialog fades in, `visibility` with it, and until its first frame is drawn everything in it counts as hidden: the
// browser refuses Cancel the focus and leaves it on <body>. Where drawing is slow (GitHub's runner has no graphics card,
// 2026-12-22) that frame came after the one try made here, and the question stood there with the focus nowhere. So Cancel
// is tried again until it has the focus, a person moved it, or the question is gone.
const RETRY_MS = 50;
const RETRIES = 40;

function focusCancel(doc: Document, dialog: HTMLElement, retries = RETRIES): void {
  if (!dialog.isConnected || !dialog.hasAttribute("open")) return;
  const active = doc.activeElement;
  // only from the places the browser put it: a person may have moved already
  if (active && active !== doc.body && active !== dialog && active !== dialog.querySelector(".modal-backdrop button")) return;
  const cancel = dialog.querySelector<HTMLElement>(".modal-action > button:not(.me-auto)");
  if (!cancel) return;
  cancel.focus();
  if (doc.activeElement !== cancel && retries > 0) setTimeout(() => focusCancel(doc, dialog, retries - 1), RETRY_MS);
}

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
  focusCancel(doc, dialog);
  backdrop?.setAttribute("tabindex", "-1");
  backdrop?.setAttribute("aria-hidden", "true");
}
