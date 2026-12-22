// Wuthering Tools+ — the one place a number, a percentage or a time is written for a reader (src/sim/README.md,
// "The shared page pieces"). Before this file the plus pages carried eight compact-number helpers with three
// behaviours ("378K", "19.5k", "85K"), two ways to write a percentage ("5.6 %", "+15.0%"), two minus signs and five
// "x ago" helpers. One rule each:
//
//   whole numbers   8,107,358            en-US grouping whatever the phone's language ("8.107.358" reads as 8.1)
//   compact         8.11M · 378K · 85.2K three figures or more; a capital K; under 10,000 the whole number
//   percentages     5.6% · +5.6% · −5.6% no space; the sign is U+2212, as wide as "+", so columns line up
//   seconds         25.3s
//   durations       13d 9h · 9h 32m · 45m · under 1m     what is left, or how long something ran
//   times           just now · 4 min ago · 2 h ago · yesterday · 3 days ago · Dec 3 · Dec 3, 2025
//   ranges          Dec 21 – Jan 18 · Dec 21 – 28        the year only when it is not this one
//
// Every function returns "—" for a value that is not a finite number, so a missing figure never reads as 0 or NaN.
// These only write a value: none of them rounds a figure that is then used in a sum.

/** U+2212, the minus sign (an ASCII hyphen is narrower than "+" and reads as a dash). */
export const MINUS = "−";
/** What a missing figure reads as. */
export const NONE = "—";

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const group = (n: number): string => n.toLocaleString("en-US");
/** "−" for a value that still shows a non-zero digit after rounding, so "−0" and "−0.0%" never appear */
const signOf = (n: number, shown: string): string => (n < 0 && /[1-9]/.test(shown) ? MINUS : "");

/** 8107358.4 → "8,107,358"; −1234 → "−1,234" */
export function fmtInt(n: number | null | undefined): string {
  if (!finite(n)) return NONE;
  const shown = group(Math.round(Math.abs(n)));
  return `${signOf(n, shown)}${shown}`;
}

/** A whole number with its sign always written: "+1,234", "−1,234", "0". */
export function fmtSignedInt(n: number | null | undefined): string {
  if (!finite(n)) return NONE;
  const shown = group(Math.round(Math.abs(n)));
  if (!/[1-9]/.test(shown)) return shown;
  return `${n < 0 ? MINUS : "+"}${shown}`;
}

/** 8,107,358 → "8.11M"; 378,412 → "378K"; 85,230 → "85.2K"; 9,876 → "9,876"; 1.2e9 → "1.20B". */
export function fmtCompact(n: number | null | undefined): string {
  if (!finite(n)) return NONE;
  const a = Math.abs(n);
  let shown: string;
  // the cut-offs sit where the rounded figure would roll over ("999.95K" must read "1.00M", never "1000K")
  if (a >= 999_995_000) shown = `${(a / 1e9).toFixed(2)}B`;
  else if (a >= 999_500) shown = `${(a / 1e6).toFixed(2)}M`;
  else if (a >= 99_950) shown = `${Math.round(a / 1e3)}K`;
  else if (a >= 9_999.5) shown = `${(a / 1e3).toFixed(1)}K`;
  else shown = group(Math.round(a));
  return `${signOf(n, shown)}${shown}`;
}

/** A fraction as a percentage: 0.056 → "5.6%". */
export function fmtPct(fraction: number | null | undefined, digits = 1): string {
  return fmtPctPoints(finite(fraction) ? fraction * 100 : fraction, digits);
}

/** A fraction as a signed percentage: 0.056 → "+5.6%", −0.056 → "−5.6%", 0.0001 → "0.0%". */
export function fmtSignedPct(fraction: number | null | undefined, digits = 1): string {
  return fmtSignedPctPoints(finite(fraction) ? fraction * 100 : fraction, digits);
}

/** A value already in percent: 5.6 → "5.6%" (Energy Regen, Crit Rate, a share that the engine hands over as 0–100). */
export function fmtPctPoints(points: number | null | undefined, digits = 1): string {
  if (!finite(points)) return NONE;
  const shown = Math.abs(points).toFixed(digits);
  return `${signOf(points, shown)}${shown}%`;
}

/** A value already in percent, with its sign always written: 5.6 → "+5.6%". */
export function fmtSignedPctPoints(points: number | null | undefined, digits = 1): string {
  if (!finite(points)) return NONE;
  const shown = Math.abs(points).toFixed(digits);
  if (!/[1-9]/.test(shown)) return `${shown}%`;
  return `${points < 0 ? MINUS : "+"}${shown}%`;
}

