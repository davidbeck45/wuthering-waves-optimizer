// Wuthering Tools+ Echo Lab — what a player set in the list, kept with this entry of the browser's history (like the
// scroll place): Back from the calculator and a reload find it, a new visit starts fresh. The address carries the rest
// (?tab, ?show, ?echo). The router keeps keys it does not know when it replaces an entry.

export function entryState<T>(key: string): T | null {
  return typeof history === "undefined" ? null : ((history.state?.[key] as T | undefined) ?? null);
}

/** `value`: plain data (a reactive proxy cannot be kept: spread it) */
export function keepInEntry(key: string, value: unknown): void {
  try {
    history.replaceState({ ...history.state, [key]: value }, "");
  } catch {
    // Safari refuses more than a hundred of these in half a minute: Back then finds the list as it was a moment before
  }
}
