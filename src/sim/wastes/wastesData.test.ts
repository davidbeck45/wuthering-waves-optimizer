// Wuthering Tools+ — the Whimpering Wastes decoder (wastesData.ts) on the two seasons the game-data feed gave on
// 2026-12-07 (Season 24, running, and Season 25, which has not begun), on broken forms of them, and the release guard
// the page leans on: which season a clock and a server region give.
import { describe, expect, it } from "vitest";
import season24 from "./__fixtures__/season24.json";
import season25 from "./__fixtures__/season25.json";
import wastesList from "../gameData/__fixtures__/wastesSeasons.json";
import { byAttribute, countdown, decodeWastesSeason, LIMITS, reviveWastesSeason, UNKNOWN_ATTRIBUTE, wastesSeasonResource, type WastesSeason } from "./wastesData";
import { currentWindow, nextWindow, WASTES_SEASONS } from "../gameData/seasons";
import { loadGameResource, readHeld, GAME_DATA_PREFIX } from "../gameData/cache";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    map: m,
  };
}

describe("decodeWastesSeason on the feed's real answers", () => {
  const s = decodeWastesSeason(season24, 24)!;

  it("keeps the two groups and their six stages in the game's order", () => {
    expect(s.season).toBe(24);
    expect(s.name).toBe("Season 24");
    expect(s.groups.map((g) => g.name)).toEqual(["Respawning Waters: Chasm", "Respawning Waters: Torrents"]);
    expect(s.groups[0]!.stages.map((x) => x.title)).toEqual(["Doomstrand", "Whirlpool", "Riptide", "Tempest", "Seabane"]);
    expect(s.groups[1]!.stages.map((x) => x.title)).toEqual(["Infinite Torrents"]);
  });

  it("gives each stage its ranks, its rule as plain text and two halves", () => {
    const riptide = s.groups[0]!.stages[2]!;
    expect(riptide.ranks).toEqual([
      { rank: "B", score: 1500 },
      { rank: "A", score: 2500 },
      { rank: "S", score: 3500 },
    ]);
    expect(riptide.endless).toBe(false);
    expect(riptide.rule).not.toMatch(/<|>/);
    expect(riptide.rule).toContain("Mistune");
    expect(riptide.rule.split("\n").length).toBeGreaterThan(1);
    expect(riptide.halves).toHaveLength(2);
    expect(riptide.halves[0]!.note).toBe("When entering a Challenge, Concerto Energy is restored to 100%");
    expect(riptide.halves[0]!.effects).toEqual([{ name: "Electro RES", text: "Increase Electro RES by 20%" }]);
    const endless = s.groups[1]!.stages[0]!;
    expect(endless.endless).toBe(true);
    expect(endless.ranks.map((r) => r.rank)).toEqual(["B", "A", "S", "SS", "SSS"]);
  });

  it("lists each half's enemies with their attribute, and reads a half's attributes at a glance", () => {
    const tempest2 = s.groups[0]!.stages[3]!.halves[1]!;
    expect(tempest2.enemies.find((e) => e.name === "Chasm Guardian")).toMatchObject({ attribute: "Havoc", count: 1 });
    const groups = byAttribute(tempest2.enemies);
    expect(groups[0]).toMatchObject({ attribute: "Havoc", listed: 4 });
    expect(groups.map((g) => g.attribute)).toEqual(["Havoc", "Glacio", "Physical"]);
  });

  it("keeps the four tokens' names and rarity, and no text it cannot source", () => {
    expect(s.tokens.map((t) => t.name)).toEqual(["Reveler Captain's Seal", "The Mirror Reflecting the Beyond", "The Craft of Endless Inspiration", "Torch that Ignites the Lasting Night"]);
    expect(s.tokens.map((t) => t.quality)).toEqual([4, 5, 5, 5]);
    expect(Object.keys(s.tokens[0]!).sort()).toEqual(["icon", "name", "quality"]);
  });

  it("is small enough to store: far under the cache's cap", () => {
    const size = JSON.stringify(s).length;
    expect(size).toBeLessThan(30_000);
  });

  it("reads Season 25 too, and refuses an answer for another season than the one asked for", () => {
    expect(decodeWastesSeason(season25, 25)?.season).toBe(25);
    expect(decodeWastesSeason(season25, 24)).toBeNull();
    expect(wastesSeasonResource(24).decode(season25)).toBeNull();
  });

  it("revives what it stored, and drops a stored entry that was changed by hand", () => {
    const stored = clone(s);
    expect(reviveWastesSeason(stored, 24)).toEqual(s);
    expect(reviveWastesSeason(stored, 25)).toBeNull();
    const bad = clone(s) as unknown as { groups: Array<{ stages: Array<{ halves: Array<{ enemies: Array<{ count: unknown }> }> }> }> };
    bad.groups[0]!.stages[0]!.halves[0]!.enemies[0]!.count = "6";
    expect(reviveWastesSeason(bad, 24)).toBeNull();
    const evil = clone(s);
    evil.tokens[0]!.icon = "https://example.com/resource/x.webp";
    expect(reviveWastesSeason(evil, 24)).toBeNull();
  });
});

