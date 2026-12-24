// Wuthering Tools+ — from "Equip" in Echo Lab to the place where the echo goes on (batch 36, day-04): the calculator's
// Echoes section with the slot's own picker open and this echo in it. "Slot 4, replaces Whiff Whaff" ended on the forte
// sliders, and the player had to remember both. Nothing is equipped here: the last press is the player's.
//
// Ryan's section has no address for a slot, so this presses what the player would: Browse on the slot, the echo's name
// into the picker's search. It waits for each of them (the calculator loads on the way in) and gives up the moment the
// player does something. The classic calculator has other tiles: there the section opens and that is all.
const FIELD = "input[data-test-workspace-echoes-browser-search]";
const HANDS = ["pointerdown", "keydown", "wheel"] as const;
const GIVE_UP_MS = 15_000;
/** the page after the one shown: more than twenty echoes of one name stand on several */
const NEXT_PAGE = ".join > [aria-current=page] + :not(:disabled)";
/** an open picker lists what matches at once; past this a filter kept from before is hiding the echo */
const HIDDEN_MS = 900;
const PAGE_MS = 300;

let stop: () => void = () => {};

export function openEchoPicker(slot: number, echoId: string, name: string): void {
  stop();
  const started = Date.now();
  let pressed = 0;
  let searched = 0;
  let cleared = false;
  const write = (field: HTMLInputElement, text: string): void => {
    field.value = text;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const search = (field: HTMLInputElement): void => {
    write(field, name);
    searched = Date.now();
  };
  const step = (): void => {
    if (Date.now() - started > GIVE_UP_MS) return stop();
    const field = document.querySelector<HTMLInputElement>(FIELD);
    const dialog = field?.closest("dialog");
    if (!field || !dialog?.open) {
      const browse = document.querySelector<HTMLElement>(`[data-test-echo-item-browse="${slot}"], [data-test-echo-slot="${slot}"] [data-test-echo-edit-browse]`);
      if (browse && Date.now() - pressed > 1_000) {
        pressed = Date.now();
        browse.click();
      }
      return;
    }
    if (!searched) return search(field);
    const use = dialog.querySelector<HTMLElement>(`[data-test-workspace-echoes-browser-use="${CSS.escape(echoId)}"]`);
    if (use) {
      const card = use.closest<HTMLElement>("[data-test-workspace-echoes-browser-list] > *");
      if (card) card.style.outline = "2px solid oklch(var(--p))";
      card?.scrollIntoView({ block: "center" });
      use.focus({ preventScroll: true });
      // the search was typed for the player: the next slot they open must not list this one echo's name only
      dialog.addEventListener("close", () => field.value === name && write(field, ""), { once: true });
      return stop();
    }
    const waited = Date.now() - searched;
    const next = waited < PAGE_MS ? null : dialog.querySelector<HTMLElement>(NEXT_PAGE);
    if (next) {
      searched = Date.now();
      return next.click();
    }
    if (waited < HIDDEN_MS) return;
    if (cleared) return stop();
    cleared = true;
    dialog.querySelector<HTMLElement>("[data-test-filter-panel-clear]")?.click();
    searched = 0;
  };
  const timer = setInterval(step, 100);
  stop = () => {
    clearInterval(timer);
    for (const type of HANDS) window.removeEventListener(type, stop, true);
    stop = () => {};
  };
  for (const type of HANDS) window.addEventListener(type, stop, { capture: true, passive: true });
}
