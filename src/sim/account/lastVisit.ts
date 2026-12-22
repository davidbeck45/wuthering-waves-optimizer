// Wuthering Tools+ — "Since your last visit" on /account (batch 31, journeys "What is missing" 5): which record of the
// player's figures (src/sim/numbersLog/) they had already seen when they were last here. The mark moves when they
// leave the page; a reload in the same tab, or coming back within half an hour, keeps comparing with the visit before,
// so the line does not vanish under their thumb. A phone keeps one tab for weeks: after a longer absence it is a new
// visit there too. One number, the record's time (the tab adds when the page was last left): no figure is stored twice.
export const LAST_VISIT_KEY = "wtplus:account:lastSeenRecord";
const TAB_KEY = "wtplus:account:visitBase";
const SAME_VISIT_MS = 30 * 60_000;

const numberIn = (raw: string | null): number | null => {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? n : null;
};

/** The newest record this browser had shown on the last visit; null on a first visit (nothing to compare with). */
export function visitBase(now = Date.now()): number | null {
  try {
    const tab = sessionStorage.getItem(TAB_KEY);
    const [seen, left] = (tab ?? "").split("|");
    if (left && now - Number(left) < SAME_VISIT_MS) {
      sessionStorage.setItem(TAB_KEY, `${seen}|${now}`);
      return numberIn(seen!);
    }
    const base = numberIn(localStorage.getItem(LAST_VISIT_KEY));
    sessionStorage.setItem(TAB_KEY, `${base ?? 0}|${now}`);
    return base;
  } catch {
    return null;
  }
}

/** The player leaves /account having seen the record of `at`. */
export function markVisit(at: number | null | undefined, now = Date.now()): void {
  try {
    const tab = sessionStorage.getItem(TAB_KEY);
    if (tab !== null) sessionStorage.setItem(TAB_KEY, `${tab.split("|")[0]}|${now}`);
    if (at) localStorage.setItem(LAST_VISIT_KEY, String(at));
  } catch {
    /* storage unavailable: no line next time */
  }
}
