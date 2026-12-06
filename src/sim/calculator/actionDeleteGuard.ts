// Wuthering Tools+ — asks before a customised rotation action is deleted (audit calc-07; batch 21).
//
// In Ryan's rotation editor "Delete" on an action is one press with no confirm and no undo
// (CalculatorRotationAction → CalculatorRotation.handleRemoveAction filters it out and saves). On a phone it sits in
// the card's top corner, a thumb away from the drag grip used to scroll and reorder. An action can carry hand-set
// stat bonuses and buff switches that took a while to set up.
//
// What this does: a capture-phase listener on the document. A press on an action's Delete whose card shows stat
// bonuses, buff chips or the "Customized" badge is held, the app's own confirm dialog asks, and on "Delete" the same button is pressed again
// and let through. A plain action (no chips) deletes at once, as before.
//
// Why no "Undo" toast (the audit's first choice): CalculatorRotation copies its actions into local state once, on
// mount, keyed by the rotation's id, and saves that copy on every later edit. Restoring the action from outside
// (through the character store) would be overwritten by the editor's next save, and the editor's state cannot be
// reached from outside in a production build. The audit names confirm-only as the fallback; this is it.

export const REMOVE = "[data-test-rotation-action-remove]";
const ACTION = ".rotation__action";
// Stat-bonus chips, buff chips, and the sync badge in its warning state ("Customized": the action has its own buff
// overrides, CalculatorRotationActionEditor)
const CUSTOM = [
  "[data-test-rotation-action-unified-chip-custom]",
  "[data-test-rotation-action-unified-chip-live]",
  "[data-test-rotation-action-sync-status].badge-warning",
].join(", ");

/** The action card the Delete belongs to, when it carries settings a player made by hand. */
export function customisedAction(button: Element): Element | null {
  const card = button.closest(ACTION);
  if (!card) return null;
  return card.querySelector(CUSTOM) ? card : null;
}

/** The action's name as its card shows it ("Basic Attack Stage 1"), for the question. */
export function actionName(card: Element): string {
  const name = card.querySelector(".rotation__action__info .name > span.items-center:not(.rotation__action-drag-handle)");
  return (name?.textContent ?? "").replace(/\s+/g, " ").trim();
}

export type Ask = (message: string, options: { title: string; confirmLabel: string; variant: "error" }) => Promise<boolean>;

async function appConfirm(): Promise<Ask> {
  const { useConfirm } = await import("../../composables/useConfirm");
  const { confirm } = useConfirm();
  return confirm;
}

/** Installed once from installCalculatorPlus(). Returns its undo. */
export function installActionDeleteGuard(
  doc: Document | undefined = typeof document === "undefined" ? undefined : document,
  ask: () => Promise<Ask> = appConfirm,
): () => void {
  if (!doc) return () => {};
  const letThrough = new WeakSet<Element>();
  const onPress = (event: Event) => {
    const button = event.target instanceof Element ? event.target.closest(REMOVE) : null;
    if (!button) return;
    if (letThrough.has(button)) {
      letThrough.delete(button);
      return;
    }
    const card = customisedAction(button);
    if (!card) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const name = actionName(card);
    void ask()
      .then((confirm) =>
        confirm(
          `${name ? `"${name}"` : "This action"} has stat bonuses or buff settings made by hand. Deleting it removes them too, and it cannot be undone.`,
          { title: "Delete action", confirmLabel: "Delete", variant: "error" },
        ),
      )
      .then((yes) => {
        if (!yes || !button.isConnected) return;
        letThrough.add(button);
        (button as HTMLElement).click();
      })
      .catch(() => {});
  };
  doc.addEventListener("click", onPress, true);
  return () => doc.removeEventListener("click", onPress, true);
}
