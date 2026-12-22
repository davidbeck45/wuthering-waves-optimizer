// Wuthering Tools+ — what a player types into Convene's Odds: the limits of each field, and the copy this browser keeps.
//
// The odds walk every wish 20,000 times on the page's own thread, and nothing limited the count: 1,600,000 Astrite held
// the page for a second and a half, and 160,000,000 (a few zeros too many) never came back. The fields therefore take
// a number a player can have, and nothing past it; an amount inside the limits is passed on exactly as it was typed.
//
// The amounts themselves are kept in this browser (nine or more fields were empty again at every visit), under a key of
// their own that goes with the account. Pure: storage is injected.
import type { KeyValueStorage as ReadWriteStorage } from "./gachaImport";

// eslint-disable-next-line no-unused-vars -- the parameters of a function type
type KeyValueStorage = ReadWriteStorage & { removeItem(key: string): void };

export const CONVENE_ODDS_KEY = "wtplus:convene:odds";

export interface OddsEvent {
  id: number;
  name: string;
  astrite: number | "";
}
export interface OddsTopUp {
  id: number;
  tierIndex: number;
  quantity: number | "";
  firstPurchaseBonus: boolean;
}

/** the fields that hold one number, with the most each takes */
export const ODDS_LIMITS = {
  astrite: 999_999,
  lunite: 999_999,
  wishes: 9_999,
  days: 3_650,
  runsFantasies: 999,
  runsTower: 999,
  runsWastes: 999,
} as const;
export type OddsField = keyof typeof ODDS_LIMITS;
export const ODDS_FIELDS = Object.keys(ODDS_LIMITS) as OddsField[];
export const EVENT_ASTRITE_LIMIT = 999_999;
export const TOP_UP_LIMIT = 99;
/** rows kept: more than anyone types, and a damaged record cannot fill the page */
const ROWS = 30;

export type OddsAmounts = Record<OddsField, number> & { subscription: boolean; events: OddsEvent[]; topUps: OddsTopUp[] };

export const emptyOdds = (): OddsAmounts => ({ astrite: 0, lunite: 0, wishes: 0, days: 0, runsFantasies: 0, runsTower: 0, runsWastes: 0, subscription: false, events: [], topUps: [] });

/** `value` inside 0 to `max`. What is inside, an empty field and a half-typed "-" come back as they are. */
export function withinLimit<T>(value: T, max: number): T | number {
  if (typeof value !== "number" || Number.isNaN(value)) return value;
  return value < 0 ? 0 : value > max ? max : value;
}

/** the line under a field that was typed past its limit */
export const limitText = (max: number): string => `The odds take 0 to ${max.toLocaleString("en-US")} here.`;

const amount = (v: unknown, max: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? withinLimit(n, max) : 0;
};

/** whether anything is typed in: an untouched form keeps nothing */
export function hasOdds(o: OddsAmounts): boolean {
  return ODDS_FIELDS.some((f) => amount(o[f], ODDS_LIMITS[f]) > 0) || o.subscription || o.events.length > 0 || o.topUps.length > 0;
}

export function decodeOdds(raw: string | null, tiers: number): OddsAmounts | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown> | null;
    if (!o || o.v !== 1) return null;
    const out = emptyOdds();
    for (const f of ODDS_FIELDS) out[f] = amount(o[f], ODDS_LIMITS[f]);
    out.subscription = o.subscription === true;
    // the page numbers its own rows from 1: a kept row counts down from -1, so no two rows ever share an id
    let id = -1;
    for (const e of (Array.isArray(o.events) ? o.events : []).slice(0, ROWS)) {
      if (e && typeof e === "object") out.events.push({ id: id--, name: String(e.name ?? "").slice(0, 80), astrite: amount(e.astrite, EVENT_ASTRITE_LIMIT) });
    }
    for (const t of (Array.isArray(o.topUps) ? o.topUps : []).slice(0, ROWS)) {
      if (t && typeof t === "object") out.topUps.push({ id: id--, tierIndex: Math.floor(amount(t.tierIndex, tiers - 1)), quantity: amount(t.quantity, TOP_UP_LIMIT), firstPurchaseBonus: t.firstPurchaseBonus === true });
    }
    return hasOdds(out) ? out : null;
  } catch {
    return null;
  }
}

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readOdds(tiers: number, storage: KeyValueStorage | null = defaultStorage()): OddsAmounts | null {
  try {
    return decodeOdds(storage?.getItem(CONVENE_ODDS_KEY) ?? null, tiers);
  } catch {
    return null;
  }
}

/** keeps the amounts, or removes the record when nothing is typed in; false when the browser refuses */
export function writeOdds(o: OddsAmounts, storage: KeyValueStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    if (hasOdds(o)) storage.setItem(CONVENE_ODDS_KEY, JSON.stringify({ v: 1, ...o }));
    else storage.removeItem(CONVENE_ODDS_KEY);
    return true;
  } catch {
    return false;
  }
}
