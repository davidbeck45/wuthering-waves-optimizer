// Wuthering Tools+ — what Waveplates buy: the average yield of a claim, and from it how many Waveplates and days a cost
// takes. Pure, and no table of its own beside the yields.
//
// Yields: "Wuthering Waves - Drop Rates", the claims players logged for the community's "Wuthering Waves Data
// Gathering" (January to August 2025), averaged again from the raw rows on 2026-12-24; the community wiki carries an
// older copy of the same sheet. No Kuro patch note from 2.6 to 4.0 changes one of them, which is not proof that none
// changed. SOL3 Phase 8 only. Easy to check in game: a Tacet Field claim shows 5,250 Shell Credits and 20 Tuners, a
// Forgery claim 4,000, a boss 10,000.
import type { CostToMax } from "./costToMax";

export const WAVEPLATES_A_DAY = 240;

export const YIELDS_SOURCE = {
  name: "Wuthering Waves Data Gathering",
  url: "https://docs.google.com/spreadsheets/d/1DTM0dzTnKdeGyvkgJdPyyp19K_GmOFdovfB1mwN69Es",
  /** one line under a figure that rests on them */
  text: "averages of claims players logged from January to August 2025 at SOL3 Phase 8, 34 to 2,610 claims each. No patch note since has changed them.",
} as const;

/** What one claim gives on average at SOL3 Phase 8; `claims` = how many were logged. */
export const YIELDS = {
  /** `twoStar`: all four rarities counted as 2-star, three of one making one of the next */
  forgery: { waveplates: 40, claims: 2610, twoStar: 51.1, credits: 4000 },
  boss: { waveplates: 60, claims: 335, material: 4.504, credits: 10_000, resonatorExp: 28_770, weaponExp: 28_719 },
  /** three claims a week */
  weekly: { waveplates: 60, claims: 330, material: 3, credits: 54_000, weaponExp: 64_900, perWeek: 3 },
  resonatorExp: { waveplates: 40, claims: 100, exp: 78_440, credits: 4200 },
  weaponExp: { waveplates: 40, claims: 34, exp: 79_059, credits: 4200 },
  credits: { waveplates: 40, credits: 84_000 },
  tacet: { waveplates: 60, claims: 1697, echoes: 4.296, tuners: 20, echoExp: 24_155, credits: 5250 },
} as const;

/* --------------------------------------------------------------------------------------- what a cost takes */

/** A cost sorted by the activity that pays it. The game's item ids say which: 4302… Forgery (its last digit is the
 *  rarity less one), 414…4 a boss's material, the weekly bosses' among them, 411… enemy drops, 423… and 426… plants. */
export interface FarmNeeds {
  credits: number;
  resonatorExp: number;
  weaponExp: number;
  materials: ReadonlyArray<{ id: number; name: string; count: number }>;
  /** the 414…4 items that weekly bosses drop; the others are the overworld bosses' */
  weekly: ReadonlySet<number>;
}

export type Activity = "forgery" | "boss" | "weekly" | "resonatorExp" | "weaponExp" | "credits";
export const ACTIVITY_LABEL: Record<Activity, string> = {
  forgery: "Forgery Challenge",
  boss: "Boss Challenge",
  weekly: "Weekly Challenge",
  resonatorExp: "Simulation: resonator EXP",
  weaponExp: "Simulation: weapon EXP",
  credits: "Simulation: Shell Credits",
};

export interface FarmTime {
  waveplates: number;
  days: number;
  /** whole claims of the weekly bosses, and the weekly resets they take */
  weeklyClaims: number;
  resets: number;
  /** the activities the cost needs, with the average claims (not rounded) */
  rows: Array<{ activity: Activity; claims: number; waveplates: number }>;
  /** items Waveplates buy or a quest gives that have no yield here (Rover's Mysterious Code) */
  uncounted: string[];
}

const WEAPON_EXP_CORE = 43020004;
const startsWith = (id: number, prefix: string): boolean => String(id).startsWith(prefix);
const isForgery = (id: number): boolean => startsWith(id, "4302") && id !== WEAPON_EXP_CORE;
const isBoss = (id: number): boolean => startsWith(id, "414") && id % 10 === 4;
/** enemy drops and plants: they cost no Waveplates */
const isFree = (id: number): boolean => ["411", "423", "426"].some((p) => startsWith(id, p));

/** The Waveplates and days a cost takes at Phase 8 averages. What the claims for materials bring along (Shell Credits,
 *  EXP) is taken off before the Simulation runs are counted. Null when nothing in it takes Waveplates. */
