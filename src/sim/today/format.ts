// Wuthering Tools+ — how /today writes times: countdowns ("3h 10m"), clock times on the device's zone or the server's
// ("9:34 PM today", "Thu 4:00 AM", "Nov 9, 3:59 AM"), and the server clock itself. One clock on the whole page: twelve
// or twenty-four hours, as the reader's device writes its times (read once). Pure (the zone comes from Date).
import { fmtDuration } from "../display/format";
import { DAY_MS, HOUR_MS } from "./resets";

export type TimeMode = "local" | "server";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

interface Fields {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
  dow: number;
}

/** a moment's wall-clock fields on the server's clock, or on the device's */
export function fieldsOf(ms: number, mode: TimeMode, offsetHours: number): Fields {
  if (mode === "server") {
    const d = new Date(ms + offsetHours * HOUR_MS);
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), dow: d.getUTCDay() };
  }
  const d = new Date(ms);
  return { y: d.getFullYear(), mo: d.getMonth(), d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds(), dow: d.getDay() };
}

/** does this device write 9:34 PM (true) or 21:34 (false)? */
export function readsTwelveHours(locale?: string): boolean {
  try {
    return new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12 ?? true;
  } catch {
    return true;
  }
}
const DEVICE_TWELVE = readsTwelveHours();

/** a clock time in its two parts: "9:34" + "PM", or "21:34" + "" */
export function clockParts(ms: number, mode: TimeMode, offsetHours: number, twelve = DEVICE_TWELVE): { time: string; half: string } {
  const f = fieldsOf(ms, mode, offsetHours);
  if (!twelve) return { time: `${pad(f.h)}:${pad(f.mi)}`, half: "" };
  return { time: `${f.h % 12 || 12}:${pad(f.mi)}`, half: f.h < 12 ? "AM" : "PM" };
}

/** "9:34 PM", or "21:34" where the device writes it that way */
export function fmtClock(ms: number, mode: TimeMode, offsetHours: number, twelve = DEVICE_TWELVE): string {
  const { time, half } = clockParts(ms, mode, offsetHours, twelve);
  return half ? `${time} ${half}` : time;
}

/** "21:34" whatever the device writes: for a calendar file, which other devices read */
export const fmtClock24 = (ms: number, mode: TimeMode, offsetHours: number): string => fmtClock(ms, mode, offsetHours, false);

/** "Mon, Oct 26" */
export function fmtDay(ms: number, mode: TimeMode, offsetHours: number): string {
  const f = fieldsOf(ms, mode, offsetHours);
  return `${WEEKDAYS[f.dow]}, ${MONTHS[f.mo]} ${f.d}`;
}

/** "Nov 9" */
export function fmtDate(ms: number, mode: TimeMode, offsetHours: number): string {
  const f = fieldsOf(ms, mode, offsetHours);
  return `${MONTHS[f.mo]} ${f.d}`;
}

function dayNumber(ms: number, mode: TimeMode, offsetHours: number): number {
  const f = fieldsOf(ms, mode, offsetHours);
  return Math.floor(Date.UTC(f.y, f.mo, f.d) / DAY_MS);
}

/** the day a moment falls on, as people say it: "today", "tomorrow", "Thu" (within a week), "Nov 9" (further out) */
export function fmtDayWord(ms: number, now: number, mode: TimeMode, offsetHours: number): string {
  const days = dayNumber(ms, mode, offsetHours) - dayNumber(now, mode, offsetHours);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 1 && days < 7 ? WEEKDAYS[fieldsOf(ms, mode, offsetHours).dow]! : fmtDate(ms, mode, offsetHours);
}

/**
 * A moment relative to now, as people say it: "9:34 PM today", "4:00 AM tomorrow", "Thu 2:00 PM" (within a week),
 * "Nov 9, 3:59 AM" (further out).
 */
export function fmtWhen(ms: number, now: number, mode: TimeMode, offsetHours: number, twelve = DEVICE_TWELVE): string {
  const clock = fmtClock(ms, mode, offsetHours, twelve);
  const day = fmtDayWord(ms, now, mode, offsetHours);
  if (day === "today" || day === "tomorrow" || day === "yesterday") return `${clock} ${day}`;
  return WEEKDAYS.includes(day) ? `${day} ${clock}` : `${day}, ${clock}`;
}

/** "in 3h 10m" / "3h 10m ago" / "now" */
export function fmtIn(ms: number, now: number): string {
  const diff = ms - now;
  if (Math.abs(diff) < 60_000) return "now";
  return diff > 0 ? `in ${fmtDuration(diff)}` : `${fmtDuration(-diff)} ago`;
}

export { fmtDuration };

/** the label a time carries: "server time" or "your time" */
export function modeLabel(mode: TimeMode): string {
  return mode === "server" ? "server time" : "your time";
}