/** 25.34 → "25.3s" */
export function fmtSeconds(seconds: number | null | undefined, digits = 1): string {
  if (!finite(seconds)) return NONE;
  const shown = Math.abs(seconds).toFixed(digits);
  return `${signOf(seconds, shown)}${shown}s`;
}

const toMs = (when: string | number | Date | null | undefined): number => {
  if (when == null) return NaN;
  if (when instanceof Date) return when.getTime();
  if (typeof when === "number") return when;
  // a day without a time is that day on the reader's own calendar: read as UTC, "2026-11-16" was Nov 15 in America
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(when) ? `${when}T00:00` : when);
};
const startOfDay = (ms: number): number => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const DAY = 86_400_000;

/** "Dec 3", or "Dec 3, 2025" when the year is not this one. "" for a time that cannot be read. */
export function fmtDate(when: string | number | Date | null | undefined, now: number = Date.now()): string {
  const t = toMs(when);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString("en-US", sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/** "Dec 3, 2:05 PM" (the year too when it is not this one). "" for a time that cannot be read. */
export function fmtDateTime(when: string | number | Date | null | undefined, now: number = Date.now()): string {
  const t = toMs(when);
  if (!Number.isFinite(t)) return "";
  const time = new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${fmtDate(t, now)}, ${time}`;
}

/** "just now", "4 min ago", "2 h ago", "yesterday", "3 days ago", then the date. "" for a time that cannot be read.
 *  A time in the future (a clock that was wrong when the entry was written) reads "just now". */
export function fmtAgo(when: string | number | Date | null | undefined, now: number = Date.now()): string {
  const t = toMs(when);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  if (s < 3570) return `${Math.max(1, Math.round(s / 60))} min ago`;
  const days = Math.round((startOfDay(now) - startOfDay(t)) / DAY);
  // "2 h ago" until the hours no longer say which day it was: 23:00 seen at 01:00 is still "2 h ago"
  if (s < 12 * 3600 || days === 0) return `${Math.max(1, Math.round(s / 3600))} h ago`;
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return fmtDate(t, now);
}

/** The mark on figures that are the last whole ones, while the new ones are worked out: "from 2 h ago", and "updating"
 *  when they are only a moment old. */
export function fmtEarlier(when: string | number | Date | null | undefined, now: number = Date.now()): string {
  const ago = fmtAgo(when, now);
  return !ago || ago === "just now" ? "updating" : `from ${ago}`;
}

/** What is left, or how long something ran, in its two largest units: "13d 9h", "9h 32m", "45m", "under 1m". The pages
 *  wrote it four ways ("13 d 9 h", "13d 9h", "9 h 07 m", "42 m"). 0 or less reads "0m": a page that means "over" says
 *  so in words. */
export function fmtDuration(ms: number | null | undefined): string {
  if (!finite(ms)) return NONE;
  if (ms <= 0) return "0m";
  const minutes = Math.floor(ms / 60_000);
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (d > 0) return h ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m ? `${h}h ${m}m` : `${h}h`;
  return m > 0 ? `${m}m` : "under 1m";
}

/** "Dec 21 – Jan 18", "Dec 21 – 28" inside one month. The year is written only for a day more than half a year away:
 *  a season that runs over New Year needs none. `offsetHours` reads both moments on a game server's clock
 *  (UTC−5 = −5) instead of the device's. */
export function fmtDateRange(
  from: string | number | Date | null | undefined,
  to: string | number | Date | null | undefined,
  { now = Date.now(), offsetHours }: { now?: number; offsetHours?: number } = {},
): string {
  const a = toMs(from);
  const b = toMs(to);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
  const format = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: offsetHours == null ? undefined : "UTC" });
  const part = (ms: number): { month: string; day: string; year: string } => {
    const parts = format.formatToParts(new Date(ms + (offsetHours ?? 0) * 3_600_000));
    const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
    return { month: get("month"), day: get("day"), year: Math.abs(ms - now) > 183 * DAY ? `, ${get("year")}` : "" };
  };
  const A = part(a);
  const B = part(b);
  if (A.month === B.month && !A.year && !B.year) return A.day === B.day ? `${A.month} ${A.day}` : `${A.month} ${A.day} – ${B.day}`;
  return `${A.month} ${A.day}${A.year} – ${B.month} ${B.day}${B.year}`;
}
