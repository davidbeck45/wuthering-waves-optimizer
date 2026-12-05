// Wuthering Tools+ — on a phone, the press that closes a menu of the echo editor does nothing else (phone.css § 47 b).
//
// Up to 768 px a menu of Ryan's AppRichSelect inside the echo editor (Inventory's Add echo sheet, an expanded echo tile
// of the calculator) is a list at the foot of the screen, the rest dimmed by the editor's own ::after while it is open.
// His select closes on the press (a pointerdown outside it), and the dim goes with it; the click a finger makes comes
// at the lift, on whatever lies under it by then: a tap meant to close the menu pressed Find (the picker opened), set
// Rank, or reached the page's scrim, which closes the sheet. A press on the dim (its target is the editor itself) while
// a menu is open arms this guard, and the one click that follows is eaten. The next press, a key, a cancelled touch
// (the press became a scroll) or 1.5 s disarm it, so a quick next tap is a tap.
//
// The first version kept the dim 0.45 s after closing instead (CSS alone): the second check of 2026-12-04 found it ate
// a quick next tap (choose a substat, tap the next one) and still let through a press held longer than 0.45 s.

/** The echo editors whose menus are a list at the foot of a phone's screen (phone.css § 47 b). */
export const MENU_HOSTS = ".echo-edit-panel[data-test-echo-edit-panel], .echo__tile[data-test-echo-item]";
const OPEN_MENU = ".app-rich-select.dropdown-open";
/** phone.css § 47 b's own width, his sheet's */
const PHONE = "(max-width: 768px)";
export const ARMED_FOR_MS = 1500;

const isElement = (target: EventTarget | null): target is Element =>
  !!target &&
  typeof (target as Element).matches === "function" &&
  typeof (target as Element).querySelector === "function";

export function installMenuTapGuard(win: Window = window, now: () => number = Date.now): () => void {
  let armedAt: number | null = null;

  const press = (event: Event): void => {
    armedAt = null;
    const target = event.target;
    if (!isElement(target) || !target.matches(MENU_HOSTS) || !target.querySelector(OPEN_MENU)) return;
    if (typeof win.matchMedia === "function" && !win.matchMedia(PHONE).matches) return;
    armedAt = now();
  };
  const disarm = (): void => {
    armedAt = null;
  };
  const click = (event: Event): void => {
    if (armedAt === null) return;
    const fresh = now() - armedAt <= ARMED_FOR_MS;
    armedAt = null;
    if (!fresh) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  // capture on the window: before his select's own document listener, and before any element's click handler
  win.addEventListener("pointerdown", press, true);
  win.addEventListener("pointercancel", disarm, true);
  win.addEventListener("keydown", disarm, true);
  win.addEventListener("click", click, true);
  return () => {
    win.removeEventListener("pointerdown", press, true);
    win.removeEventListener("pointercancel", disarm, true);
    win.removeEventListener("keydown", disarm, true);
    win.removeEventListener("click", click, true);
  };
}
