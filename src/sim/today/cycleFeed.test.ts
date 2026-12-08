// Wuthering Tools+ — resolveCycle: which window an endgame row shows, the game's season list or the rules' anchor.
// Every case names its server: Asia UTC+8, America UTC−5, Europe UTC+1; seasons turn at 04:00 server time.
import { describe, expect, it } from "vitest";
import toaRaw from "../gameData/__fixtures__/toaSeasons.json";
import wastesRaw from "../gameData/__fixtures__/wastesSeasons.json";
import { TOA_SEASONS, WASTES_SEASONS, type SeasonWindow } from "../gameData/seasons";
import { resolveCycle } from "./cycleFeed";
import { RULES } from "./rules";

const toaRule = RULES.cycles.find((c) => c.id === "toa")!;
const wwRule = RULES.cycles.find((c) => c.id === "ww")!;
const TOA = TOA_SEASONS.decode(toaRaw)!;
const WW = WASTES_SEASONS.decode(wastesRaw)!;
/** a server wall clock → epoch ms */
const at = (y: number, mo: number, d: number, h: number, min: number, off: number) => Date.UTC(y, mo - 1, d, h, min) - off * 3_600_000;
const ASIA = 8;
const AMERICA = -5;
const EUROPE = 1;

describe("resolveCycle", () => {
  it("decodes the fixtures it leans on", () => {
    expect(TOA.map((w) => w.id)).toContain(43);
    expect(WW.map((w) => w.id)).toContain(24);
  });

  const cases: Array<{
    name: string;
    rule: typeof toaRule;
    list: SeasonWindow[] | null;
    now: number;
    off: number;
    source: "feed" | "anchor";
    season: number | null;
    startMs: number;
    nextMs: number;
    anchorNextMs?: number | null;
    nextSeason?: number | null;
  }> = [
    {
      name: "Asia, 2026-12-07 05:00: the feed's Season 43, which the anchor agrees with",
      rule: toaRule,
      list: TOA,
      now: at(2026, 12, 7, 5, 0, ASIA),
      off: ASIA,
      source: "feed",
      season: 43,
      startMs: at(2026, 12, 7, 4, 0, ASIA),
      nextMs: at(2027, 1, 4, 4, 0, ASIA),
      anchorNextMs: null,
      nextSeason: null,
    },
    {
      name: "America, the same moment (2026-12-06 16:00 there): still Season 42, then Season 43",
      rule: toaRule,
      list: TOA,
      now: at(2026, 12, 7, 5, 0, ASIA),
      off: AMERICA,
      source: "feed",
      season: 42,
      startMs: at(2026, 11, 9, 4, 0, AMERICA),
      nextMs: at(2026, 12, 7, 4, 0, AMERICA),
      anchorNextMs: null,
      nextSeason: 43,
    },
    {
      name: "Europe, 2026-12-07 03:59: one minute of Season 42 left",
      rule: toaRule,
      list: TOA,
      now: at(2026, 12, 7, 3, 59, EUROPE),
      off: EUROPE,
      source: "feed",
      season: 42,
      startMs: at(2026, 11, 9, 4, 0, EUROPE),
      nextMs: at(2026, 12, 7, 4, 0, EUROPE),
      nextSeason: 43,
    },
    {
      name: "Asia, Whimpering Wastes: Season 24 from the list (the anchor has no number)",
      rule: wwRule,
      list: WW,
      now: at(2026, 12, 7, 12, 0, ASIA),
      off: ASIA,
      source: "feed",
      season: 24,
      startMs: at(2026, 11, 23, 4, 0, ASIA),
      nextMs: at(2026, 12, 21, 4, 0, ASIA),
      anchorNextMs: null,
    },
    {
      name: "no list: the anchor, as before",
      rule: toaRule,
      list: null,
      now: at(2026, 12, 7, 5, 0, ASIA),
      off: ASIA,
      source: "anchor",
      season: 43,
      startMs: at(2026, 12, 7, 4, 0, ASIA),
      nextMs: at(2027, 1, 4, 4, 0, ASIA),
    },
    {
      name: "an empty list: the anchor",
      rule: wwRule,
      list: [],
      now: at(2026, 12, 7, 5, 0, ASIA),
      off: ASIA,
      source: "anchor",
      season: null,
      startMs: at(2026, 11, 23, 4, 0, ASIA),
      nextMs: at(2026, 12, 21, 4, 0, ASIA),
    },
    {
      name: "past the list's last season: the anchor",
      rule: toaRule,
      list: TOA,
      now: at(2027, 2, 1, 12, 0, ASIA),
      off: ASIA,
      source: "anchor",
      season: 45,
      startMs: at(2027, 2, 1, 4, 0, ASIA),
      nextMs: at(2027, 3, 1, 4, 0, ASIA),
    },
    {
      name: "between two seasons (a gap in the list): the anchor",
      rule: toaRule,
      list: [
        { id: 42, name: "Season 42", start: "2026-11-09", end: "2026-12-05" },
        { id: 43, name: "Season 43", start: "2026-12-08", end: "2027-01-04" },
      ],
      now: at(2026, 12, 6, 12, 0, ASIA),
      off: ASIA,
      source: "anchor",
      season: 42,
      startMs: at(2026, 11, 9, 4, 0, ASIA),
      nextMs: at(2026, 12, 7, 4, 0, ASIA),
    },
    {
      name: "a running season of 3 days is not believed: the anchor",
      rule: toaRule,
      list: [{ id: 43, name: "Season 43", start: "2026-12-07", end: "2026-12-10" }],
      now: at(2026, 12, 8, 12, 0, ASIA),
      off: ASIA,
      source: "anchor",
      season: 43,
      startMs: at(2026, 12, 7, 4, 0, ASIA),
      nextMs: at(2027, 1, 4, 4, 0, ASIA),
    },
    {
      name: "a running season of 90 days is not believed: the anchor",
      rule: toaRule,
      list: [{ id: 43, name: "Season 43", start: "2026-12-07", end: "2027-03-07" }],
      now: at(2026, 12, 8, 12, 0, ASIA),
      off: ASIA,
      source: "anchor",
      season: 43,
      startMs: at(2026, 12, 7, 4, 0, ASIA),
      nextMs: at(2027, 1, 4, 4, 0, ASIA),
    },
    {
      name: "a season stretched by a week: the feed's dates, and the anchor's other date carried",
      rule: toaRule,
      list: [
        { id: 43, name: "Season 43", start: "2026-12-07", end: "2027-01-11" },
        { id: 44, name: "Season 44", start: "2027-01-11", end: "2027-02-08" },
      ],
      now: at(2026, 12, 8, 12, 0, ASIA),
      off: ASIA,
      source: "feed",
      season: 43,
      startMs: at(2026, 12, 7, 4, 0, ASIA),
      nextMs: at(2027, 1, 11, 4, 0, ASIA),
      anchorNextMs: at(2027, 1, 4, 4, 0, ASIA),
      nextSeason: 44,
    },
    {
      name: "the next season starting a day after this one ends is not named",
      rule: toaRule,
      list: [
        { id: 43, name: "Season 43", start: "2026-12-07", end: "2027-01-04" },
        { id: 44, name: "Season 44", start: "2027-01-05", end: "2027-02-01" },
      ],
      now: at(2026, 12, 8, 12, 0, ASIA),
      off: ASIA,
      source: "feed",
      season: 43,
      startMs: at(2026, 12, 7, 4, 0, ASIA),
      nextMs: at(2027, 1, 4, 4, 0, ASIA),
      nextSeason: null,
    },
  ];

  for (const c of cases) {
    it(c.name, () => {
      const r = resolveCycle(c.rule, c.list, c.now, c.off)!;
      expect(r.source).toBe(c.source);
      expect(r.season).toBe(c.season);
      expect(r.startMs).toBe(c.startMs);
      expect(r.nextMs).toBe(c.nextMs);
      if (c.anchorNextMs !== undefined) expect(r.anchorNextMs).toBe(c.anchorNextMs);
      if (c.nextSeason !== undefined) expect(r.nextSeason).toBe(c.nextSeason);
      if (c.source === "anchor") {
        // never a mix: an anchor row carries nothing of the feed
        expect(r.anchorNextMs).toBeNull();
        expect(r.nextSeason).toBeNull();
      }
    });
  }
});