describe("decodeWastesSeason on broken answers", () => {
  const base = (): Record<string, any> => clone(season24) as Record<string, any>;

  it("is null for an answer that is no season", () => {
    expect(decodeWastesSeason(null)).toBeNull();
    expect(decodeWastesSeason([])).toBeNull();
    expect(decodeWastesSeason({ error: true, statusCode: 404, message: "Not Found" })).toBeNull();
    expect(decodeWastesSeason({ ...base(), season: "24" })).toBeNull();
  });

  it("falls back to the flat list when the groups are missing, and is null with neither", () => {
    const a = base();
    delete a.stageGroups;
    expect(decodeWastesSeason(a)!.groups).toHaveLength(1);
    expect(decodeWastesSeason(a)!.groups[0]!.stages).toHaveLength(6);
    delete a.levels;
    expect(decodeWastesSeason(a)).toBeNull();
  });

  it("leaves out a stage without halves, and a half without enemies", () => {
    const a = base();
    delete a.stageGroups[0].levels[0].stages;
    a.stageGroups[0].levels[1].stages[1].monsters = [];
    const s = decodeWastesSeason(a)!;
    expect(s.groups[0]!.stages.map((x) => x.title)).toEqual(["Whirlpool", "Riptide", "Tempest", "Seabane"]);
    expect(s.groups[0]!.stages[0]!.halves).toHaveLength(1);
  });

  it("lists an enemy without an attribute under its own heading, and counts a repeated name", () => {
    const a = base();
    const half = a.stageGroups[0].levels[0].stages[0];
    delete half.monsters[0].element;
    half.monsters.push(clone(half.monsters[1]), clone(half.monsters[1]));
    const enemies = decodeWastesSeason(a)!.groups[0]!.stages[0]!.halves[0]!.enemies;
    expect(enemies[0]).toMatchObject({ name: "Dwarf Cassowary", attribute: UNKNOWN_ATTRIBUTE });
    expect(enemies.find((e) => e.name === "Rage Against the Statue")!.count).toBe(3);
    expect(byAttribute(enemies).at(-1)!.attribute).toBe(UNKNOWN_ATTRIBUTE);
  });

  it("bounds a 10,000 character text and a list of a thousand enemies", () => {
    const a = base();
    a.stageGroups[0].levels[0].desc = "x".repeat(10_000);
    a.stageGroups[0].levels[0].title = "<b>" + "y".repeat(10_000) + "</b>";
    a.stageGroups[0].levels[0].stages[0].monsters = Array.from({ length: 1000 }, (_, i) => ({ name: `Enemy ${i}`, element: { name: "Havoc" } }));
    const st = decodeWastesSeason(a)!.groups[0]!.stages[0]!;
    expect(st.rule.length).toBeLessThanOrEqual(LIMITS.rule);
    expect(st.rule.endsWith("…")).toBe(true);
    expect(st.title.length).toBeLessThanOrEqual(LIMITS.name);
    expect(st.title).not.toContain("<");
    expect(st.halves[0]!.enemies.length).toBeLessThanOrEqual(LIMITS.enemies);
  });

  it("loses only the field where a number stands for a string or a string for a number", () => {
    const a = base();
    a.stageGroups[0].levels[0].title = 1500;
    a.stageGroups[0].levels[1].targetScore = ["1500", 2000, 2500];
    a.stageGroups[0].levels[2].stages[0].monsters[0].name = 42;
    a.stageGroups[0].levels[2].stages[0].monsters[1].element.name = 7;
    a.buffItems[0].item.name = 3;
    a.buffItems[1].item.icon = "javascript:alert(1)";
    const s = decodeWastesSeason(a)!;
    expect(s.groups[0]!.stages.map((x) => x.title)).toEqual(["Whirlpool", "Riptide", "Tempest", "Seabane"]);
    expect(s.groups[0]!.stages[0]!.ranks).toEqual([]);
    const half = s.groups[0]!.stages[1]!.halves[0]!;
    expect(half.enemies.map((e) => e.name)).not.toContain("Zip Zap");
    expect(half.enemies[0]!.attribute).toBe(UNKNOWN_ATTRIBUTE);
    expect(s.tokens).toHaveLength(3);
    expect(s.tokens[0]!.icon).toBeNull();
  });
});