export function farmTime(needs: FarmNeeds): FarmTime | null {
  const sum = (of: (_id: number) => number): number => needs.materials.reduce((n, m) => n + m.count * of(m.id), 0);
  const forgery = sum((id) => (isForgery(id) ? 3 ** ((id % 10) - 1) : 0)) / YIELDS.forgery.twoStar;
  const boss = sum((id) => (isBoss(id) && !needs.weekly.has(id) ? 1 : 0)) / YIELDS.boss.material;
  const weekly = sum((id) => (isBoss(id) && needs.weekly.has(id) ? 1 : 0)) / YIELDS.weekly.material;
  const resonatorExp = Math.max(0, needs.resonatorExp - boss * YIELDS.boss.resonatorExp) / YIELDS.resonatorExp.exp;
  const weaponExp = Math.max(0, needs.weaponExp - boss * YIELDS.boss.weaponExp - weekly * YIELDS.weekly.weaponExp) / YIELDS.weaponExp.exp;
  const alongside = forgery * YIELDS.forgery.credits + boss * YIELDS.boss.credits + weekly * YIELDS.weekly.credits + resonatorExp * YIELDS.resonatorExp.credits + weaponExp * YIELDS.weaponExp.credits;
  const credits = Math.max(0, needs.credits - alongside) / YIELDS.credits.credits;

  const claims: Record<Activity, number> = { forgery, boss, weekly, resonatorExp, weaponExp, credits };
  const rows = (Object.keys(ACTIVITY_LABEL) as Activity[]).filter((a) => claims[a] > 0).map((activity) => ({ activity, claims: claims[activity], waveplates: claims[activity] * YIELDS[activity].waveplates }));
  if (!rows.length) return null;
  const waveplates = rows.reduce((n, r) => n + r.waveplates, 0);
  const weeklyClaims = Math.ceil(weekly - 1e-9);
  return {
    waveplates,
    days: waveplates / WAVEPLATES_A_DAY,
    weeklyClaims,
    resets: Math.ceil(weeklyClaims / YIELDS.weekly.perWeek),
    rows,
    uncounted: needs.materials.filter((m) => !isForgery(m.id) && !isBoss(m.id) && !isFree(m.id)).map((m) => m.name),
  };
}

/** The 414…4 items a character's Forte and extras ask for come from weekly bosses, those of the level from the others. */
export const weeklyMaterials = (cost: Pick<CostToMax, "parts">): ReadonlySet<number> =>
  new Set(cost.parts.filter((p) => p.kind === "forte" || p.kind === "extras").flatMap((p) => p.materials.map((m) => m.id).filter(isBoss)));

/** Everything Cost to max counts in its total. */
export function needsOf(cost: CostToMax): FarmNeeds {
  const counted = cost.parts.filter((p) => p.counted);
  const exp = (kind: "level" | "weapon"): number => counted.find((p) => p.kind === kind)?.exp ?? 0;
  return { credits: cost.total.credits, resonatorExp: exp("level"), weaponExp: exp("weapon"), materials: cost.total.materials, weekly: weeklyMaterials(cost) };
}

/** What the figure leaves out, for its small print: from saved levels the inherent skills and stat bonuses, which the
 *  calculator does not save, and the items with no yield. "" when nothing is. */
export function notCountedText(cost: Pick<CostToMax, "parts">, time: Pick<FarmTime, "uncounted">): string {
  const left = cost.parts.some((p) => p.kind === "extras" && !p.counted) ? ["the inherent skills and stat bonuses (the calculator does not save them)"] : [];
  return [...left, ...time.uncounted].join(", ");
}

const roundTo = (n: number, step: number): number => Math.round(n / step) * step;
/** Waveplates as an average may be said: to the ten, under 100 to the one. */
export const waveplatesText = (n: number): string => (n < 1 ? "1" : roundTo(n, n < 100 ? 1 : 10).toLocaleString("en-US"));

/** "About 30 days", "Under a day" */
export function daysText(days: number): string {
  if (days < 1) return "Under a day";
  const n = Math.round(days);
  return `About ${n} day${n === 1 ? "" : "s"}`;
}

/** "9 Weekly Challenge claims, 3 weekly resets"; "" when none is needed. */
export function weeklyText(time: Pick<FarmTime, "weeklyClaims" | "resets">): string {
  if (!time.weeklyClaims) return "";
  const s = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
  return `${s(time.weeklyClaims, "Weekly Challenge claim")}, ${s(time.resets, "weekly reset")}`;
}
