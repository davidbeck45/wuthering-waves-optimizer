// Wuthering Tools+ (batch 21, inventory-07): "Add echo" in Ryan's inventory saves a blank echo at once and opens the
// edit panel on it; the panel saves live and has no Cancel, so closing it with nothing chosen left an empty echo
// behind ("Incomplete echoes" went up by one each time). This watcher removes such an echo when the panel closes, and
// nothing else:
//   - only an echo this page added while it was open (an echo that arrived blank through saveEcho with a new id),
//   - only when the edit panel closes (the v3 panel, [data-test-echo-edit-panel], leaves the page),
//   - only when the echo is still blank in every field (isBlankEcho: no echo, cost, set, main stat, rarity change,
//     substat type or value, or any other field Ryan or plus adds later).
// The classic UI's editor has no such panel, so there it never fires.
import { useInventoryStore } from "../../stores/inventory";

const PANEL = "[data-test-echo-edit-panel]";

/** The fields "Add echo" creates, at the values it gives them (InventoryEchoesBrowser.vue createEcho). */
const BLANK_DEFAULTS: Record<string, unknown> = { rank: 5 };

/** True only when nothing has been chosen on this echo: every field other than its id is empty or at Add echo's
 *  default. A field this list does not know about counts as chosen when it holds anything. */
export function isBlankEcho(echo: Record<string, unknown> | null | undefined): boolean {
  if (!echo || typeof echo !== "object") return false;
  for (const [key, value] of Object.entries(echo)) {
    if (key === "echoId") continue;
    if (key in BLANK_DEFAULTS && value === BLANK_DEFAULTS[key]) continue;
    if (value === null || value === undefined || value === "") continue;
    return false;
  }
  return true;
}

/** Start watching; returns the stop function. Call from a component that lives as long as the inventory page. */
export function installDropBlankNewEcho(): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {};
  const store = useInventoryStore();
  const fresh = new Set<string>();

  const stopActions = store.$onAction(({ name, args, store: s }) => {
    if (name !== "saveEcho") return;
    const echo = args[0] as Record<string, unknown> | undefined;
    const id = typeof echo?.echoId === "string" ? echo.echoId : null;
    if (!id || !isBlankEcho(echo)) return;
    if ((s.echoes as Array<{ echoId: string }>).some((e) => e.echoId === id)) return;
    fresh.add(id);
  });

  let panelOpen = !!document.querySelector(PANEL);
  const observer = new MutationObserver(() => {
    const open = !!document.querySelector(PANEL);
    if (open === panelOpen) return;
    panelOpen = open;
    if (open || fresh.size === 0) return;
    for (const id of [...fresh]) {
      fresh.delete(id);
      const echo = (store.echoes as Array<Record<string, unknown>>).find((e) => e.echoId === id);
      if (echo && isBlankEcho(echo)) store.deleteEcho(id);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    stopActions();
    observer.disconnect();
    fresh.clear();
  };
}
