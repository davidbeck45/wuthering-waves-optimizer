// Wuthering Tools+ — Riley's error box as a card (batch 31).
//
// Riley's loading.ts puts every error into the one loading box and lifts it over the whole window (layer.ts): one team of
// 145 that could not be solved left the list behind a blur for good, the raw message first and nothing to press. Here it
// is a card at the foot of the window (skittle-theme.css): what happened, Reload, Close, the message under "Details". The
// page behind it stays usable. Both hosts of the box, rankings/controller.ts and rileyPages/controller.ts, take this
// markup; Riley's code finds `.loading-error` in it as before.
export const ERROR_CARD = `
    <p class="wt-error-hint"><b>Something went wrong while working out the teams.</b> Reload the page to try again.</p>
    <details class="wt-error-more"><summary>Details</summary><pre class="loading-error" hidden></pre></details>
    <div class="wt-error-actions">
      <button type="button" class="plus-btn" data-wt-error="reload">Reload the page</button>
      <button type="button" class="plus-btn plus-btn--ghost" data-wt-error="close">Close</button>
    </div>`;

/** Take the card down: back into the page it came from, hidden, or docked again while teams are still being worked out. */
export function closeErrorCard(box: HTMLElement): void {
  const message = box.querySelector<HTMLElement>(".loading-error");
  if (message) message.hidden = true;
  if (box.hasAttribute("popover")) {
    box.hidePopover?.();
    box.removeAttribute("popover"); // a popover that is not open is never drawn, and the docked box is this same element
  }
  const root = document.querySelector<HTMLElement>(".skittle-root");
  if (root && box.parentElement !== root) root.appendChild(box);
  if (!root?.classList.contains("wt-sofar")) box.hidden = true;
}

/** One listener for the box wherever it stands: Riley's page takes it to <body> and the app takes it back. */
function onPress(event: Event): void {
  const button = (event.target as Element | null)?.closest?.<HTMLElement>("#loading [data-wt-error]");
  if (!button) return;
  if (button.dataset.wtError === "reload") window.location.reload();
  else closeErrorCard(button.closest<HTMLElement>("#loading")!);
}
if (typeof document !== "undefined") document.addEventListener("click", onPress);
