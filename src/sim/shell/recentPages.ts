// Wuthering Tools+: the pages opened last, for the top of the empty search list (paletteItems.ts `recent`). Page paths
// only, newest first; the palette shows the ones it knows.
export const RECENT_PAGES_KEY = "wtplus:palette:recent";
const KEPT = 6;

export function readRecentPages(storage: Storage | undefined = globalThis.localStorage): string[] {
  try {
    const list: unknown = JSON.parse(storage?.getItem(RECENT_PAGES_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === "string").slice(0, KEPT) : [];
  } catch {
    return [];
  }
}

export function noteRecentPage(path: string, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(RECENT_PAGES_KEY, JSON.stringify([path, ...readRecentPages(storage).filter((p) => p !== path)].slice(0, KEPT)));
  } catch {
    /* a full or blocked browser: the list starts with the pages in menu order */
  }
}
