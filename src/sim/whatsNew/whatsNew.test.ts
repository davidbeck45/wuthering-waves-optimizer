// Wuthering Tools+ — "What's new on Tools+": the unseen marker's rules, and the hand-kept list held to its format
// (unique ids, real dates, a link that is a route of this app).
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TAG_LABELS, WHATS_NEW, type WhatsNewEntry } from "./entries";
import { DAY_SHOWN, DAY_WHOLE_UP_TO, WHATS_NEW_PATH, WHATS_NEW_TAGS, dateLabel, filterEntries, foldByMonth, monthLabel, readTag, entryLink, groupByDate, linkCharacter, readSeen, seenMarker, splitDay, unseenIds, unseenText } from "./whatsNew";
import { PLUS_PAGES } from "../shell/plusPages";

const entry = (id: string, date: string): WhatsNewEntry => ({ id, date, title: id, text: "t", where: "w", link: "/account" });
const LIST = [entry("c1", "2026-11-10"), entry("c2", "2026-11-10"), entry("b1", "2026-11-02"), entry("a1", "2026-10-27")];

describe("the unseen marker", () => {
  it("shows nothing in a browser with no account, marker or not", () => {
    expect(unseenIds(LIST, null, false)).toEqual([]);
    expect(unseenIds(LIST, new Set(["a1"]), false)).toEqual([]);
  });

  it("treats only the newest release day as new for an account that never opened the page", () => {
    expect(unseenIds(LIST, null, true)).toEqual(["c1", "c2"]);
    // the newest day wherever the file lists it
    expect(unseenIds([entry("a1", "2026-10-27"), ...LIST.slice(0, 3)], null, true)).toEqual(["c1", "c2"]);
  });

  it("counts every entry the marker does not hold, also one added later under a day already seen", () => {
    const seen = readSeen(seenMarker(LIST));
    expect(unseenIds(LIST, seen, true)).toEqual([]);
    const later = [entry("d1", "2026-11-17"), entry("c3", "2026-11-10"), ...LIST];
    expect(unseenIds(later, seen, true)).toEqual(["d1", "c3"]);
  });

  it("is cleared by opening the page: the marker holds every id listed today and nothing else", () => {
    const seen = readSeen(seenMarker(LIST));
    expect([...(seen ?? [])]).toEqual(["c1", "c2", "b1", "a1"]);
    // an id the list dropped does not live on in the marker
    expect(JSON.parse(seenMarker(LIST.slice(1))).ids).toEqual(["c2", "b1", "a1"]);
  });

  it("reads anything it did not write as no marker", () => {
    for (const raw of [null, undefined, "", "1", "null", "[]", "{", '{"v":2,"ids":["a1"]}', '{"v":1}', '{"v":1,"ids":"a1"}']) expect(readSeen(raw), String(raw)).toBeNull();
    expect([...(readSeen('{"v":1,"ids":["a1",7,null]}') ?? [])]).toEqual(["a1"]);
    expect(readSeen('{"v":1,"ids":[]}')?.size).toBe(0); // opened once when the list was empty: a marker, nothing seen
  });

  it("words the count for one and for many, and does not say 'last visit' before there was one", () => {
    expect(unseenText(1, true)).toBe("1 new thing on Tools+ since your last visit");
    expect(unseenText(3, true)).toBe("3 new things on Tools+ since your last visit");
    expect(unseenText(14, false)).toBe("14 new things on Tools+ in the latest update");
  });
});

describe("the list's shape", () => {
  it("groups by release day, newest first, keeping the file's order inside a day", () => {
    const groups = groupByDate([entry("b1", "2026-11-02"), entry("c1", "2026-11-10"), entry("a1", "2026-10-27"), entry("c2", "2026-11-10")]);
    expect(groups.map((g) => [g.date, g.entries.map((e) => e.id)])).toEqual([
      ["2026-11-10", ["c1", "c2"]],
      ["2026-11-02", ["b1"]],
      ["2026-10-27", ["a1"]],
    ]);
    expect(groups[0].label).toBe("November 10, 2026");
  });

  it("writes a date in words without going through a time zone", () => {
    expect(dateLabel("2026-11-02")).toBe("November 2, 2026");
    expect(dateLabel("2026-01-31")).toBe("January 31, 2026");
    expect(dateLabel("soon")).toBe("soon");
    expect(dateLabel("2026-13-01")).toBe("2026-13-01");
  });

  it("fills {character} from the account, and falls back to the page alone without one", () => {
    expect(entryLink("/account?focus={character}&section=cost", "RoverAero")).toBe("/account?focus=RoverAero&section=cost");
    expect(entryLink("/account?focus={character}&section=cost", null)).toBe("/account");
    expect(entryLink("/echo-lab?tab=farm", null)).toBe("/echo-lab?tab=farm");
    expect(linkCharacter({ A: { weapon: "x" }, B: { weapon: "y" }, C: {} }, "B")).toBe("B");
    expect(linkCharacter({ A: { weapon: "x" }, B: { weapon: "y" }, C: {} }, "C")).toBe("A"); // shown, but not set up
    expect(linkCharacter({ C: {} }, "C")).toBeNull();
    expect(linkCharacter(null, null)).toBeNull();
  });
});

