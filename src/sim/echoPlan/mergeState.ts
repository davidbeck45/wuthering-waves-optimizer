// Wuthering Tools+ /echo-plan: two tabs open on the page share one saved plan (`wtplus:echoPlan:v1`). Each tab wrote
// its whole state on every change, so the second tab's first press put back the ticks as they were when it opened and
// the first tab's ticks were gone (batch 31, audit "states"). A write is now a three-way merge: what this tab last read
// or wrote (`base`), what it holds now (`ours`) and what the browser holds (`theirs`). A thing only one side changed
// keeps that change; a thing both changed keeps this tab's.
import type { EchoPlanState } from "./storage";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);

/** Same content, whatever the order of an object's keys. */
export function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameContent(v, b[i]));
  if (!isDict(a) || !isDict(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => sameContent(a[k], b[k]));
}

/** `whole`: the values of this object are taken whole, never mixed (a card's snapshot is one thing). */
function merge(base: unknown, ours: unknown, theirs: unknown, whole = false): unknown {
  if (sameContent(ours, base)) return theirs;
  if (sameContent(theirs, base)) return ours;
  if (Array.isArray(ours) && Array.isArray(theirs)) {
    const was = Array.isArray(base) ? base : [];
    const removed = was.filter((v) => !ours.includes(v) || !theirs.includes(v));
    return [...new Set([...ours, ...theirs])].filter((v) => !removed.includes(v));
  }
  if (isDict(ours) && isDict(theirs)) {
    const was = isDict(base) ? base : {};
    const out: Dict = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
      const pick = whole ? (sameContent(ours[k], was[k]) ? theirs[k] : ours[k]) : merge(was[k], ours[k], theirs[k]);
      if (pick !== undefined) out[k] = pick;
    }
    return out;
  }
  return ours;
}

/** This tab's plan with what another tab saved meanwhile. */
export function mergeStates(base: EchoPlanState, ours: EchoPlanState, theirs: EchoPlanState): EchoPlanState {
  const out = merge({ ...base, grid: null }, { ...ours, grid: null }, { ...theirs, grid: null }) as EchoPlanState;
  out.grid = merge(base.grid, ours.grid, theirs.grid, true) as EchoPlanState["grid"];
  out.planned = [...out.planned].sort();
  out.excluded = [...out.excluded].sort();
  // the later of two stamps: "since you set the plan (Dec 21)" names the last tick, whichever tab made it
  if (ours.savedAt && theirs.savedAt) out.savedAt = Math.max(ours.savedAt, theirs.savedAt);
  return out;
}
