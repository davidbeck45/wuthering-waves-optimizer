// Wuthering Tools+ — "Since your last visit" on /account (batch 31, journeys "What is missing" 5): which record of the
// player's figures (src/sim/numbersLog/) they had already seen when they were last here. The mark moves when they
// leave the page; a reload in the same tab keeps comparing with the visit before, so the line does not vanish under
// their thumb. One number, the record's time: no figure is stored twice.
export const LAST_VISIT_KEY = "wtplus:account:lastSeenRecord";
const TAB_KEY = "wtplus:account:visitBase";

const numberIn = (raw: string | null): number | null => {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? n : null;
};

/** The newest record this browser had shown on the last visit; null on a first visit (nothing to compare with). */
export function visitBase(): number | null {
  try {
    const tab = sessionStorage.getItem(TAB_KEY);
    if (tab !== null) return numberIn(tab);
    const base = numberIn(localStorage.getItem(LAST_VISIT_KEY));
    sessionStorage.setItem(TAB_KEY, String(base ?? 0));
    return base;
  } catch {
    return null;
  }
}

/** The player leaves /account having seen the record of `at`. */
export function markVisit(at: number | null | undefined): void {
  if (!at) return;
  try {
    localStorage.setItem(LAST_VISIT_KEY, String(at));
  } catch {
    /* storage unavailable: no line next time */
  }
}
