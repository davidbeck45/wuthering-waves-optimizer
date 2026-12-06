// Wuthering Tools+ — Echo Lab and the inventory it was opened from (batch 21, lane f-char).
//
// The Verdicts tab's "‹ Inventory" link: /inventory keeps its search, filters and page in the address
// (inventoryQuality/useInventoryQueryState.ts), so when the player came here from a filtered list the link returns to
// that list as they left it, read from the router's own record of the page before (`history.state.back`, which
// vue-router keeps through Echo Lab's replace() of its own query). Anything else (another page, a bare /inventory, an
// address that is not the inventory's) gives the plain /inventory.

/** Where "‹ Inventory" goes: the inventory address the player came from, with its query; else "/inventory". */
export function inventoryBackLink(back: unknown): string {
  if (typeof back !== "string") return "/inventory";
  const m = /^\/inventory(\?[^#]*)?(#.*)?$/.exec(back);
  return m && m[1] && m[1].length > 1 ? `/inventory${m[1]}` : "/inventory";
}

/** The page before, as vue-router recorded it in the history entry (null outside a browser or when refused). */
export function previousPath(): unknown {
  try {
    return typeof window === "undefined" ? null : (window.history.state as { back?: unknown } | null)?.back ?? null;
  } catch {
    return null;
  }
}
