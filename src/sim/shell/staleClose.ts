// Wuthering Tools+: a dialog opened again at once keeps its new opening (2026-12-21).
//
// The browser reports that a <dialog> closed in a task of its own, a moment after close(). Opened again before that, the
// report of the old closing reached the page's handlers with the new opening on screen, and they took it for a press on
// Close: the echo picker (Ryan's AppModal.vue) emptied itself and left its frame standing, and a second question
// (ConfirmDialog.vue) answered itself with Cancel. Found by a browser test whose next press came in that moment; a busy
// phone could do it too.
//
// close() takes `open` off the dialog before it queues the report, so one that finds the dialog open is always such a late
// one and goes no further. `close` does not bubble, but on its way down it passes here, before any handler of the dialog's.
export function installStaleCloseGuard(doc: Document = document): () => void {
  const drop = (event: Event): void => {
    const el = event.target as HTMLDialogElement | null;
    if (el?.tagName === "DIALOG" && el.open) event.stopImmediatePropagation();
  };
  doc.addEventListener("close", drop, true);
  return () => doc.removeEventListener("close", drop, true);
}