describe("the release guard on the Wastes list", () => {
  const list = WASTES_SEASONS.decode(wastesList)!;
  const asiaReset = Date.UTC(2026, 11, 20, 20); // 2026-12-21 04:00 at UTC+8
  const minute = 60_000;

  it("Asia: Season 24 a minute before 2026-12-21 04:00 server time, Season 25 a minute after", () => {
    expect(currentWindow(list, asiaReset - minute, 8)!.id).toBe(24);
    expect(currentWindow(list, asiaReset + minute, 8)!.id).toBe(25);
    expect(nextWindow(list, asiaReset - minute, 8)!.id).toBe(25);
  });

  it("America (UTC−5): still Season 24 at that same moment", () => {
    expect(currentWindow(list, asiaReset + minute, -5)!.id).toBe(24);
  });

  it("past the end of the list there is no current season", () => {
    expect(currentWindow(list, Date.UTC(2027, 5, 1), 8)).toBeNull();
  });
});

describe("the season resource in the cache", () => {
  it("stores the small form under wastes:<n>, keeps two seasons, and asks for whiwa/<n> only", async () => {
    const storage = memoryStorage();
    const asked: string[] = [];
    const fetchImpl = (async (url: string) => {
      asked.push(String(url));
      const body = String(url).endsWith("/whiwa/24") ? season24 : String(url).endsWith("/whiwa/25") ? season25 : { error: true, statusCode: 404, message: "x" };
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    for (const n of [23, 24, 25]) {
      const res = wastesSeasonResource(n);
      const { refreshed } = loadGameResource(res, { storage, fetchImpl, now: 1_000 + n });
      await refreshed;
    }
    expect(asked.every((u) => /\/whiwa\/2[345]$/.test(u))).toBe(true);
    const keys = [...storage.map.keys()].filter((k) => k.startsWith(GAME_DATA_PREFIX));
    expect(keys.sort()).toEqual([`${GAME_DATA_PREFIX}wastes:24`, `${GAME_DATA_PREFIX}wastes:25`]);
    const held = readHeld(wastesSeasonResource(24), { storage, now: 2_000 });
    expect((held.data as WastesSeason).groups).toHaveLength(2);
    expect(storage.map.get(`${GAME_DATA_PREFIX}wastes:24`)!.length).toBeLessThan(30_000);
  });

  it("still serves the visit when the storage is full: the answer shows, nothing is held", async () => {
    const full = { getItem: () => null, setItem: () => { throw new DOMException("full", "QuotaExceededError"); }, removeItem: () => {}, key: () => null, length: 0 };
    const fetchImpl = (async () => new Response(JSON.stringify(season24), { status: 200 })) as unknown as typeof fetch;
    const { refreshed } = loadGameResource(wastesSeasonResource(24), { storage: full, fetchImpl, now: 5_000 });
    const got = await refreshed!;
    expect(got.error).toBeNull();
    expect(got.data!.groups[0]!.stages).toHaveLength(5);
    expect(readHeld(wastesSeasonResource(24), { storage: full, now: 6_000 }).data).toBeNull();
  });

  it("refuses a season that is not a positive whole number", () => {
    expect(() => wastesSeasonResource(0)).toThrow();
    expect(() => wastesSeasonResource(Number.NaN)).toThrow();
  });
});

describe("countdown", () => {
  it("reads days and hours, hours and minutes, minutes", () => {
    expect(countdown(13 * 86_400_000 + 4 * 3_600_000 + 5, 0)).toBe("13 d 4 h");
    expect(countdown(5 * 3_600_000 + 7 * 60_000, 0)).toBe("5 h 07 m");
    expect(countdown(12 * 60_000, 0)).toBe("12 m");
    expect(countdown(0, 5)).toBe("0 m");
  });
});
