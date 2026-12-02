/**
 * Riley's page/tabs.ts (since his 97e3b9d) moves focus along any `[role="tab"]` of a `[role="tablist"]` on ArrowLeft /
 * ArrowRight / Home / End, from one `keydown` listener on the window, and cancels the key's default. That listener stays
 * for the rest of the session once /rankings has loaded his team page, and it reaches the whole app: DaisyUI's radio
 * tabs (`<input type="radio" role="tab">`, Ryan's Echo presets and Forte details) switch on the arrow keys natively, and
 * with the default cancelled the arrows only moved the focus ring and the tab never changed.
 *
 * The guard is a window `keydown` listener registered before his module loads, so it runs first among the window's own
 * listeners; for an arrow on an app radio tab it stops only the window's later listeners (`stopImmediatePropagation`
 * on the window, the last node of the event's path: every listener on the page itself has already run). His own tabs,
 * inside `.skittle-root`, and button tabs anywhere are left to him.
 */
const ARROWS = new Set(["ArrowLeft", "ArrowRight"]);

/** Whether `e` is an arrow key on an app radio tab, which his tabs.ts listener must not see. */
export function isAppRadioTabArrow(e: Pick<KeyboardEvent, "key" | "target">): boolean {
  if (!ARROWS.has(e.key)) return false;
  const t = e.target as Element | null;
  if (!t?.matches?.('input[type="radio"][role="tab"]')) return false;
  return !t.closest(".skittle-root");
}

let guarded = false;
/** Install once, before `@skittle/page/detail` (which imports his tabs.ts) is first imported. */
export function guardRadioTabs(win: Window = window): void {
  if (guarded) return;
  guarded = true;
  win.addEventListener("keydown", (e) => {
    if (isAppRadioTabArrow(e)) e.stopImmediatePropagation();
  });
}
