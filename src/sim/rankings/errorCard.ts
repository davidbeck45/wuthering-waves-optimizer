// Wuthering Tools+ — Riley's error box as a card (batch 31).
//
// Riley's loading.ts puts every error into the one loading box and lifts it over the whole window (layer.ts): one team of
// 145 that could not be solved left the list behind a blur for good, the raw message first and nothing to press. Here it
// is a card at the foot of the window (skittle-theme.css): what happened, Reload, Close, the message under "Details". The
// page behind it stays usable. Both hosts of the box, rankings/controller.ts and rileyPages/controller.ts, take this
// markup; Riley's code finds `.loading-error` in it as before.
export const ERROR_CARD = `
    <p class="wt-error-hint" role="alert"><b>Something went wrong while working out the teams.</b> Reload the page to try again.</p>
    <details class="wt-error-more"><summary>Details</summary><pre class="loading-error" hidden></pre></details>
    <div class="wt-error-actions">
      <button type="button" class="plus-btn" data-wt-error="reload">Reload the page</button>
      <button type="button" class="plus-btn plus-btn--ghost" data-wt-error="close">Close</button>
    </div>`;

/** Told on `document` when the card was closed: the page's header reads the run again (rankings/controller.ts). */
export const ERROR_CLOSED = "wt-error-closed";

/** Close is for a card with something behind it. When Riley's files never came there is no list to go back to: closed,
 *  the page stood empty with nothing to press. Such a card is all there is, so it stands in the middle of the empty page
 *  (`data-wt-alone`, skittle-theme.css) and not at its foot, over the page's own links. */
export function offerClose(box: HTMLElement, offered: boolean): void {
  const close = box.querySelector<HTMLElement>('[data-wt-error="close"]');
  if (close) close.style.display = offered ? "" : "none";
  box.toggleAttribute("data-wt-alone", !offered);
}

/** Take the message off the box, which makes it Riley's progress box again. Riley's loading.ts writes the message whole
 *  each time and hides no box with one up, so one the app wrote (`showBootError`, before Riley's files came) stayed over
 *  the full list when the page was opened again and all went well. */
export function dropErrorMessage(box: HTMLElement): void {
  const message = box.querySelector<HTMLElement>(".loading-error");
  if (!message) return;
  message.hidden = true;
  message.textContent = "";
}

/** Take the card down: back into the page it came from, hidden, or docked again while teams are still being worked out. */
export function closeErrorCard(box: HTMLElement): void {
  dropErrorMessage(box);
  if (box.hasAttribute("popover")) {
    box.hidePopover?.();
    box.removeAttribute("popover"); // a popover that is not open is never drawn, and the docked box is this same element
  }
  const root = document.querySelector<HTMLElement>(".skittle-root");
  if (root && box.parentElement !== root) root.appendChild(box);
  if (!root?.classList.contains("wt-sofar")) box.hidden = true;
  document.dispatchEvent(new Event(ERROR_CLOSED));
}

/** One listener for the box wherever it stands: Riley's page takes it to <body> and the app takes it back. */
function onPress(event: Event): void {
  const button = (event.target as Element | null)?.closest?.<HTMLElement>("#loading [data-wt-error]");
  if (!button) return;
  if (button.dataset.wtError === "reload") window.location.reload();
  else closeErrorCard(button.closest<HTMLElement>("#loading")!);
}
if (typeof document !== "undefined") document.addEventListener("click", onPress);
