// Wuthering Tools+ — "Build your first resonator" opens the calculator's resonator picker (batch 36, newcomer-08): it only
// led to the calculator, which stood on Aemeath, and nothing there said where a resonator is picked.
//
// Ryan's picker has no address of its own, so the address carries what is wanted (`/?choose=resonator`, taken off again on
// arrival) and this presses the calculator's own portrait, as echoSlotPicker.ts does for an echo slot. It waits while the
// calculator loads and gives up the moment the player does something. The classic calculator has another portrait: there
// the calculator opens and that is all.
export const CHOOSE_RESONATOR_TO = "/?choose=resonator";

const PORTRAIT = "[data-test-workspace-avatar]";
const SEARCH = "[data-test-character-browser-search]";
const HANDS = ["pointerdown", "keydown", "wheel"] as const;
const GIVE_UP_MS = 15_000;
const AGAIN_MS = 1_500;

/** the address asks for the picker: the calculator, with `?choose=resonator` */
export function asksForResonator(to: { path: string; query: Record<string, unknown> }): boolean {
  return to.path === "/" && to.query.choose === "resonator";
}

let stop: () => void = () => {};

export function openResonatorPicker(): void {
  stop();
  const started = Date.now();
  let pressed = 0;
  const step = (): void => {
    if (Date.now() - started > GIVE_UP_MS || document.querySelector(SEARCH)?.closest("dialog")?.open) return stop();
    const portrait = document.querySelector<HTMLElement>(PORTRAIT);
    if (!portrait || Date.now() - pressed < AGAIN_MS) return;
    pressed = Date.now();
    portrait.click();
  };
  const timer = setInterval(step, 100);
  stop = () => {
    clearInterval(timer);
    for (const type of HANDS) window.removeEventListener(type, stop, true);
    stop = () => {};
  };
  for (const type of HANDS) window.addEventListener(type, stop, { capture: true, passive: true });
}
