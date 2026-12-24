// Wuthering Tools+ — which tier /rankings opens on when the link carries no hash: the one last picked in the account
// bar (My account or one of Riley's tiers, localStorage), else My account once the player has anything set up, else
// Riley's default. A link with a hash (a shared view, a team) opens as written.
//
// My account opens on a substat spread too: the one last picked there, else the player's own echoes once a resonator
// wears any (2026-12-24: the tier was kept and the spread was not, so every visit started on standard substats, with
// figures no other page shows). The spread belongs to My account: Riley's tiers run on Riley's standard one.

export const TIER_KEY = "wtplus:rankings:tier:v1";
export const SUBS_KEY = "wtplus:rankings:subs:v1";
const STANDARD = "standard";

type Store = Pick<Storage, "getItem" | "setItem">;
const storage = (): Store | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

const read = (key: string, store: Store | null): string | null => {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

/** Remember the tier the player picked (`mine`, a Riley code, or "" for his default S0R1). */
export function rememberTier(code: string, store: Store | null = storage()): void {
  try {
    store?.setItem(TIER_KEY, code);
  } catch {
    /* no storage */
  }
}

/** Remember the spread the player picked at My account (`sb=`: `m` own echoes, `h` high investment, "" standard). */
export function rememberSubs(code: string, store: Store | null = storage()): void {
  try {
    store?.setItem(SUBS_KEY, code || STANDARD);
  } catch {
    /* no storage */
  }
}

/** The `sb=` My account opens on, "" for the standard spread. `builtCount`: how many resonators wear echoes; with none
 *  the own spread is the standard one, so it is not asked for. */
export function mineSubs(builtCount: number, store: Store | null = storage()): string {
  const saved = read(SUBS_KEY, store) ?? "m";
  if (saved === "h") return "h";
  return saved === "m" && builtCount > 0 ? "m" : "";
}

/** The hash to open on, or null to leave the URL alone. */
export function initialTierHash(hash: string | null | undefined, ownedCount: number, builtCount: number, store: Store | null = storage()): string | null {
  const p = new URLSearchParams((hash ?? "").replace(/^#/, ""));
  // the app's own links to My account name no spread: they open as the page itself does. A team's link stays as written,
  // its figures are the ones it was shared with
  if (p.get("tc") === "mine" && !p.has("sb") && !p.has("t") && !p.has("team")) {
    const subs = mineSubs(builtCount, store);
    return subs ? `${hash!.startsWith("#") ? "" : "#"}${hash}&sb=${subs}` : null;
  }
  if (p.size) return null;
  const code = read(TIER_KEY, store) ?? (ownedCount > 0 ? "mine" : "");
  if (!/^[a-z0-9]+$/i.test(code)) return null;
  const subs = code === "mine" ? mineSubs(builtCount, store) : "";
  return `#tc=${code}${subs ? `&sb=${subs}` : ""}`;
}
