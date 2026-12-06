// Wuthering Tools+ — "Hide until it changes" for /account's buff-conflict notice (batch 21, account-01). The page
// remembers WHICH conflicts were on screen when the player hid them (their ids, sorted, joined), not a yes/no: a new
// pair, or one the player fixed, changes the signature and the notice comes back.

export const CONFLICTS_HIDDEN_KEY = "wtplus:buffConflicts:hidden";

/** what the notice said, as one string: the same set of conflicts in any order gives the same signature */
export function conflictSignature(ids: readonly string[]): string {
  return [...new Set(ids)].sort().join("\n");
}

/** hidden only while the stored signature is exactly the one on screen; nothing on screen is never "hidden" */
export function isHidden(signature: string, stored: string | null): boolean {
  return signature !== "" && stored === signature;
}

/** while the list is still being measured (it only grows): hidden when every pair so far is one of the stored ones */
export function hiddenSoFar(ids: readonly string[], stored: string | null): boolean {
  if (!stored || !ids.length) return false;
  const hid = new Set(stored.split("\n"));
  return ids.every((id) => hid.has(id));
}

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readHidden(): string | null {
  try {
    return storage()?.getItem(CONFLICTS_HIDDEN_KEY) ?? null;
  } catch {
    return null;
  }
}

export function writeHidden(signature: string | null): void {
  try {
    const s = storage();
    if (!s) return;
    if (signature) s.setItem(CONFLICTS_HIDDEN_KEY, signature);
    else s.removeItem(CONFLICTS_HIDDEN_KEY);
  } catch {
    /* storage unavailable: hidden for this visit only */
  }
}
