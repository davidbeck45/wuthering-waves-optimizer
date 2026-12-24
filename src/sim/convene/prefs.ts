// Wuthering Tools+ — the Convene page's small preferences: which tab was open, the player's server clock for the
// banner calendar, and the pull advisor's inputs (budget, pity typed by hand when there's no imported history).
// localStorage `wtplus:convene:prefs`, versioned; anything unreadable falls back to the defaults (these are settings,
// not user data — nothing here is worth refusing over). Pure: storage is injected.
//
// The pull plan (batch 36) is one of them for its readers and has a storage name of its own: the site from before it
// writes the entry above whole and knows no plan, so a tab left open across a deploy, or that site after a rollback,
// dropped the plan with the next press on one of Convene's tabs.
import { SERVER_REGIONS } from "./banners";
import type { KeyValueStorage } from "./gachaImport";
import { decodePullPlan, type PullPlan } from "./pullPlan";

export const CONVENE_PREFS_KEY = "wtplus:convene:prefs";
export const CONVENE_PLAN_KEY = "wtplus:convene:plan";
export const CONVENE_PREFS_VERSION = 1;

export const CONVENE_TABS = ["simulator", "pulls", "banners", "advisor"] as const;
export type ConveneTab = (typeof CONVENE_TABS)[number];
export type ServerRegionId = (typeof SERVER_REGIONS)[number]["id"];

export interface ManualPity {
  pity: number;
  guaranteed: boolean;
}

export interface ConvenePrefs {
  tab: ConveneTab;
  /** null = guess from the browser's time zone */
  server: ServerRegionId | null;
  /** Astrite + Lunite the player has now (the pull plan's "Have now"; the assistant reads it too); null = not typed */
  budgetAstrite: number | null;
  /** per pool type, pity typed into the advisor (used when the history has no records for that pool) */
  manualPity: Record<string, ManualPity>;
  /** the pull plan's own inputs; absent until one is set. Stored under `CONVENE_PLAN_KEY` */
  plan?: PullPlan;
}

export function defaultConvenePrefs(): ConvenePrefs {
  return { tab: "simulator", server: null, budgetAstrite: null, manualPity: {} };
}

const isTab = (x: unknown): x is ConveneTab => typeof x === "string" && (CONVENE_TABS as readonly string[]).includes(x);
const isServer = (x: unknown): x is ServerRegionId => typeof x === "string" && SERVER_REGIONS.some((r) => r.id === x);

function clampPity(n: unknown): number {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.min(79, Math.max(0, v)) : 0;
}

export function decodeConvenePrefs(raw: string | null): ConvenePrefs {
  const out = defaultConvenePrefs();
  if (!raw) return out;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || o.v !== CONVENE_PREFS_VERSION) return out;
    if (isTab(o.tab)) out.tab = o.tab;
    if (isServer(o.server)) out.server = o.server;
    const budget = Number(o.budgetAstrite);
    if (o.budgetAstrite != null && Number.isFinite(budget) && budget > 0) out.budgetAstrite = Math.floor(budget);
    if (o.manualPity && typeof o.manualPity === "object") {
      for (const [k, v] of Object.entries(o.manualPity as Record<string, { pity?: unknown; guaranteed?: unknown }>)) {
        if (/^\d{1,2}$/.test(k) && v && typeof v === "object") out.manualPity[k] = { pity: clampPity(v.pity), guaranteed: v.guaranteed === true };
      }
    }
  } catch {
    /* defaults */
  }
  return out;
}

/** The stored plan; undefined where there is none, or nothing that reads as one. */
export function decodeStoredPlan(raw: string | null): PullPlan | undefined {
  try {
    const o = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    return o && typeof o === "object" && !Array.isArray(o) ? decodePullPlan(o) : undefined;
  } catch {
    return undefined;
  }
}

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** `prefs` with this plan, or without one. */
export function withPlan(prefs: ConvenePrefs, plan: PullPlan | undefined): ConvenePrefs {
  const { plan: _was, ...own } = prefs;
  return plan ? { ...own, plan } : own;
}

export function readConvenePrefs(storage: KeyValueStorage | null = defaultStorage()): ConvenePrefs {
  try {
    return withPlan(decodeConvenePrefs(storage?.getItem(CONVENE_PREFS_KEY) ?? null), decodeStoredPlan(storage?.getItem(CONVENE_PLAN_KEY) ?? null));
  } catch {
    return defaultConvenePrefs();
  }
}

/** The preferences without the plan, which has its own write. */
export function writeConvenePrefs(prefs: ConvenePrefs, storage: KeyValueStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CONVENE_PREFS_KEY, JSON.stringify({ v: CONVENE_PREFS_VERSION, ...withPlan(prefs, undefined) }));
    return true;
  } catch {
    return false;
  }
}

export function writePullPlan(plan: PullPlan, storage: KeyValueStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CONVENE_PLAN_KEY, JSON.stringify(plan));
    return true;
  } catch {
    return false;
  }
}

/**
 * The server clock a browser most likely plays on, from its UTC offset in minutes east (−new Date().getTimezoneOffset()):
 * the Americas → America (UTC−5), Europe / Africa → Europe (UTC+1), the rest → Asia (UTC+8).
 */
export function guessServerRegion(offsetMinutesEast: number): ServerRegionId {
  const h = offsetMinutesEast / 60;
  if (h <= -3) return "america";
  if (h <= 4) return "europe";
  return "asia";
}

export function serverOffsetHours(id: ServerRegionId): number {
  return SERVER_REGIONS.find((r) => r.id === id)?.offsetHours ?? 8;
}
