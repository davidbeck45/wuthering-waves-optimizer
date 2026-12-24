// Wuthering Tools+ — "What's new on Tools+": the list's shape and the unseen marker. Pure: the page, the plus pages
// menu's dot and /account's card render what this returns (useWhatsNew.ts holds the one reactive copy).
//
// The marker is the ids this browser has seen, written when the page is opened or on a first visit. What counts as new:
//   no account in this browser      nothing: a first-time visitor has no "since your last visit". That visit writes the
//                                   marker (useWhatsNew.ts), so their first resonator does not make a whole day "new"
//   an account and no marker yet    the newest release day only (he has been using the rest for weeks)
//   an account and a marker         every entry whose id is not in it
// Ids, not a date: an entry added later under a day already seen still counts as new.
import type { WhatsNewEntry, WhatsNewTag } from "./entries";

/** The kinds an entry can be, in the order the filter lists them (entries.ts TAG_LABELS has their words). */
export const WHATS_NEW_TAGS: readonly WhatsNewTag[] = ["page", "tool", "better", "faster", "fix", "data"];

/** localStorage: `{ v: 1, ids: string[] }`. A preference of this device: Delete your data leaves it (STORAGE_RULES). */
export const WHATS_NEW_SEEN_KEY = "wtplus:whatsNew:seen";
export const WHATS_NEW_PATH = "/whats-new";

export interface DateGroup {
  date: string;
  /** "November 10, 2026" */
  label: string;
  entries: WhatsNewEntry[];
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-11-10" → "November 10, 2026". Read from the text, not through Date: a day is a day in every time zone. */
export function dateLabel(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  return m && month ? `${month} ${Number(m[3])}, ${m[1]}` : date;
}

/** The entries by release day, newest day first; inside a day, in the order the file lists them. */
export function groupByDate(entries: readonly WhatsNewEntry[]): DateGroup[] {
  const byDate = new Map<string, WhatsNewEntry[]>();
  for (const e of entries) {
    const list = byDate.get(e.date);
    if (list) list.push(e);
    else byDate.set(e.date, [e]);
  }
  return [...byDate.entries()].sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0)).map(([date, list]) => ({ date, label: dateLabel(date), entries: list }));
}

/** The stored marker as a set of ids; null when there is none (or it is not one this app wrote). */
export function readSeen(raw: string | null | undefined): Set<string> | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { v?: unknown; ids?: unknown } | null;
    if (!data || data.v !== 1 || !Array.isArray(data.ids)) return null;
    return new Set(data.ids.filter((id): id is string => typeof id === "string"));
  } catch {
    return null;
  }
}

/** The ids that are new to this browser, in the list's order. */
export function unseenIds(entries: readonly WhatsNewEntry[], seen: ReadonlySet<string> | null, hasAccount: boolean): string[] {
  if (!hasAccount || !entries.length) return [];
  if (!seen) return (groupByDate(entries)[0]?.entries ?? []).map((e) => e.id);
  return entries.filter((e) => !seen.has(e.id)).map((e) => e.id);
}

/** What to store once the page has been opened: every id listed today (ids of entries since removed drop out). */
export function seenMarker(entries: readonly WhatsNewEntry[]): string {
  return JSON.stringify({ v: 1, ids: entries.map((e) => e.id) });
}

/** An entry's Open address. `{character}` becomes a character of the account; without one the link is its path alone
 *  (the page itself, which says what to do with no account). */
export function entryLink(link: string, characterId: string | null | undefined): string {
  if (!link.includes("{character}")) return link;
  return characterId ? link.split("{character}").join(encodeURIComponent(characterId)) : link.split("?")[0];
}

/** The character `{character}` stands for: the one the calculator shows when it is set up, else the first set up. */
export function linkCharacter(characters: Record<string, { weapon?: unknown } | null | undefined> | null | undefined, active: string | null | undefined): string | null {
  const setUp = Object.keys(characters ?? {}).filter((id) => Boolean(characters?.[id]?.weapon));
  if (active && setUp.includes(active)) return active;
  return setUp[0] ?? null;
}

/** "3 new things on Tools+ since your last visit"; a browser that never opened the page gets "in the latest update". */
export function unseenText(count: number, hasMarker: boolean): string {
  return `${count} new thing${count === 1 ? "" : "s"} on Tools+ ${hasMarker ? "since your last visit" : "in the latest update"}`;
}

/** What the list is narrowed to: a tag (null for every kind) and words to find. */
export interface WhatsNewFilter {
  tag: WhatsNewTag | null;
  query: string;
}

/** The tag in a URL's `?tag=`, when it is one the list knows. */
export function readTag(raw: unknown): WhatsNewTag | null {
  return typeof raw === "string" && WHATS_NEW_TAGS.includes(raw as WhatsNewTag) ? (raw as WhatsNewTag) : null;
}

/** The entries a filter keeps, in the list's order. Every word of the query must appear in the title, the text or
 *  where it is (any case, any order): "rover team" finds an entry that names both. */
export function filterEntries(entries: readonly WhatsNewEntry[], filter: WhatsNewFilter): WhatsNewEntry[] {
  const words = filter.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((e) => {
    if (filter.tag && e.tag !== filter.tag) return false;
    if (!words.length) return true;
    const hay = `${e.title} ${e.text} ${e.where}`.toLocaleLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export interface MonthFold {
  /** "2026-11" */
  month: string;
  /** "November 2026" */
  label: string;
  groups: DateGroup[];
  /** entries in the month */
  count: number;
}

/** The newest `openDays` release days stay open, and so does any day that holds an entry new on this visit; every
 *  older day is folded under its month, newest month first. The list's own days, nothing pinned: a day added tonight
 *  is simply the newest. */
export function foldByMonth(groups: readonly DateGroup[], fresh: ReadonlySet<string>, openDays = 2): { open: DateGroup[]; months: MonthFold[] } {
  const open: DateGroup[] = [];
  const months: MonthFold[] = [];
  groups.forEach((g, i) => {
    if (i < openDays || g.entries.some((e) => fresh.has(e.id))) {
      open.push(g);
      return;
    }
    const month = g.date.slice(0, 7);
    let fold = months[months.length - 1];
    if (!fold || fold.month !== month) {
      fold = { month, label: monthLabel(month), groups: [], count: 0 };
      months.push(fold);
    }
    fold.groups.push(g);
    fold.count += g.entries.length;
  });
  return { open, months };
}

/** How many of a long day's things stay in view, and how many a day may hold before it is long. A day is always open
 *  while it is one of the newest two or holds something new, so one night of 22 entries made the page nine screens
 *  long on a phone. A day a little over DAY_SHOWN is left whole: a fold over two or three entries saves no reading. */
export const DAY_SHOWN = 8;
export const DAY_WHOLE_UP_TO = 11;

/** A release day's things as the page lists them: all of them, or for a long day the first DAY_SHOWN (the file's
 *  order: the things a player meets first are written first) and the rest, which sit under one line to open. */
export function splitDay<T>(entries: readonly T[]): { head: readonly T[]; rest: readonly T[] } {
  if (entries.length <= DAY_WHOLE_UP_TO) return { head: entries, rest: [] };
  return { head: entries.slice(0, DAY_SHOWN), rest: entries.slice(DAY_SHOWN) };
}

/** "2026-11" → "November 2026" */
export function monthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  const name = m ? MONTHS[Number(m[2]) - 1] : undefined;
  return m && name ? `${name} ${m[1]}` : month;
}
