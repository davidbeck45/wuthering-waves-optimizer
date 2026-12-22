// Wuthering Tools+ — Tab stays inside the calculator's sheets on a phone (batch 31, audit a11y-10).
//
// Ryan's Damage and character sheets say aria-modal but let Tab walk on into the page behind. When one appears it is
// handed to the site's own openModalSheet (a11y/modalSheet.ts). The whole `.command-sheet` counts as the sheet, so a
// press on the dim beside it still closes it.
import { ref } from "vue";
import { openModalSheet, type ModalSheetHandle } from "../a11y/modalSheet";

export const SHEET = ".command-sheet";
/** a sheet is up: Back on a phone closes it instead of leaving the calculator (../shell/calculatorScreen.ts) */
export const sheetUp = ref(false);
let open: { sheet: HTMLElement; handle: ModalSheetHandle; watch: MutationObserver } | null = null;

export function releaseSheet(): void {
  if (!open) return;
  const { handle, watch } = open;
  open = null;
  sheetUp.value = false;
  watch.disconnect();
  handle.release();
}

const leaving = (sheet: Element): boolean => sheet.classList.contains("command-sheet-leave-active");

/** Called when the page changed: takes hold of a sheet that opened, lets go of one that left. */
export function holdSheet(doc: Document): void {
  const sheet = doc.querySelector<HTMLElement>(SHEET);
  if (open && open.sheet !== sheet) releaseSheet();
  if (open || !sheet || leaving(sheet)) return;
  const closeButton = (): HTMLElement | null => sheet.querySelector<HTMLElement>("[data-test-command-sheet-close]");
  const section = sheet.querySelector("[data-test-command-sheet-section]")?.getAttribute("data-test-command-sheet-section");
  const opener = doc.querySelector<HTMLElement>(
    section === "damage" ? "[data-test-live-result-bar-sheet-open]" : ".command-bar button[aria-haspopup='dialog'][aria-expanded='true']",
  );
  const handle = openModalSheet(
    sheet,
    () => {
      // his own Escape on the sheet may have closed it already
      if (!leaving(sheet)) closeButton()?.click();
    },
    { initialFocus: closeButton, fallbackFocus: () => opener },
  );
  // it slides out for 200 ms after closing: the page behind works again at once
  const watch = new MutationObserver(() => {
    if (leaving(sheet)) releaseSheet();
  });
  watch.observe(sheet, { attributes: true, attributeFilter: ["class"] });
  open = { sheet, handle, watch };
  sheetUp.value = true;
}

/** Closes the open sheet by its own ✕. */
export function closeSheet(): void {
  open?.sheet.querySelector<HTMLElement>("[data-test-command-sheet-close]")?.click();
}
