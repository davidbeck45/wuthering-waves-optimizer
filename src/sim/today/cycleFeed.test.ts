// Wuthering Tools+ — resolveCycle: which window an endgame row shows, the game's season list or the rules' anchor.
// Every case names its server: Asia UTC+8, America UTC−5, Europe UTC+1; seasons turn at 04:00 server time.
import { describe, expect, it } from "vitest";
import toaRaw from "../gameData/__fixtures__/toaSeasons.json";
import wastesRaw from "../gameData/__fixtures__/wastesSeasons.json";
import { TOA_SEASONS, WASTES_SEASONS, type SeasonWindow } from "../gameData/seasons";
import { periodOf } from "./checklist";
import { matrixPhaseName, resolveCycle } from "./cycleFeed";
import matrixRaw from "../gameData/__fixtures__/matrixPhases.json";
import { MATRIX_PHASES } from "../gameData/seasons";
import { cyclesEndingSoon } from "./durations";
import { toaLineOf } from "./accountReads";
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

describe("the readers follow the one list of windows (a Tower season stretched by a week, Asia UTC+8)", () => {
  const stretched: SeasonWindow[] = [
    { id: 43, name: "Season 43", start: "2026-12-07", end: "2027-01-11" },
    { id: 44, name: "Season 44", start: "2027-01-11", end: "2027-02-08" },
  ];
  // 2027-01-03 12:00: the anchor says the Tower resets tomorrow, the game data says in eight days
  const now = at(2027, 1, 3, 12, 0, ASIA);
  const rows = [toaRule, wwRule].map((rule) => ({ rule, window: resolveCycle(rule, rule.id === "toa" ? stretched : null, now, ASIA) }));
  const cycles = Object.fromEntries(rows.map((r) => [r.rule.id, r.window]));

  it("Ending soon does not list a Tower that the game data says runs another week", () => {
    expect(cyclesEndingSoon(rows, now).map((c) => c.rule.id)).toEqual([]);
    // the anchor alone would have listed it
    const anchorRows = [toaRule].map((rule) => ({ rule, window: resolveCycle(rule, null, now, ASIA) }));
    expect(cyclesEndingSoon(anchorRows, now).map((c) => c.rule.id)).toEqual(["toa"]);
  });

  it("the checklist's Tower item keeps its tick until the game data's reset, and is not approximate", () => {
    const p = periodOf("cycle:toa", { now, offsetHours: ASIA, phase: null, cycles })!;
    expect(p.startMs).toBe(at(2026, 12, 7, 4, 0, ASIA));
    expect(p.nextMs).toBe(at(2027, 1, 11, 4, 0, ASIA));
    expect(p.approx).toBe(false);
    // the Wastes row still stands on its anchor: approximate, as before
    expect(periodOf("cycle:ww", { now, offsetHours: ASIA, phase: null, cycles })!.approx).toBe(true);
  });

  it("without the page's windows the checklist falls back to the anchor", () => {
    expect(periodOf("cycle:toa", { now, offsetHours: ASIA, phase: null })!.nextMs).toBe(at(2027, 1, 4, 4, 0, ASIA));
  });

  it("the Tower line reads the feed's season number", () => {
    const check = { season: 42, computedAt: 1, results: [{ floorId: "f1", seconds: 100 }], fp: "x" };
    expect(toaLineOf(check as never, cycles.toa!.season, () => "x")).toEqual({ state: "old", season: 43 });
  });
});

describe("matrixPhaseName", () => {
  const PHASES = MATRIX_PHASES.decode(matrixRaw)!;
  const rule = { cycle: "Adversity Vanguard", cycleNumber: 2 };
  it("names the phase the row counts, in the rules' cycle", () => {
    expect(matrixPhaseName(PHASES, rule, 4, 4)).toBe("S2 Phase 4");
    // the game's own spelling, whatever it is
    expect(matrixPhaseName(PHASES, rule, 2, 4)).toBe("S2 Phase Two");
  });
  it("names nothing without a list, a number, or past the cycle's phases", () => {
    expect(matrixPhaseName(null, rule, 4, 4)).toBeNull();
    expect(matrixPhaseName(PHASES, rule, null, 4)).toBeNull();
    expect(matrixPhaseName(PHASES, rule, 5, 4)).toBeNull();
  });
  it("names nothing for a cycle the list does not hold, or holds with more phases than the rules count", () => {
    expect(matrixPhaseName(PHASES, { cycle: "Another Cycle", cycleNumber: 3 }, 1, 4)).toBeNull();
    expect(matrixPhaseName(PHASES, { cycle: "Adversity Vanguard", cycleNumber: 3 }, 1, 4)).toBeNull();
    expect(matrixPhaseName(PHASES, rule, 1, 3)).toBeNull();
  });
});

describe("resolveCycle on a list that makes no sense (second check)", () => {
  const now = at(2026, 12, 7, 5, 0, ASIA);
  const anchor = resolveCycle(wwRule, null, now, ASIA)!;
  const edit = (id: number, patch: Partial<SeasonWindow>) => WW.map((w) => (w.id === id ? { ...w, ...patch } : w));
  it.each([
    ["the running season is 3 days long", edit(24, { start: "2026-12-06", end: "2026-12-09" } as Partial<SeasonWindow>)],
    ["the running season's finish is before its start", edit(24, { end: "2026-11-20" } as Partial<SeasonWindow>)],
    ["the running season overlaps the next one by a week", edit(24, { end: "2026-12-28" } as Partial<SeasonWindow>)],
    ["the running season overlaps the one before it", edit(23, { end: "2026-12-01" } as Partial<SeasonWindow>)],
  ])("%s: the row falls back to the anchor", (_name, list) => {
    const r = resolveCycle(wwRule, list, now, ASIA)!;
    expect(r.source).toBe("anchor");
    expect(r.startMs).toBe(anchor.startMs);
    expect(r.nextMs).toBe(anchor.nextMs);
    expect(r.nextSeason).toBeNull();
  });
});
