// Wuthering Tools+ — the /account echo check's cache ("Check my echoes", echoCheck.ts). The check is heavy (an
// optimizer run per character), so it runs on demand and is kept: module memory (coming back to the
// page) and sessionStorage (a reload), and saved in this browser as the ranking is (persist/savedResults.ts: a new tab,
// tomorrow), keyed by the roster ranking's fingerprint (every character, echo and team the
// scoring reads) plus an inventory fingerprint (the echoes and who wears them, which the ranking's hash does not
// read) and the run's settings (Build my team's switches, the wuwa_calc commit). Any edit moves a key, and a stale
// entry is simply never read. A cancelled check is never kept. The investCache pattern.
import { cyrb53, stableStringify } from "../myRankings/rankingCache";
import { onSavedResultsCleared, savedSlot, tabCopyStamp } from "../persist/savedResults";
import type { EchoCheck } from "./echoCheck";

/** bump when EchoUpgrade's shape or the check's rules change; 4: an ER need out of reach keeps the most damage of the
 *  builds tied on the most ER, so a tab's older rows name another build than the one /build-team now gives; 5: a row on a
 *  preset names the team it was scored on, which /build-team prints */
export const ECHO_CHECK_CACHE_VERSION = 5;
export const ECHO_CHECK_CACHE_KEY = "wtplus:account:echoCheck";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const sessionStore = (): StorageLike | null => {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
};

/** A hash of the inventory as Build my team reads it: every echo and the `equipped` map (who wears what). */
export function inventoryFingerprint(echoes: unknown, equipped: unknown): string {
  const data = stableStringify({ echoes: echoes ?? [], equipped: equipped ?? {} });
  return `${cyrb53(data)}:${data.length.toString(36)}`;
}

/** What a check reads: ranking fingerprint · inventory fingerprint · the run's settings (any value; hashed). The saved
 *  copy's fingerprint; its version and the build are the slot's own. */
export function echoCheckFingerprint(rankingFingerprint: string, inventoryFp: string, settings: unknown = null): string {
  return `${rankingFingerprint}|inv:${inventoryFp}|s:${cyrb53(stableStringify(settings))}`;
}

/** The tab copy's key. */
export function echoCheckKey(rankingFingerprint: string, inventoryFp: string, settings: unknown = null): string {
  return `e${ECHO_CHECK_CACHE_VERSION}:${tabCopyStamp()}:${echoCheckFingerprint(rankingFingerprint, inventoryFp, settings)}`;
}

const isCheck = (value: unknown): boolean => {
  const c = value as EchoCheck | null | undefined;
  return !!c && !c.cancelled && [c.items, c.best, c.skipped, c.errors].every(Array.isArray);
};
/** the browser-wide copy (IndexedDB) of a check that fully scored */
export const savedChecks = savedSlot<EchoCheck>("echoCheck", ECHO_CHECK_CACHE_VERSION, isCheck);

let memory: { key: string; check: EchoCheck } | null = null;

export function readCachedEchoCheck(key: string, storage: StorageLike | null = sessionStore()): EchoCheck | null {
  if (memory?.key === key) return memory.check;
  if (!storage) return null;
  try {
    const entry = JSON.parse(storage.getItem(ECHO_CHECK_CACHE_KEY) ?? "null") as { key?: string; check?: EchoCheck } | null;
    const c = entry?.check;
    if (entry?.key !== key || !c || !isCheck(c)) return null;
    memory = { key, check: c };
    return c;
  } catch {
    return null;
  }
}

/** Keep a finished check (a cancelled one never); false when sessionStorage refused it (memory still holds it). */
export function writeCachedEchoCheck(key: string, check: EchoCheck, storage: StorageLike | null = sessionStore()): boolean {
  if (check.cancelled) return false;
  memory = { key, check };
  if (!storage) return false;
  try {
    storage.setItem(ECHO_CHECK_CACHE_KEY, JSON.stringify({ key, check }));
    return true;
  } catch {
    try {
      storage.removeItem(ECHO_CHECK_CACHE_KEY);
    } catch {
      /* nothing to do */
    }
    return false;
  }
}

export function clearEchoCheckMemory(): void {
  memory = null;
}

// Settings › Clear saved results: this tab's copies go too
onSavedResultsCleared(() => {
  memory = null;
  try {
    sessionStore()?.removeItem(ECHO_CHECK_CACHE_KEY);
  } catch {
    /* nothing to do */
  }
});
