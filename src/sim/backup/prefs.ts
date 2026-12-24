// Wuthering Tools+ backups — how the site was set up, for a browser that has none of it yet (batch 36, seams-player 12).
//
// A new phone took the account from a backup and forgot the theme, the saved views, the Matrix pins and the server. A
// backup now carries those beside the account. They are not the account: they never make a backup by themselves (they
// are outside `contentHash`; only Back up now asks for them too), and a restore sets only the ones this browser does not
// have, so today's choices stay.
//
// The list is written out, not read from `STORAGE_RULES`: a device's own switches (the scanner's sound, "seen" marks,
// the pages opened last) stay with the device, a choice that names teams by id means nothing on its own, and Ryan's
// `settings` record travels as its theme alone. The assistant's key is a secret and its settings stay here with it.
import { STORAGE_RULES } from "../storage/deleteAccount";

const CARRIED = [
  "wtplus:convene:prefs", // the server, which Today and Convene share
  "wtplus:convene:plan",
  "wtplus:today:v1",
  "wtplus:endgame:prefs",
  "wtplus:matrix:prefs",
  "wtplus:rankings:views",
  "wtplus:rankings:tier:v1",
  "wtplus:rankings:subs:v1", // the tier's companion: a new phone kept My account and lost the substats picked beside it
  "wtplus:account:prefs",
  "wtplus:myRankings:prefs",
  "wtplus:weapons:prefs",
  "wtplus:weapons:custom",
  "wtplus:inventory:sort",
  "wtplus:rotation:v1",
  "wtplus:share:prefs",
  "wtplus:teamBuffs:auto",
  "wtplus:buildTeam:options:v1",
] as const;

/** only what the rules call a preference: a key that changes class drops out here by itself */
export const BACKUP_PREF_KEYS: readonly string[] = CARRIED.filter((key) => STORAGE_RULES.some((r) => r.key === key && r.area === "local" && r.backup === "preference"));
/** the theme's name in a backup: one field of Ryan's `settings` record */
export const THEME_PREF = "theme";
/** a settings record is a few hundred characters; anything far past that is not one */
const MAX_LENGTH = 40_000;

type Reader = Pick<Storage, "getItem">;
const themeOf = (storage: Reader): string | null => {
  try {
    const theme = (JSON.parse(storage.getItem("settings") ?? "null") as { config?: { theme?: unknown } } | null)?.config?.theme;
    return typeof theme === "string" && theme ? theme : null;
  } catch {
    return null;
  }
};

/** The preferences stored now: only the ones that are set. Never throws. */
export function capturePrefs(storage: Reader | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!storage) return out;
  for (const key of BACKUP_PREF_KEYS) {
    try {
      const value = storage.getItem(key);
      if (value && value.length <= MAX_LENGTH) out[key] = value;
    } catch {
      /* storage blocked: the backup says nothing about it */
    }
  }
  const theme = themeOf(storage);
  if (theme) out[THEME_PREF] = theme;
  return out;
}

/** The preferences a file lists, or {} : only the ones this build carries, whatever else the file names. */
export function prefsIn(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const known = [...BACKUP_PREF_KEYS, THEME_PREF];
  return Object.fromEntries(Object.entries(value).filter(([k, v]) => known.includes(k) && typeof v === "string" && v && v.length <= MAX_LENGTH)) as Record<string, string>;
}

/** The theme the site gives a browser that never chose one (Ryan's ThemeOptions.vue): the system's. It is written into
 *  `settings` on the first page opened, so a new browser is never without a theme. */
export function siteTheme(): string {
  return globalThis.window?.matchMedia?.("(prefers-color-scheme:dark)")?.matches ? "dark" : "light";
}

/** Sets the ones this browser does not have, and returns them. `unchosen`: a theme that counts as none here (a browser
 *  without an account, on the theme the site gave it). `setTheme` goes through the live settings store, whose
 *  next write would otherwise put the old record back. One that is refused is skipped: the site starts on its default. */
export function restorePrefs(prefs: Record<string, string>, storage: Pick<Storage, "getItem" | "setItem">, setTheme: (theme: string) => void, unchosen: string | null = null): string[] {
  const set: string[] = [];
  for (const [key, value] of Object.entries(prefsIn(prefs))) {
    try {
      if (key === THEME_PREF) {
        const now = themeOf(storage);
        if (now === value || (now !== null && now !== unchosen)) continue;
        setTheme(value);
      } else {
        if (storage.getItem(key) !== null) continue;
        storage.setItem(key, value);
      }
      set.push(key);
    } catch {
      /* full or blocked */
    }
  }
  return set;
}
