// Wuthering Tools+ — /today reads what the account's other pages already worked out and saved (batch 21, ideas-05).
// Nothing here scores anything: no engine, no worker. The invest plan /account saved in this browser
// (account/investCache.ts, IndexedDB, filed under the roster ranking's fingerprint) is shown only when that fingerprint
// is the account as it is now; otherwise the card says where it is worked out. This module imports types only from the
// engine side (investPlan.ts pulls the engine in): the few words it needs are written here.
import type { InvestItem, InvestKind, InvestPlan } from "../account/investPlan";

/** how many items the card lists */
export const TOP_ITEMS = 3;
/** a gain under this reads as nothing (account/investPlan.ts MIN_GAIN, 0.05 %) */
const MIN_GAIN = 0.0005;

export interface PlanRow {
  id: string;
  characterId: string;
  /** "Sequence 3", "Stringmaster R1 → R2", "Switch to Stringmaster R1", "Crit Rate roll" */
  change: string;
  /** a fraction: 0.056 = +5.6 % */
  gain: number;
  /** what the gain is measured on: the character's strongest fieldable team, or their own best rotation */
  scope: "team" | "own";
  /** where the row opens: the character's drawer on /account, which shows the item */
  to: string;
}

export type InvestLine =
  /** no set-up character: the card is not shown at all (an empty browser sees /today as before) */
  | { state: "none" }
  /** the saved read is on its way from IndexedDB */
  | { state: "reading" }
  /** set up, but no plan was saved for the account as it is now (never computed, or computed before a change) */
  | { state: "missing" }
  /** the saved plan for this account has nothing left to gain */
  | { state: "nothing"; savedAt: number }
  | { state: "ok"; rows: PlanRow[]; savedAt: number };

const KIND_WORD: Record<InvestKind, string> = { sequence: "Sequence", refine: "Refinement", weapon: "Weapon", substat: "Echo roll" };

/** The change in a few words, the way /account's list tags it. */
export function changeText(item: Pick<InvestItem, "kind" | "from" | "to" | "label">): string {
  if (item.kind === "sequence") return `Sequence ${String(item.to).replace(/^S/, "")}`;
  if (item.kind === "refine") return `${item.from} → ${/R\d$/.exec(item.to)?.[0] ?? item.to}`;
  if (item.kind === "weapon") return `Switch to ${item.label}`;
  if (item.kind === "substat") return `${item.label.replace(/ [+].*$/, "")} roll`;
  return KIND_WORD[item.kind as InvestKind] ?? item.label;
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** The top items in /account's own order ("by team" is its default: the gain on the strongest team the character can
 *  field, a support's own damage saying little; items without a team figure after, by their own gain). */
export function topItems(items: readonly InvestItem[], by: "team" | "own" = "team", n = TOP_ITEMS): PlanRow[] {
  const rows: PlanRow[] = [];
  for (const item of items) {
    if (!item || typeof item.characterId !== "string" || !finite(item.gain)) continue;
    const team = by === "team" && item.team && finite(item.team.gain) ? item.team.gain : null;
    const gain = team ?? item.gain;
    if (gain < MIN_GAIN) continue;
    rows.push({
      id: String(item.id),
      characterId: item.characterId,
      change: changeText(item),
      gain,
      scope: team != null ? "team" : "own",
      to: `/account?focus=${encodeURIComponent(item.characterId)}`,
    });
  }
  rows.sort((a, b) => (a.scope === b.scope ? b.gain - a.gain || a.id.localeCompare(b.id) : a.scope === "team" ? -1 : 1));
  return rows.slice(0, n);
}

/** What the card says, from the set-up count and the saved read (undefined = still reading, null = no match). */
export function investLineOf(
  setUp: number,
  saved: { plan: Pick<InvestPlan, "items">; savedAt: number } | null | undefined,
  by: "team" | "own" = "team",
): InvestLine {
  if (!setUp) return { state: "none" };
  if (saved === undefined) return { state: "reading" };
  if (!saved || !Array.isArray(saved.plan?.items) || !finite(saved.savedAt)) return { state: "missing" };
  const rows = topItems(saved.plan.items, by);
  return rows.length ? { state: "ok", rows, savedAt: saved.savedAt } : { state: "nothing", savedAt: saved.savedAt };
}

/** /account's "Rank by" choice (account/accountView.ts PREFS_KEY), read without importing that module. */
export function investByOf(raw: string | null): "team" | "own" {
  try {
    return (JSON.parse(raw ?? "null") as { investBy?: string } | null)?.investBy === "own" ? "own" : "team";
  } catch {
    return "team";
  }
}

// ── the Tower check's last answer (ideas-08): what /endgame kept (endgame/useToa.ts CHECK_KEY) ──

/** A kept Tower check and `fp`, the account fingerprint it was made on (accountFingerprint.ts; null for a check kept
 *  before batch 21, or when it could not be read) */
export type KeptToaCheck = { season?: unknown; computedAt?: unknown; results?: unknown; fp?: string | null };

/** endgame/useToa.ts CHECK_KEY, written here so /today reads it without loading the endgame page's code; a test holds
 *  the two together */
export const TOA_CHECK_KEY = "wtplus:endgame:check";

/** The kept Tower check, read the way /endgame reads it (useToa.ts readStoredCheck), synchronously at the first paint
 *  (the line then never arrives late and pushes the cards under it); null for none, junk, or a storage that throws. */
export function readToaCheck(storage: Pick<Storage, "getItem"> | null): KeptToaCheck | null {
  try {
    const p = JSON.parse(storage?.getItem(TOA_CHECK_KEY) ?? "null");
    return p?.v === 1 && p.check?.key && Array.isArray(p.check.results) ? { ...p.check, fp: typeof p.fp === "string" ? p.fp : null } : null;
  } catch {
    return null;
  }
}

export type ToaLine =
  | { state: "none" }
  /** this season's check: floors where at least one of the teams it timed beats the 300 s clock */
  | { state: "current"; cleared: number; floors: number; computedAt: number }
  /** a check from an older season */
  | { state: "old"; season: number }
  /** this season's check, made on another state of the account (or before checks named their account): no count */
  | { state: "changed" };

/** What the Endgame card says under the Tower row, from the kept check and the season running now. */
export function toaLineOf(
  check: KeptToaCheck | null | undefined,
  season: number | null | undefined,
  /** the account's fingerprint now, read only for a check of this season (it hashes the account) */
  fpNow: () => string | null = () => null,
): ToaLine {
  if (!check || !Array.isArray(check.results) || typeof check.season !== "number" || season == null) return { state: "none" };
  if (check.season !== season) return check.season < season ? { state: "old", season } : { state: "none" };
  const floors = new Set<string>();
  const cleared = new Set<string>();
  for (const r of check.results as Array<{ floorId?: unknown; seconds?: unknown; error?: unknown }>) {
    if (!r || typeof r.floorId !== "string") continue;
    floors.add(r.floorId);
    if (!r.error && typeof r.seconds === "number" && Number.isFinite(r.seconds)) cleared.add(r.floorId);
  }
  if (!floors.size || !finite(check.computedAt)) return { state: "none" };
  // a count is only vouched for on the account it was made on (journeys J1: /endgame refuses such a check too)
  if (!check.fp || check.fp !== fpNow()) return { state: "changed" };
  return { state: "current", cleared: cleared.size, floors: floors.size, computedAt: check.computedAt };
}