describe("the fold and the filter", () => {
  const e = (id: string, date: string, extra: Partial<WhatsNewEntry> = {}): WhatsNewEntry => ({ ...entry(id, date), ...extra });
  const DAYS = groupByDate([e("f1", "2026-12-06"), e("e1", "2026-12-05"), e("e2", "2026-12-05"), e("d1", "2026-12-01"), e("c1", "2026-11-30"), e("c2", "2026-11-20"), e("b1", "2026-10-27")]);

  it("keeps the newest two release days open and folds every older one under its month, newest month first", () => {
    const { open, months } = foldByMonth(DAYS, new Set());
    expect(open.map((g) => g.date)).toEqual(["2026-12-06", "2026-12-05"]);
    expect(months.map((m) => [m.label, m.count, m.groups.map((g) => g.date)])).toEqual([
      ["December 2026", 1, ["2026-12-01"]],
      ["November 2026", 2, ["2026-11-30", "2026-11-20"]],
      ["October 2026", 1, ["2026-10-27"]],
    ]);
  });

  it("keeps a day open when it holds an entry new on this visit, however old", () => {
    const { open, months } = foldByMonth(DAYS, new Set(["c2"]));
    expect(open.map((g) => g.date)).toEqual(["2026-12-06", "2026-12-05", "2026-11-20"]);
    expect(months.find((m) => m.month === "2026-11")?.groups.map((g) => g.date)).toEqual(["2026-11-30"]);
  });

  it("reads the days from the data: a day added later is simply the newest, and a short list folds nothing", () => {
    const later = groupByDate([e("g1", "2026-12-07"), ...DAYS.flatMap((g) => g.entries)]);
    expect(foldByMonth(later, new Set()).open.map((g) => g.date)).toEqual(["2026-12-07", "2026-12-06"]);
    expect(foldByMonth(DAYS.slice(0, 2), new Set()).months).toEqual([]);
    expect(foldByMonth([], new Set())).toEqual({ open: [], months: [] });
  });

  it("a long day lists its first things and folds the rest; a day a little over is left whole", () => {
    const day = (n: number) => Array.from({ length: n }, (_, i) => `e${i + 1}`);
    expect(splitDay(day(3))).toEqual({ head: day(3), rest: [] });
    expect(splitDay(day(DAY_WHOLE_UP_TO)), "at the limit: whole").toEqual({ head: day(DAY_WHOLE_UP_TO), rest: [] });
    const long = splitDay(day(DAY_WHOLE_UP_TO + 1));
    expect(long.head, "the file's order, first things first").toEqual(day(DAY_SHOWN));
    expect(long.rest).toEqual(day(DAY_WHOLE_UP_TO + 1).slice(DAY_SHOWN));
    expect(splitDay(day(23)).rest).toHaveLength(23 - DAY_SHOWN);
    expect(splitDay([])).toEqual({ head: [], rest: [] });
    // the fold is worth a tap: never over fewer than four things
    expect(DAY_WHOLE_UP_TO + 1 - DAY_SHOWN).toBeGreaterThanOrEqual(4);
  });

  it("the page stays a few screens: the newest two days of the real list show at most a handful of things each", () => {
    const { open } = foldByMonth(groupByDate(WHATS_NEW), new Set());
    const inView = open.reduce((n, g) => n + splitDay(g.entries).head.length, 0);
    expect(inView, "things in view when the page opens").toBeLessThanOrEqual(2 * DAY_WHOLE_UP_TO);
  });

  it("names a month in words", () => {
    expect(monthLabel("2026-11")).toBe("November 2026");
    expect(monthLabel("nonsense")).toBe("nonsense");
  });

  it("finds every word of a search in the title, the text or where it is, in any case; and keeps one kind", () => {
    const list = [e("a", "2026-12-01", { title: "Team rankings filter", tag: "fix" }), e("b", "2026-12-01", { text: "The ROVER brief", where: "Tools+ menu › Teams", tag: "better" }), e("c", "2026-12-01", { tag: "fix" })];
    expect(filterEntries(list, { tag: null, query: "" }).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(filterEntries(list, { tag: null, query: "  rover   teams " }).map((x) => x.id)).toEqual(["b"]);
    expect(filterEntries(list, { tag: null, query: "team" }).map((x) => x.id)).toEqual(["a", "b"]);
    expect(filterEntries(list, { tag: "fix", query: "" }).map((x) => x.id)).toEqual(["a", "c"]);
    expect(filterEntries(list, { tag: "fix", query: "rover" })).toEqual([]);
  });

  it("takes a tag from the address only when it is one the list knows", () => {
    expect(readTag("fix")).toBe("fix");
    for (const raw of [undefined, null, "", "Fix", "nope", ["fix"]]) expect(readTag(raw)).toBeNull();
    expect([...WHATS_NEW_TAGS].sort()).toEqual(Object.keys(TAG_LABELS).sort());
  });
});

describe("the entries as shipped", () => {
  // every route path main.ts registers, read from its source (main.ts mounts the app, so it cannot be imported here)
  const mainTs = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../main.ts"), "utf8");
  const literal = new Set([...mainTs.matchAll(/\{\s*path:\s*"(\/[^":*]*)"/g)].map((m) => m[1]));
  // routes with a parameter (/kit/:name): a link fills it with one path segment
  const withParams = [...mainTs.matchAll(/\{\s*path:\s*"(\/[^"*]*:[^"*]*)"/g)].map(
    (m) => new RegExp(`^${m[1].replace(/:[A-Za-z]+/g, "[^/]+")}$`),
  );
  const routes = { has: (path: string) => literal.has(path) || withParams.some((re) => re.test(path)) };

  it("says nothing a player cannot read: no pull-request numbers in an entry's words", () => {
    const withNumbers = WHATS_NEW.filter((e) => /#\d+/.test(`${e.title} ${e.text} ${e.where}`)).map((e) => e.id);
    expect(withNumbers).toEqual([]);
  });

  it("has ids that are unique and plain, and dates that are real days, newest block first", () => {
    const ids = WHATS_NEW.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of WHATS_NEW) {
      expect(e.id, e.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(e.date, e.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(`${e.date}T00:00:00Z`).toISOString().slice(0, 10), e.id).toBe(e.date);
    }
    const dates = WHATS_NEW.map((e) => e.date);
    expect(dates, "the file lists newer entries above older ones").toEqual([...dates].sort().reverse());
  });

  it("gives every entry a title, a sentence, where to find it and a tag the page can label", () => {
    for (const e of WHATS_NEW) {
      expect(e.title.trim().length, e.id).toBeGreaterThan(3);
      expect(e.text.trim().length, e.id).toBeGreaterThan(30);
      expect(e.text.trim().endsWith("."), `${e.id}: the text is a sentence`).toBe(true);
      expect(e.where.trim().length, e.id).toBeGreaterThan(3);
      if (e.tag) expect(TAG_LABELS[e.tag], e.id).toBeTruthy();
    }
  });

  it("links every entry to a route this app has", () => {
    expect(routes.has("/account")).toBe(true); // the reader found main.ts's routes
    expect(routes.has(WHATS_NEW_PATH)).toBe(true);
    expect(routes.has("/kit/lily"), "a route with a parameter").toBe(true);
    expect(routes.has("/kit/lily/extra"), "a parameter is one segment").toBe(false);
    for (const e of WHATS_NEW) {
      if (e.link === undefined) continue; // history: a thing no longer on the site (next test)
      expect(e.link.startsWith("/"), e.id).toBe(true);
      // a resonator goes into the query, which falls away without an account; in the path it would stay a placeholder
      expect(e.link.split("?")[0], `${e.id}: no placeholder in the path`).not.toContain("{");
      const path = entryLink(e.link, "Someone").split(/[?#]/)[0];
      expect(routes.has(path), `${e.id} → ${path} is not a route in main.ts`).toBe(true);
      expect(routes.has(entryLink(e.link, null).split(/[?#]/)[0]), `${e.id} with no account`).toBe(true);
    }
    expect(WHATS_NEW.filter((e) => e.link).length, "nearly every entry opens something").toBeGreaterThan(20);
  });

  it("sends nobody to Optimize team, which left with Ryan's #749 (2026-11-30): its entries stay as history, unlinked", () => {
    const about = WHATS_NEW.filter((e) => /optimi[sz]e team|team optimi[sz]er/i.test(`${e.title} ${e.text} ${e.where}`));
    expect(about.map((e) => e.id)).toContain("optimize-team-keeps-result");
    for (const e of about) {
      expect(e.link, `${e.id} has no Open link`).toBeUndefined();
      expect(e.where, `${e.id} says it is gone, not where to tap`).toMatch(/^No longer on the site/);
    }
  });

  it("is itself a plus page in the menu and the palette", () => {
    expect(PLUS_PAGES.some((p) => p.path === WHATS_NEW_PATH)).toBe(true);
  });
});
