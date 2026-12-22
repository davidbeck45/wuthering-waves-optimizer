// Wuthering Tools+ — asks before "Reset" takes an echo off (batch 31, audit ryan-04).
//
// On the calculator's Echoes section Reset sits between Edit and Saved on every echo, and one press empties the slot:
// the damage halves, nothing says why, and the player has to find that echo again among hundreds. The press is held
// here, the app's own confirm dialog asks, and on "Take off" the same button is pressed again and let through. An
// empty slot has nothing to lose and resets at once.
import { appConfirm, type Ask } from "./actionDeleteGuard";

export const RESET = "[data-test-echo-item-reset]";
const TILE = "[data-test-echo-item]";

/** The echo a Reset would take off: its name, and whether the inventory has it too. Null for an empty slot. */
export function equippedEcho(button: Element): { name: string; saved: boolean } | null {
  const tile = button.closest(TILE);
  if (!tile || tile.querySelector(".echo__item__image--empty")) return null;
  const name = tile.querySelector("span.font-bold.truncate")?.textContent?.replace(/\s+/g, " ").trim();
  // his Save button is switched off ("Saved") exactly while the echo is in the inventory
  const saved = tile.querySelector<HTMLButtonElement>("[data-test-echo-item-save]")?.disabled === true;
  return { name: name || "this echo", saved };
}

/** Installed once from installCalculatorPlus(). Returns its undo. */
export function installEchoResetGuard(
  doc: Document | undefined = typeof document === "undefined" ? undefined : document,
  ask: () => Promise<Ask> = appConfirm,
): () => void {
  if (!doc) return () => {};
  const letThrough = new WeakSet<Element>();
  const onPress = (event: Event): void => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>(RESET) : null;
    if (!button || letThrough.delete(button)) return;
    const echo = equippedEcho(button);
    if (!echo) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void ask()
      .then((confirm) =>
        confirm(echo.saved ? "It stays in your inventory." : "It is not saved in your inventory, so its stats are lost.", {
          title: `Take ${echo.name} off?`,
          confirmLabel: "Take off",
          variant: "error",
        }),
      )
      .then((yes) => {
        if (!button.isConnected) return;
        if (yes) {
          letThrough.add(button);
          button.click();
        }
        button.focus(); // the dialog hands focus back to <body>
      })
      .catch(() => {});
  };
  doc.addEventListener("click", onPress, true);
  return () => doc.removeEventListener("click", onPress, true);
}
