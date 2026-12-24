// Wuthering Tools+ — the Astrite a player still earns until a date, for the pull plan (batch 36, P1). It counts the
// resets to come on the player's server: strictly after now, strictly before the end. What is open now counts as done.
// Only steady income is counted, never an event: their totals moved between about 9,800 and 18,750 a version.
//
// Amounts: the community wiki (wutheringwaves.fandom.com), read on 2026-12-24, each a second time in the players'
// ledger ("Wuthering Waves Bookkeeping & Extras"); the first four are also Ryan's own (src/convene/contentAstrite.ts).
// The Matrix's 400 is in Kuro's article 5956 (4.0). Pure: every function takes `now` and the server's offset.
import { nextDailyReset, nextWeeklyReset, DAY_MS } from "../today/resets";

export const INCOME_CHECKED = "2026-12-24";
const WIKI = "https://wutheringwaves.fandom.com/wiki";

export const INCOME = {
  daily: { name: "Daily Activity", label: "Daily Activity, all 100 points", each: 60, url: `${WIKI}/Guidebook/Activity` },
  subscription: { name: "Lunite Subscription", label: "Lunite Subscription, every day you log in", each: 90, url: `${WIKI}/Lunite_Subscription` },
  weekly: { name: "Weekly Activity", label: "Weekly Activity", each: 160, url: `${WIKI}/Guidebook/Activity` },
  toa: { name: "Tower of Adversity", label: "Tower of Adversity, all 36 crests", each: 800, url: `${WIKI}/Tower_of_Adversity` },
  ww: { name: "Whimpering Wastes", label: "Whimpering Wastes, every reward", each: 800, url: `${WIKI}/Whimpering_Wastes` },
  matrix: { name: "Endstate Matrix", label: "Endstate Matrix, every stage reward", each: 400, url: "https://wutheringwaves.kurogames.com/en/main/news/detail/5956" },
} as const;
export type IncomeSource = keyof typeof INCOME;

/** a reset this close to the end stands on a line of its own: it may be too late to play for */
export const LATE_MS = DAY_MS;

export interface IncomeLine {
  /** `<source>`, or `<source>-late` for the reset just before the end */
  id: IncomeSource | `${IncomeSource}-late`;
  source: IncomeSource;
  label: string;
  count: number;
  each: number;
  total: number;
  /** the late line's reset, else null */
  lateMs: number | null;
}

export interface IncomeQuery {
  now: number;
  end: number;
  offsetHours: number;
  subscription: boolean;
  /** the next reset of each 28-day mode (cycleFeed.ts), and its period */
  cycles: readonly { id: "toa" | "ww"; nextMs: number; periodDays: number }[];
  /** openings of Matrix phases Kuro has dated */
  matrixOpens: readonly number[];
}

/** the moments `first`, `first + every`, … strictly between `now` and `end` */
function resetsBetween(first: number, every: number, now: number, end: number): number[] {
  const out: number[] = [];
  for (let t = first; t < end; t += every) if (t > now) out.push(t);
  return out;
}

export function incomeUntil(q: IncomeQuery): IncomeLine[] {
  const daily = resetsBetween(nextDailyReset(q.now, q.offsetHours), DAY_MS, q.now, q.end);
  const lines: IncomeLine[] = [];
  const line = (id: IncomeLine["id"], source: IncomeSource, count: number, lateMs: number | null = null): void => {
    if (count > 0) lines.push({ id, source, label: INCOME[source].label, count, each: INCOME[source].each, total: count * INCOME[source].each, lateMs });
  };
  const withLate = (source: IncomeSource, resets: readonly number[]): void => {
    const late = resets.filter((t) => q.end - t < LATE_MS);
    line(source, source, resets.length - late.length);
    line(`${source}-late`, source, late.length, late[0] ?? null);
  };
  line("daily", "daily", daily.length);
  if (q.subscription) line("subscription", "subscription", daily.length);
  withLate("weekly", resetsBetween(nextWeeklyReset(q.now, q.offsetHours), 7 * DAY_MS, q.now, q.end));
  for (const c of q.cycles) withLate(c.id, resetsBetween(c.nextMs, c.periodDays * DAY_MS, q.now, q.end));
  withLate("matrix", q.matrixOpens.filter((t) => t > q.now && t < q.end));
  return lines;
}

/** a line the player took out; without the Tower its last reset before the end is out too */
export const isOff = (line: Pick<IncomeLine, "id" | "source">, off: readonly string[]): boolean => off.includes(line.id) || off.includes(line.source);

/** the sum of the lines the player left in */
export function incomeTotal(lines: readonly IncomeLine[], off: readonly string[] = []): number {
  return lines.reduce((sum, l) => (isOff(l, off) ? sum : sum + l.total), 0);
}
