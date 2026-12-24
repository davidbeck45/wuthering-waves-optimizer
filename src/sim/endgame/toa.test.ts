// The ToA clear check's pure pieces: season data and its release guard, kill time off a damage curve, crests and
// calibration, the Vigor plan, the effect DSL, and the candidate pick (released content only).
import { wornAsSolved } from "../engine/__fixtures__/wornAsSolved";
import { describe, expect, it } from "vitest";
import type { MineSolve, RileyAccount, RileyEngine, RileyTeamInfo } from "../engine/rileyRun";
import { clearSecondsUsed, clockText, crestBoundaries, crestsFor, defaultPace, nextCrest, paceOf, parseClock, readClearLog, teamSignature, type ClearLog } from "./crests";
import { engineProfileOf, fidelityOf, hasGear, knownEffect, playable, profileSignature, rampAt, resTable, type FloorEffect } from "./effects";
import { crossing, damageAt, killTime, loopsEnd, steadyRate, type CurveLike } from "./killTime";
import {
  countdown,
  countsKnown,
  floorChips,
  gameRes,
  guessRegion,
  hpPending,
  hpSegments,
  hpSources,
  loadSeason,
  playableSeason,
  releasedSeasons,
  resSegments,
  resSource,
  seasonStatus,
  segmentProfiles,
  serverMoment,
  timedFloors,
  toaIndex,
  type ToaFloor,
  type ToaIndex,
  type ToaSeason,
} from "./toaData";
import { ENGINE_REFUSED } from "../engine/rileyRun";
import { checkKey, failedTeams, stoppedTeams, fieldableKeys, floorFactor, pickCandidates, pinnedAccounts, planInputOf, rankFloor, runToaCheck, seasonProfiles, standInMembers, type ToaCheck, type ToaRunner } from "./toaRun";
import { nearMisses, planAlternatives, planVigor, vigorPool, type PlanInput, type PlanStage } from "./vigorPlan";

const DAY = 86_400_000;
const S41 = (): Promise<ToaSeason> => loadSeason(toaIndex.seasons.find((s) => s.season === 41)!);
const S42 = (): Promise<ToaSeason> => loadSeason(toaIndex.seasons.find((s) => s.season === 42)!);
const S43 = (): Promise<ToaSeason> => loadSeason(toaIndex.seasons.find((s) => s.season === 43)!);

/* ------------------------------------------------------------------------------------------ season data */

describe("season data and the release guard", () => {
  const index: ToaIndex = {
    v: 1,
    seasons: [
      { season: 40, start: "2026-09-14", end: "2026-10-12", resetHour: 4, file: "s40.json" },
      { season: 41, start: "2026-10-12", end: "2026-11-09", resetHour: 4, file: "s41.json" },
      // an upstream list flagged this one "current" too early: only the date counts
      { season: 42, start: "2026-11-09", end: "2026-12-07", resetHour: 4, file: "s42.json" },
    ],
  };

  it("drops a season that hasn't started on the player's server clock, whatever an upstream flag says", () => {
    const now = Date.UTC(2026, 9, 26, 12);
    expect(releasedSeasons(index, now).map((s) => s.season)).toEqual([40, 41]);
    expect(seasonStatus(index, now).entry?.season).toBe(41);
    // 04:00 server time on 11-09: Asia (UTC+8) has rolled over at 20:00 UTC the day before, America (UTC−5) not yet
    const asiaReset = serverMoment("2026-11-09", 4, 8);
    expect(asiaReset).toBe(Date.UTC(2026, 10, 8, 20));
    expect(seasonStatus(index, asiaReset + 1000, 8).entry?.season).toBe(42);
    expect(seasonStatus(index, asiaReset + 1000, -5).entry?.season).toBe(41);
  });

  it("only ships seasons that have started (the generated index), with S41 parsing", async () => {
    // the index as synced on 2026-12-07, the day Season 43 began: nothing later is in it
    expect(toaIndex.seasons.every((s) => s.start <= "2026-12-07")).toBe(true);
    expect(toaIndex.seasons.map((s) => s.season)).toEqual([41, 42, 43]);
    const s = await S41();
    expect(s.season).toBe(41);
    expect(s.towers.map((t) => t.id)).toEqual(["resonant", "hazard", "echoing"]);
    expect(s.towers.flatMap((t) => t.floors)).toHaveLength(12);
    expect(s.credits.hp).toBe("Floor HP: ChemX32's DPR Calc sheet (data from Sleep)");
    expect(JSON.stringify(s)).not.toMatch(/encore/i);
  });

  it("carries crest goals as seconds left, Vigor and levels per floor", async () => {
    const s = await S41();
    const floor = (id: string) => s.towers.flatMap((t) => t.floors).find((f) => f.id === id)!;
    expect(floor("hazard-1").goals).toEqual([90, 150, 180]);
    expect(floor("hazard-3").goals).toEqual([60, 120, 150]);
    expect(floor("resonant-4").goals).toEqual([0, 120, 180]);
    expect([1, 2, 3, 4].map((n) => floor(`echoing-${n}`).cost)).toEqual([1, 2, 3, 4]);
    expect([1, 2, 3, 4].map((n) => floor(`hazard-${n}`).cost)).toEqual([5, 5, 5, 5]);
    expect(floor("resonant-4").level).toBe(90);
    expect(floor("hazard-2").level).toBe(100);
    expect(floor("hazard-1").hp).toBe(5_510_473);
    expect(floor("hazard-4").hp).toBe(10_017_616);
    expect(timedFloors(s).map((f) => f.id)).toEqual(["resonant-4", "hazard-1", "hazard-2", "hazard-3", "hazard-4", "echoing-4"]);
  });

  it("splits a two-boss floor into HP segments with each boss's own RES plus the floor's", async () => {
    const s = await S41();
    const h4 = s.towers[1]!.floors[3]!;
    const segs = hpSegments(h4);
    expect(segs.map((x) => x.names)).toEqual([["Sentry Construct"], ["Crownless"]]);
    expect(segs.map((x) => x.hp)).toEqual([3_299_723, 6_717_893]);
    // Sentry Construct: Glacio 40 + 15 (the floor's RES wall spares Electro and Spectro)
    expect(segs[0]!.res).toMatchObject({ Glacio: 55, Havoc: 25, Electro: 10, Spectro: 10 });
    expect(segs[1]!.res).toMatchObject({ Havoc: 55, Glacio: 25, Electro: 10 });
    // Hazard 3's adds and boss all resist Havoc: one segment, the sheet's adjusted total
    const h3 = s.towers[1]!.floors[2]!;
    expect(hpSegments(h3)).toHaveLength(1);
    expect(hpSegments(h3)[0]!.hp).toBe(8_894_019);
    // Hazard 1: Lampylumen Myriad 10 / 40 Glacio, the floor −10 Electro & Fusion, +10 Spectro & Glacio
    expect(segmentProfiles(s.towers[1]!.floors[0]!)[0]).toMatchObject({ level: 100, res: { Electro: 0, Fusion: 0, Glacio: 50, Spectro: 20, Havoc: 10 } });
  });

  it("counts down to the reset and guesses a server region from the browser's clock", () => {
    const now = Date.UTC(2026, 9, 26, 6);
    expect(countdown(now + 13 * DAY + 22 * 3600_000 + 5 * 60_000, now)).toBe("13 d 22 h");
    expect(countdown(now + 5 * 3600_000 + 7 * 60_000, now)).toBe("5 h 07 m");
    expect(countdown(now - 1, now)).toBe("0 m");
    expect(guessRegion(-300)).toBe("america");
    expect(guessRegion(60)).toBe("europe");
    expect(guessRegion(480)).toBe("asia");
  });
});

/* ------------------------------------------------------------------- a season before its HP is published */

/** A season as the generator ships it before the HP sheet has its block: no HP on any floor or enemy. The behaviour is
 *  tested on Season 41 stripped this way, so it holds whatever state Season 42's own file is in. */
const withoutHp = (s: ToaSeason, only?: string[]): ToaSeason => ({
  ...s,
  towers: s.towers.map((t) => ({
    ...t,
    floors: t.floors.map((f) => (only && !only.includes(f.id) ? f : { ...f, hp: null, hpRaw: null, hpType: null, enemies: f.enemies.map((e) => ({ ...e, hp: null })) })),
  })),
});

describe("a season synced before the HP sheet has its block (Season 42 on 2026-11-09)", () => {
  const SHEET_FLOORS = ["resonant-4", "hazard-1", "hazard-2", "hazard-3", "hazard-4", "echoing-4"];

  it("is the running season on every server clock from its own reset, for 28 days", () => {
    const now = Date.UTC(2026, 10, 10, 3); // 2026-11-09 21:00 US Central
    for (const offset of [8, -5, 1]) expect(seasonStatus(toaIndex, now, offset)).toMatchObject({ entry: { season: 42, start: "2026-11-09", end: "2026-12-07" }, current: true, next: null });
    expect(countdown(seasonStatus(toaIndex, now, -5).endsAt!, now)).toBe("27 d 6 h");
    // an hour before America's reset Season 41 is still the one running there, while Asia is a day into Season 42
    const early = serverMoment("2026-11-09", 4, -5) - 3600_000;
    expect(seasonStatus(toaIndex, early, -5)).toMatchObject({ entry: { season: 41 }, current: true });
    expect(seasonStatus(toaIndex, early, 8)).toMatchObject({ entry: { season: 42 }, current: true });
  });

  it("Season 42 carries all 12 floors with goals, Vigor and every effect translated", async () => {
    const s = await S42();
    const floors = s.towers.flatMap((t) => t.floors);
    const floor = (id: string) => floors.find((f) => f.id === id)!;
    expect(floors).toHaveLength(12);
    expect([s.start, s.end, s.resetHour]).toEqual(["2026-11-09", "2026-12-07", 4]);
    expect(floors.every((f) => f.enemies.length > 0)).toBe(true);
    // the six floors the HP sheet covers have their HP since the sheet's cycle 42 block was synced (2026-11-16; the
    // season's first week shipped without it): none waits, and the six low side floors carry none
    expect(hpPending(s)).toEqual([]);
    expect(timedFloors(s).map((f) => f.id).sort()).toEqual([...SHEET_FLOORS].sort());
    // the sheet's figures: `hp` counts a group of identical enemies once, `hpRaw` every enemy
    expect(Object.fromEntries(SHEET_FLOORS.map((id) => [id, [floor(id).hp, floor(id).hpRaw, floor(id).hpType]]))).toEqual({
      "resonant-4": [3_125_010, 3_755_264, "adjusted"],
      "hazard-1": [5_510_473, 5_510_473, "raw"],
      "hazard-2": [5_206_156, 5_818_430, "adjusted"],
      "hazard-3": [8_894_019, 11_368_992, "adjusted"],
      "hazard-4": [10_017_616, 10_017_616, "adjusted"],
      "echoing-4": [3_371_859, 3_371_859, "raw"],
    });
    expect(floor("hazard-3").enemies.map((e) => [e.name, e.count, e.hp])).toEqual([
      ["Zig Zag", 4, 367_000],
      ["Exile Technician", 2, 549_225],
      ["Capitaneus", 2, 824_748],
      ["Diurnus Knight", 1, 1_740_974],
      ["Sigillum", 1, 5_412_072],
    ]);
    // every enemy of a timed floor has its own HP and adds up to the floor's two totals
    for (const id of SHEET_FLOORS) {
      const f = floor(id);
      expect(f.enemies.every((e) => (e.hp ?? 0) > 0 && e.count >= 1), id).toBe(true);
      expect([f.enemies.reduce((sum, e) => sum + (e.hp ?? 0), 0), f.enemies.reduce((sum, e) => sum + (e.hp ?? 0) * e.count, 0)], id).toEqual([f.hp, f.hpRaw]);
    }
    expect(floors.filter((f) => !SHEET_FLOORS.includes(f.id)).every((f) => f.hp === null && f.enemies.every((e) => e.hp === null))).toBe(true);
    // Hazard 4's two bosses resist alike this season (Spectro 55 with the floor's wall, the rest 25, Electro 10): one
    // fight of both HP bars, where Season 41's Sentry Construct and Crownless were two
    expect(hpSegments(floor("hazard-4")).map((x) => [x.names, x.hp])).toEqual([[["Fallacy of No Return", "Mourning Aix"], 10_017_616]]);
    expect(hpSegments(floor("hazard-4"))[0]!.res).toMatchObject({ Spectro: 55, Havoc: 25, Glacio: 25, Electro: 10 });
    // Hazard 1: Crownless resists Havoc 40, the floor takes 10 off Electro and Glacio and adds 10 to Fusion and Havoc
    expect(segmentProfiles(floor("hazard-1"))[0]).toMatchObject({ level: 100, res: { Electro: 0, Glacio: 0, Fusion: 20, Havoc: 50, Spectro: 10, Aero: 10 } });
    expect(SHEET_FLOORS.map((id) => hpSegments(floor(id)).length)).toEqual([1, 1, 1, 1, 1, 1]);
    // every enemy of the timed floors is one the app knows (its RES comes from the app's own enemy list, by name:
    // none falls back to a guessed 10 %), and the fights add up to the floor's figure
    for (const id of SHEET_FLOORS) {
      expect(hpSegments(floor(id)).map((x) => [x.names, x.resGuessed]).filter(([, guessed]) => guessed), id).toEqual([]);
      expect(hpSegments(floor(id)).reduce((sum, x) => sum + x.hp, 0), id).toBe(floor(id).hp);
    }
    expect(floor("hazard-1").goals).toEqual([90, 150, 180]);
    expect(floor("hazard-3").goals).toEqual([60, 120, 150]);
    expect([1, 2, 3, 4].map((n) => floor(`resonant-${n}`).cost)).toEqual([1, 2, 3, 4]);
    expect([1, 2, 3, 4].map((n) => floor(`hazard-${n}`).level)).toEqual([100, 100, 100, 100]);
    // every buff id of the season has its translation: no placeholder chip, and each floor shows its effects
    expect(floors.every((f) => f.effects.length >= 2)).toBe(true);
    const rows = new Map(floors.flatMap((f) => floorChips(f).map((c) => [c.key, c] as const)));
    expect([...rows.values()].some((c) => c.label === "Not modelled yet")).toBe(false);
    const count = (fidelity: string): number => [...rows.values()].filter((c) => c.fidelity === fidelity).length;
    expect([count("exact"), count("approx"), count("none")]).toEqual([9, 4, 2]);
    // an unmodelled row keeps the game's own wording in its note
    expect(floorChips(floor("echoing-4")).find((c) => c.label === "Ignore 25% of enemy DEF")).toMatchObject({ fidelity: "none", note: expect.stringContaining("Resonators ignore 25% of the enemy's DEF when dealing damage.") });
    // the ramp is Season 41's, id and wording unchanged
    expect(floor("hazard-3").effects.find((e) => e.id === 92008205)?.model).toEqual((await S41()).towers[1]!.floors[2]!.effects.find((e) => e.id === 92008205)?.model);
    expect(JSON.stringify(s)).not.toMatch(/encore/i);
  });

  it("lists the floors waiting for their HP: the six the sheet covers, never a low side floor", async () => {
    const s41 = await S41();
    expect(hpPending(s41)).toEqual([]);
    const bare = withoutHp(s41);
    expect(timedFloors(bare)).toEqual([]);
    expect(hpPending(bare).map((f) => f.id)).toEqual(SHEET_FLOORS);
    // a block that came in part: only the floor without its HP waits
    const part = withoutHp(s41, ["hazard-2"]);
    expect(hpPending(part).map((f) => f.id)).toEqual(["hazard-2"]);
    expect(timedFloors(part).map((f) => f.id)).toEqual(SHEET_FLOORS.filter((id) => id !== "hazard-2"));
  });

  it("still shows what a floor's enemies resist (their own RES plus the floor's), with nothing for the engine to fight", async () => {
    const s41 = await S41();
    const h4 = withoutHp(s41).towers[1]!.floors[3]!;
    // the same two tables as with its HP (Sentry Construct, then Crownless), and no HP in them
    expect(resSegments(h4).map((x) => [x.names, x.hp])).toEqual([[["Sentry Construct"], 0], [["Crownless"], 0]]);
    expect(resSegments(h4).map((x) => x.res)).toEqual(hpSegments(s41.towers[1]!.floors[3]!).map((x) => x.res));
    expect(hpSegments(h4)).toEqual([]);
    expect(segmentProfiles(h4)).toEqual([]);
    // a floor with HP lists exactly what the engine fights
    expect(resSegments(s41.towers[1]!.floors[3]!)).toEqual(hpSegments(s41.towers[1]!.floors[3]!));
  });

  it("makes no spare stage of a floor waiting for its HP: nobody is timed there and it earns no crest", async () => {
    const s41 = await S41();
    const input = planInputOf(withoutHp(s41), { results: [], candidates: [] }, { owned: ["A", "B", "C", "D", "E", "F", "G", "H", "I"] });
    const stage = new Map(input.stages.map((x) => [x.id, x]));
    for (const id of SHEET_FLOORS) expect(stage.get(id), id).toMatchObject({ timed: true, options: [] });
    expect(stage.get("resonant-1")).toMatchObject({ timed: false, assumedCrests: 3 });
    const plan = planVigor(input);
    for (const id of SHEET_FLOORS) expect(plan.assignments.find((a) => a.stageId === id)?.crests ?? 0, id).toBe(0);
    // it counted all 12 stages as spare ones assumed to 3-crest: 36 of 36 with not one floor timed
    expect(plan.crests).toBeLessThanOrEqual(18);
    // with its HP the season plans as before: the six sheet floors are timed stages, the six low ones spare
    const whole = planInputOf(s41, { results: [], candidates: [] });
    expect(whole.stages.filter((x) => x.timed).map((x) => x.id)).toEqual(SHEET_FLOORS);
    expect(whole.stages.filter((x) => !x.timed)).toHaveLength(6);
  });
});

/* ------------------------------------------------- a season whose HP and RES come from the game's data */

describe("a season whose floor HP and enemy RES are the game's own data (Season 43, synced 2026-12-07)", () => {
  const TIMED = ["resonant-4", "hazard-1", "hazard-2", "hazard-3", "hazard-4", "echoing-4"];
  const ALL20 = { Aero: 20, Electro: 20, Fusion: 20, Glacio: 20, Spectro: 20, Havoc: 20, Physical: 20 };

  it("is the running season on every server clock from its own reset", () => {
    const now = Date.UTC(2026, 11, 8, 3); // 2026-12-07 21:00 US Central
    for (const offset of [8, -5, 1]) expect(seasonStatus(toaIndex, now, offset)).toMatchObject({ entry: { season: 43, start: "2026-12-07", end: "2027-01-04" }, current: true, next: null });
    expect(countdown(seasonStatus(toaIndex, now, -5).endsAt!, now)).toBe("27 d 6 h");
    // an hour before America's reset Season 42 still runs there while Asia is most of a day into Season 43
    const early = serverMoment("2026-12-07", 4, -5) - 3600_000;
    expect(seasonStatus(toaIndex, early, -5)).toMatchObject({ entry: { season: 42 }, current: true });
    expect(seasonStatus(toaIndex, early, 8)).toMatchObject({ entry: { season: 43 }, current: true });
  });

  it("carries all 12 floors, the six timed ones with the game data's HP: each kind of enemy once, no head counts", async () => {
    const s = await S43();
    const floors = s.towers.flatMap((t) => t.floors);
    const floor = (id: string) => floors.find((f) => f.id === id)!;
    expect(floors).toHaveLength(12);
    expect([s.start, s.end, s.resetHour]).toEqual(["2026-12-07", "2027-01-04", 4]);
    expect(hpPending(s)).toEqual([]);
    expect(timedFloors(s).map((f) => f.id).sort()).toEqual([...TIMED].sort());
    // the sheet had no Season 43 block on the day: the game data's own HP, every kind of enemy counted once
    expect(Object.fromEntries(TIMED.map((id) => [id, [floor(id).hp, floor(id).hpRaw, floor(id).hpType, floor(id).hpSource]]))).toEqual({
      "resonant-4": [2_704_840, null, "adjusted", "game"],
      "hazard-1": [5_510_473, null, "raw", "game"],
      "hazard-2": [5_206_156, null, "adjusted", "game"],
      "hazard-3": [8_894_019, null, "adjusted", "game"],
      "hazard-4": [10_027_822, null, "adjusted", "game"],
      "echoing-4": [3_371_859, null, "raw", "game"],
    });
    expect(hpSources(s)).toEqual({ sheet: 0, game: 6, differing: [] });
    expect(TIMED.every((id) => !countsKnown(floor(id)))).toBe(true);
    for (const id of TIMED) {
      const f = floor(id);
      expect(f.enemies.every((e) => (e.hp ?? 0) > 0 && e.count === 1), id).toBe(true);
      expect(f.enemies.reduce((sum, e) => sum + (e.hp ?? 0), 0), id).toBe(f.hp);
      expect(hpSegments(f).reduce((sum, x) => sum + x.hp, 0), id).toBe(f.hp);
    }
    expect(floor("hazard-4").enemies.map((e) => [e.name, e.hp])).toEqual([["Fallacy of No Return", 6_487_197], ["Sigillum", 3_540_625]]);
    // the low side floors are not timed (no floor HP), and their enemies now show the game data's HP
    const low = floors.filter((f) => !TIMED.includes(f.id));
    expect(low).toHaveLength(6);
    expect(low.every((f) => f.hp === null && f.hpSource === null && f.enemies.every((e) => (e.hp ?? 0) > 0))).toBe(true);
    expect(floor("resonant-1").enemies.map((e) => [e.name, e.hp])).toEqual([["Electro Drake", 63_330], ["Electro Predator", 81_424]]);
    expect([1, 2, 3, 4].map((n) => floor(`resonant-${n}`).level)).toEqual([70, 75, 80, 90]);
    expect([1, 2, 3, 4].map((n) => floor(`hazard-${n}`).level)).toEqual([100, 100, 100, 100]);
    expect([1, 2, 3, 4].map((n) => floor(`echoing-${n}`).cost)).toEqual([1, 2, 3, 4]);
    expect(floor("hazard-1").goals).toEqual([90, 150, 180]);
    expect(floor("hazard-3").goals).toEqual([60, 120, 150]);
    expect(floor("echoing-4").goals).toEqual([0, 120, 180]);
    // the credit names no sheet (it gave nothing this season) and no site
    expect(s.credits).toEqual({ hp: "Floor HP: the game's own data", hpUrl: "" });
    expect(JSON.stringify(s)).not.toMatch(/encore/i);
    // Season 42 as shipped: the sheet's figures and its head counts
    const s42 = await S42();
    expect(hpSources(s42)).toEqual({ sheet: 6, game: 0, differing: [] });
    expect(timedFloors(s42).every(countsKnown)).toBe(true);
  });

  it("fights each enemy at the game data's RES for that floor (20% and 60% to one attribute) plus the floor's own changes", async () => {
    const s = await S43();
    const floors = s.towers.flatMap((t) => t.floors);
    const floor = (id: string) => floors.find((f) => f.id === id)!;
    expect(floors.every((f) => resSource(f) === "game")).toBe(true);
    expect(gameRes(floor("hazard-1").enemies[0]!)).toEqual({ ...ALL20, Aero: 60 });
    // a few enemies resist nothing more than the rest: 20% across
    expect(gameRes(floor("echoing-1").enemies[0]!)).toEqual(ALL20);
    // Hazard 1, Fleurdelys: the floor takes 10 off Electro and Havoc and adds 10 to Glacio and Aero
    expect(segmentProfiles(floor("hazard-1"))).toHaveLength(1);
    expect(segmentProfiles(floor("hazard-1"))[0]).toMatchObject({ level: 100, res: { ...ALL20, Aero: 70, Glacio: 30, Electro: 10, Havoc: 10 } });
    expect(hpSegments(floor("hazard-2")).map((x) => [x.names, x.hp, x.res])).toEqual([[["Autopuppet Scout", "Glommoth", "Sentry Construct"], 5_206_156, { ...ALL20, Glacio: 70, Aero: 30, Electro: 10, Havoc: 10 }]]);
    // Hazard 3 and 4: the floor's +15% to every attribute is in the table (the chip beside it says how it ends)
    expect(hpSegments(floor("hazard-3")).map((x) => [x.names.length, x.hp, x.res])).toEqual([[5, 8_894_019, { Aero: 35, Electro: 35, Fusion: 35, Glacio: 75, Spectro: 35, Havoc: 35, Physical: 35 }]]);
    expect(hpSegments(floor("hazard-4")).map((x) => [x.names, x.hp, x.res.Spectro, x.res.Havoc])).toEqual([[["Fallacy of No Return", "Sigillum"], 10_027_822, 75, 35]]);
    expect(segmentProfiles(floor("resonant-4"))[0]).toMatchObject({ level: 90, res: { ...ALL20, Electro: 60, Aero: 10 } });
    expect(segmentProfiles(floor("echoing-4"))[0]).toMatchObject({ level: 90, res: { ...ALL20, Havoc: 60, Glacio: 10 } });
    expect(TIMED.map((id) => hpSegments(floor(id)).length)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(TIMED.flatMap((id) => hpSegments(floor(id))).some((x) => x.resGuessed)).toBe(false);
    // the engine gets the floor's Gear rows only: the ramp, the RES ignore, DMG taken and the three buffs on Hazard 3
    expect(segmentProfiles(floor("hazard-3"))[0]!.effects.map((e) => e.kind)).toEqual(["ramp", "buff", "dmgTaken", "buff", "buff", "buff"]);
    // a low side floor lists its RES without anything to fight
    expect(resSegments(floor("echoing-2")).map((x) => [x.names, x.hp, x.res.Havoc, x.res.Glacio])).toEqual([[["Stonewall Bracer"], 0, 20, 10], [["Havoc Warrior"], 0, 60, 10]]);
    // Seasons 41 and 42 keep the tables they were timed with: the app's own enemy list (10% and 40%)
    const s42 = await S42();
    expect(s42.towers.flatMap((t) => t.floors).every((f) => resSource(f) === "app" && f.enemies.every((e) => gameRes(e) === null))).toBe(true);
  });

  it("uses an enemy's RES table only when it is whole and believable, else the app's list, else 10% and says it guessed", async () => {
    const s = await S43();
    const h1 = s.towers[1]!.floors[0]!;
    const enemy = h1.enemies[0]!;
    expect(gameRes({ ...enemy, res: { Aero: 60 } })).toBeNull();
    expect(gameRes({ ...enemy, res: { ...ALL20, Glacio: 500 } })).toBeNull();
    expect(gameRes({ ...enemy, res: { ...ALL20, Glacio: "20" as unknown as number } })).toBeNull();
    expect(gameRes({ ...enemy, res: undefined })).toBeNull();
    const bare: ToaFloor = { ...h1, effects: [], enemies: [{ ...enemy, res: { Aero: 60 } }] };
    // Fleurdelys is in the app's list: its overworld table stands in
    expect(resSource(bare)).toBe("app");
    expect(hpSegments(bare)[0]).toMatchObject({ resGuessed: false, res: { Aero: 40, Glacio: 10 } });
    const unknown: ToaFloor = { ...bare, enemies: [{ ...enemy, name: "An enemy nobody has listed", res: { Aero: 60 } }] };
    expect(hpSegments(unknown)[0]).toMatchObject({ resGuessed: true, res: { Aero: 10, Glacio: 10 } });
    const mixed: ToaFloor = { ...bare, enemies: [enemy, { ...enemy, name: "Crownless", res: undefined }] };
    expect(resSource(mixed)).toBe("mixed");
  });

  it("keeps both figures where the sheet and the game's data differ on a floor", async () => {
    const s42 = await S42();
    const withOther: ToaSeason = {
      ...s42,
      towers: s42.towers.map((t) => ({ ...t, floors: t.floors.map((f) => (f.id === "resonant-4" ? { ...f, hpSource: "sheet" as const, hpOther: { source: "game" as const, hp: 4_529_951 } } : f)) })),
    };
    const report = hpSources(withOther);
    expect([report.sheet, report.game, report.differing.map((f) => [f.id, f.hp, f.hpOther])]).toEqual([6, 0, [["resonant-4", 3_125_010, { source: "game", hp: 4_529_951 }]]]);
    // the sheet's figure is the one fought
    expect(hpSegments(report.differing[0]!).reduce((sum, x) => sum + x.hp, 0)).toBe(3_125_010);
  });

  it("has every effect of the season translated, the new kinds among them", async () => {
    const s = await S43();
    const floors = s.towers.flatMap((t) => t.floors);
    const floor = (id: string) => floors.find((f) => f.id === id)!;
    expect(floors.every((f) => f.effects.length >= 2)).toBe(true);
    const rows = new Map(floors.flatMap((f) => floorChips(f).map((c) => [c.key, c] as const)));
    expect([...rows.values()].some((c) => c.label === "Not modelled yet")).toBe(false);
    const count = (fidelity: string): number => [...rows.values()].filter((c) => c.fidelity === fidelity).length;
    expect([count("exact"), count("approx"), count("none")]).toEqual([8, 7, 2]);
    // every row is one this build can play as written
    expect(floors.flatMap((f) => f.effects.flatMap((e) => e.model)).every(knownEffect)).toBe(true);
    expect(playableSeason(s)).toBe(s);
    const model = (id: string, buff: number) => floor(id).effects.find((e) => e.id === buff)!.model;
    expect(model("hazard-3", 92008208).map((m) => m.kind)).toEqual(["dmgTaken", "buff", "buff", "buff"]);
    expect(model("hazard-3", 92008208)[3]).toMatchObject({ on: "havocBane", stats: [{ stat: "totalDmg", value: 45 }], seconds: 30, target: "self" });
    expect(model("hazard-3", 92008207)[1]).toMatchObject({ on: "negativeStatus", stats: [{ stat: "resIgnore", value: 15 }], seconds: 0, target: "team", fidelity: "approx" });
    expect(model("echoing-4", 92008030)[1]).toMatchObject({ on: "skillCast", stats: [{ stat: "dmgBonus", value: 30, skill: "Liberation" }], seconds: 5 });
    // the ramp and the Resonant Tower's two unmodelled lines are earlier seasons' rows, id and wording unchanged
    const s42 = await S42();
    const s42Floors = s42.towers.flatMap((t) => t.floors);
    expect(model("hazard-3", 92008205)).toEqual(s42Floors.find((f) => f.id === "hazard-3")!.effects.find((e) => e.id === 92008205)!.model);
    expect(model("resonant-4", 92008110).map((m) => m.kind)).toEqual(["unmodelled", "unmodelled"]);
    // a chip's note keeps the game's own wording where the engine cannot play the line
    expect(floorChips(floor("resonant-4")).find((c) => c.label === "Ignore 25% of enemy DEF")).toMatchObject({ fidelity: "none", note: expect.stringContaining("Resonators ignore 25% of the enemy's DEF when dealing damage.") });
  });
});

/* -------------------------------------------------------------------------------------------- effects */

describe("floor effects", () => {
  it("folds RES rows into the enemy's table and leaves the rest to Gear", () => {
    const fx: FloorEffect[] = [
      { kind: "res", label: "a", res: { Electro: -10, Fusion: -10 } },
      { kind: "res", label: "b", res: { Glacio: 15 } },
      { kind: "dmgBonus", label: "c", value: 30, elements: ["Electro"] },
      { kind: "unmodelled", label: "d" },
    ];
    expect(resTable({ Glacio: 40 }, fx)).toEqual({ Aero: 10, Electro: 0, Fusion: 0, Glacio: 55, Spectro: 10, Havoc: 10, Physical: 10 });
    expect(fx.filter(hasGear).map((e) => e.label)).toEqual(["c"]);
  });

  it("shows an untranslated or unmodelled row as not modelled", async () => {
    expect(fidelityOf({ kind: "unmodelled", label: "x" })).toBe("none");
    expect(fidelityOf({ kind: "ramp", label: "x", start: 60, first: 5, step: 5, every: 5, cap: 60, fidelity: "approx" })).toBe("approx");
    const s = await S41();
    const chips = floorChips(s.towers[0]!.floors[3]!);
    expect(chips.find((c) => c.label === "Crit DMG +36% at 4 stacks")?.fidelity).toBe("none");
    expect(chips.find((c) => c.label === "Havoc RES −10%")?.fidelity).toBe("exact");
  });

  it("ramps DMG taken from 60 s in 5 % steps to its cap", () => {
    const r = { kind: "ramp", label: "r", start: 60, first: 5, step: 5, every: 5, cap: 60 } as const;
    expect([0, 59.9, 60, 64.9, 65, 100, 115, 200].map((t) => rampAt(r, t))).toEqual([0, 0, 5, 5, 10, 45, 60, 60]);
  });

  it("signs a profile by what the engine plays, not by its wording", () => {
    const a = { level: 100, res: resTable({}, []), effects: [{ kind: "dmgBonus", label: "one", value: 30 } as FloorEffect] };
    const b = { ...a, effects: [{ kind: "dmgBonus", label: "two", note: "x", value: 30 } as FloorEffect] };
    expect(profileSignature(a)).toBe(profileSignature(b));
    expect(profileSignature({ ...a, level: 90 })).not.toBe(profileSignature(a));
  });

  it("turns a row this build does not know into a not-modelled chip that keeps its label (a season file newer than the build)", async () => {
    const known: FloorEffect[] = [
      { kind: "dmgTaken", label: "a", value: 20 },
      { kind: "buff", label: "b", on: "havocBane", stats: [{ stat: "resIgnore", value: 15 }, { stat: "totalDmg", value: 100, skill: "Rupture" }], seconds: 0, target: "team" },
      { kind: "buff", label: "c", on: "skillCast", stats: [{ stat: "dmgBonus", value: 30, element: "Electro" }], seconds: 5, target: "self", stacks: { max: 3 } },
      { kind: "res", label: "d", res: { Aero: -10 } },
      { kind: "unmodelled", label: "e", note: "why" },
    ];
    for (const row of known) expect(playable(row), row.label).toBe(row);
    const unknown: unknown[] = [
      { kind: "shield", label: "Shield +20%", value: 20 },
      { kind: "buff", label: "On Tune Break", on: "tuneBreak", stats: [{ stat: "atk", value: 20 }], seconds: 5, target: "self" },
      { kind: "buff", label: "Healing +20%", on: "intro", stats: [{ stat: "healing", value: 20 }], seconds: 5, target: "self" },
      { kind: "buff", label: "Forte DMG", on: "intro", stats: [{ stat: "totalDmg", value: 20, skill: "Forte" }], seconds: 5, target: "self" },
      { kind: "buff", label: "Wind DMG", on: "intro", stats: [{ stat: "dmgBonus", value: 20, element: "Wind" }], seconds: 5, target: "self" },
      { kind: "buff", label: "no lines", on: "intro", stats: [], seconds: 5, target: "self" },
      { kind: "buff", label: "for whom", on: "intro", stats: [{ stat: "atk", value: 20 }], seconds: 5, target: "enemy" },
      { kind: "buff", label: "negative time", on: "intro", stats: [{ stat: "atk", value: 20 }], seconds: -1, target: "self" },
      { kind: "dmgTaken", label: "text for a number", value: "20" },
      { kind: "dmgBonus", label: "one unknown skill", value: 20, skills: ["Basic", "Forte"] },
      { kind: "res", label: "a wild table", res: { Aero: 1000 } },
      { kind: "res", label: "an unknown attribute", res: { Wind: 10 } },
      { kind: "ramp", label: "never steps", start: 60, first: 5, step: 5, every: 0, cap: 60 },
      { kind: "dmgTaken", label: "a note that is no text", value: 20, note: 5 },
    ];
    for (const row of unknown) {
      const label = (row as { label: string }).label;
      expect(knownEffect(row), label).toBe(false);
      expect(playable(row), label).toEqual({ kind: "unmodelled", label, note: expect.stringContaining("Reload the page") });
    }
    // not even a label: the plain chip; a very long label is cut
    for (const row of [null, 5, "x", {}, { kind: "dmgTaken", value: 20 }, { kind: "dmgTaken", label: "", value: 20 }]) expect(playable(row)).toMatchObject({ kind: "unmodelled", label: "Not modelled yet" });
    expect(playable({ kind: "shield", label: "x".repeat(500) }).label).toHaveLength(80);
    // a whole season: the unknown row is a chip nobody plays, the rest of the floor is untouched
    const s = await S43();
    const newer: ToaSeason = {
      ...s,
      towers: s.towers.map((t) => ({
        ...t,
        floors: t.floors.map((f) => (f.id === "hazard-1" ? { ...f, effects: f.effects.map((e, i) => (i === 1 ? { ...e, model: [...e.model, unknown[0] as FloorEffect] } : e)) } : f)),
      })),
    };
    const played = playableSeason(newer);
    expect(played).not.toBe(newer);
    const h1 = played.towers[1]!.floors[0]!;
    expect(floorChips(h1).map((c) => [c.label, c.fidelity]).slice(-1)).toEqual([["Shield +20%", "none"]]);
    expect(segmentProfiles(h1)[0]!.effects.map((e) => e.label)).toEqual(["Crit DMG +25%", "+30% Electro DMG on Unison Response (20 s)"]);
    expect(segmentProfiles(h1)[0]!.res).toEqual(segmentProfiles(s.towers[1]!.floors[0]!)[0]!.res);
  });

  it("builds the batch-24 words as the engine's own Gear: DMG taken, a Resonance Skill cast, Havoc Bane, RES ignore, Tune Rupture", () => {
    class Stub {
      constructor(public def: any) {}
    }
    const engine = (status: Record<string, unknown>) => {
      const calls: unknown[][] = [];
      const context = {
        addStat: (...a: unknown[]) => calls.push(a),
        currentFrame: () => 0,
        onCast: (cast: unknown) => ({ onCast: cast }),
        onInflict: (gear: unknown) => ({ onInflict: gear }),
        inflicting: (fn: unknown) => ({ inflicting: fn }),
      };
      const E = {
        stats: {
          Stat: { CritDmg: 1, CritRate: 2, TotalDmg: 3, DmgBonus: 4, BonusAtk: 5, ResIgnore: 6, DamageTaken: 7 },
          Attribute: { Aero: 10, Electro: 11, Fusion: 12, Glacio: 13, Spectro: 14, Havoc: 15, Physical: 16 },
          Type: { Basic: 20, Heavy: 21, Skill: 22, Liberation: 23, Intro: 24, Outro: 25, Echo: 26, Rupture: 27 },
          Cast: { Intro: 30, Skill: 31, Echo: 32 },
          BuffTarget: { Team: 40, Self: 41 },
        },
        floor: { gear: { Gear: Stub, Buff: Stub, Debuff: Stub }, context, status, unison: { unisonResponse: "unison" }, profile: {} },
      } as unknown as RileyEngine;
      return { E, calls };
    };
    const STATUS = { ELECTRO_FLARE: "flare", HAVOC_BANE: "bane", inflictedNegativeStatus: "negative" };
    const effects: FloorEffect[] = [
      { kind: "dmgTaken", label: "taken", value: 20 },
      { kind: "buff", label: "rupture", on: "intro", stats: [{ stat: "totalDmg", value: 100, skill: "Rupture" }], seconds: 0, target: "team" },
      { kind: "buff", label: "liberation", on: "skillCast", stats: [{ stat: "dmgBonus", value: 30, skill: "Liberation" }], seconds: 5, target: "self" },
      { kind: "buff", label: "bane", on: "havocBane", stats: [{ stat: "totalDmg", value: 45 }], seconds: 30, target: "self" },
      { kind: "buff", label: "ignore", on: "negativeStatus", stats: [{ stat: "resIgnore", value: 15 }], seconds: 0, target: "team" },
    ];
    const spec = { level: 100, res: resTable({}, []), effects };
    const { E, calls } = engine(STATUS);
    const profile = engineProfileOf(E, spec);
    // DMG taken sits on the enemy and writes the enemy's DMG-taken stat on every evaluation
    expect(profile.enemyGear).toHaveLength(1);
    profile.enemyGear[0].def.applyStats();
    expect(calls).toEqual([[7, 20]]);
    const grants = profile.teamGear.map((g: any) => g.def.grants[0]);
    // seconds 0 = a buff that never runs out (the engine's duration 0)
    expect(grants.map((g: any) => [g.on, g.to, g.buff.def.duration, g.buff.def.stats])).toEqual([
      [{ onCast: 30 }, 40, 0, [[3, 100, 27]]],
      [{ onCast: 31 }, 41, 300, [[4, 30, 23]]],
      [{ onInflict: "bane" }, 41, 1800, [[3, 45]]],
      [{ inflicting: "negative" }, 40, 0, [[6, 15]]],
    ]);
    // a status Gear the build lost would make the trigger never fire: a loud error instead of a floor timed without it
    expect(() => engineProfileOf(engine({ ...STATUS, HAVOC_BANE: undefined }).E, spec)).toThrow(/HAVOC_BANE is missing at runtime/);
    const noRupture = engine(STATUS);
    delete (noRupture.E.stats.Type as Record<string, unknown>).Rupture;
    expect(() => engineProfileOf(noRupture.E, spec)).toThrow(/Type\.Rupture is missing at runtime/);
    const noIgnore = engine(STATUS);
    delete (noIgnore.E.stats.Stat as Record<string, unknown>).ResIgnore;
    expect(() => engineProfileOf(noIgnore.E, { ...spec, effects: [] })).toThrow(/Stat\.ResIgnore is missing at runtime/);
  });

  it("refuses to build floor Gear when the engine's enums were inlined away (a loud error, never untagged stats)", () => {
    class Stub {
      constructor(public def: unknown) {}
    }
    const E = {
      stats: { Stat: {}, Attribute: {}, Type: {}, Cast: {}, BuffTarget: {} },
      floor: { gear: { Gear: Stub, Buff: Stub, Debuff: Stub }, context: {}, status: {}, unison: {}, profile: {} },
    } as unknown as RileyEngine;
    const spec = { level: 100, res: resTable({}, []), effects: [{ kind: "dmgBonus", label: "x", value: 30, elements: ["Electro"] } as FloorEffect] };
    expect(() => engineProfileOf(E, spec)).toThrow(/missing at runtime/);
  });
});

/* ------------------------------------------------------------------------------------------- kill time */

/** A synthetic fight: `dps` every frame for `seconds`, in four sections. */
function curve(dps: number, seconds = 100, sections = [25, 25, 25, 25]): CurveLike {
  const points: Array<[number, number]> = [];
  for (let f = 1; f <= seconds * 60; f++) points.push([f, Math.round((dps * f) / 60)]);
  return { seconds, sectionSeconds: sections, sectionTotals: sections.map((s) => s * dps), points };
}

describe("kill time", () => {
  it("reads the crossing off the run's own hits", () => {
    const c = curve(100_000);
    expect(damageAt(c, 10)).toBe(1_000_000);
    expect(killTime([{ hp: 3_000_000, curve: c }]).seconds).toBeCloseTo(30, 1);
    expect(killTime([{ hp: 3_000_000, curve: c }]).extrapolated).toBe(false);
  });

  it("extrapolates past the run at the last loop's DPS, and says so", () => {
    const k = killTime([{ hp: 15_000_000, curve: curve(100_000) }]);
    expect(k.seconds).toBeCloseTo(150, 0);
    expect(k.extrapolated).toBe(true);
    expect(killTime([{ hp: 40_000_000, curve: curve(100_000) }]).seconds).toBeNull();
  });

  it("keeps a ramp climbing past the run: the last loop's own factor comes out, the later one goes in", () => {
    const factor = (t: number) => 1 + rampAt({ kind: "ramp", label: "", start: 60, first: 5, step: 5, every: 5, cap: 60 }, t) / 100;
    // a fight whose last loop already ran under the ramp (mean factor over 75–100 s)
    const base = curve(100_000);
    let mean = 0;
    for (let t = 75; t < 100; t += 1 / 60) mean += factor(t) / (25 * 60);
    const ramped: CurveLike = { ...base, sectionTotals: [...base.sectionTotals.slice(0, 3), 25 * 100_000 * mean] };
    const flat = crossing(base, 0, 13_000_000)!.at;
    const up = crossing(ramped, 0, 13_000_000, factor)!.at;
    expect(up).toBeLessThan(flat);
  });

  it("takes the last loop's own frames out where it ended, not at the fight's 2-minute cut (Riley's c37c7f4)", () => {
    // his rebuilt engine plays the full 120 s and lists only the loops that finished: three loops end at 70 s, and
    // the 50 s after them (a loop it cut) belong to none. A ramp from 75 s never touched the last loop (45–70 s).
    const factor = (t: number) => 1 + rampAt({ kind: "ramp", label: "", start: 75, first: 50, step: 0, every: 5, cap: 50 }, t) / 100;
    const cut: CurveLike = { seconds: 120, sectionSeconds: [20, 25, 25], sectionTotals: [2_000_000, 2_500_000, 2_500_000], points: [[7200, 12_000_000]] };
    expect(loopsEnd(cut)).toBe(70);
    expect(steadyRate(cut, factor)).toBeCloseTo(100_000, 6);
    // a curve whose loops run to its last frame (the engine before c37c7f4) reads as before
    expect(loopsEnd({ seconds: 70, sectionSeconds: [20, 25, 25] })).toBe(70);
  });

  it("fights two segments in order on one clock, each on its own curve", () => {
    const fast = curve(200_000);
    const slow = curve(100_000);
    const k = killTime([
      { hp: 2_000_000, curve: fast },
      { hp: 1_000_000, curve: slow },
    ]);
    expect(k.splits[0]).toBeCloseTo(10, 1);
    expect(k.seconds).toBeCloseTo(20, 1);
  });

  it("reads a floor's ramps as its time factor", async () => {
    const s = await S41();
    const f = floorFactor(s.towers[1]!.floors[2]!);
    expect(f(30)).toBe(1);
    expect(f(120)).toBeCloseTo(1.6);
    expect(floorFactor(s.towers[1]!.floors[0]!)(120)).toBe(1);
  });
});

/* --------------------------------------------------------------------------------------------- crests */

describe("crests", () => {
  it("counts the goals the time left meets: Hazard 1–2 at 90 / 150 / 180 s, Hazard 3–4 at 60 / 120 / 150 s", () => {
    const h12 = [90, 150, 180];
    expect([100, 120, 121, 150, 151, 210, 211, 300, 301].map((t) => crestsFor(h12, t))).toEqual([3, 3, 2, 2, 1, 1, 0, 0, 0]);
    const h34 = [60, 120, 150];
    expect([150, 151, 180, 181, 240, 241].map((t) => crestsFor(h34, t))).toEqual([3, 2, 2, 1, 1, 0]);
    expect(crestsFor([0, 90, 150], 299)).toBe(1);
    expect(crestsFor(h12, null)).toBe(0);
    expect(crestBoundaries(h12)).toEqual([210, 150, 120]);
    expect(nextCrest(h12, 160)).toEqual({ crest: 2, faster: 10 });
    expect(nextCrest(h12, 130)).toEqual({ crest: 3, faster: 10 });
    expect(nextCrest(h12, 100)).toBeNull();
  });

  it("reads and writes clock times", () => {
    expect([parseClock("1:42"), parseClock("102"), parseClock("1m42s"), parseClock("0:58"), parseClock("5:01"), parseClock("abc"), parseClock("1:75")]).toEqual([102, 102, 102, 58, null, null, null]);
    expect([clockText(102), clockText(58.6), clockText(null)]).toEqual(["1:42", "0:59", "—"]);
    // decimal seconds aren't minutes: "87.5" is 87.5 s, "1.30" still a clock reading
    expect([parseClock("87.5"), parseClock("1.30"), parseClock("300"), parseClock("301")]).toEqual([87.5, 90, 300, null]);
  });

  it("logs a clear as seconds used, whether the player read the time left or the time used", () => {
    expect(clearSecondsUsed("3:30", "left")).toBe(90);
    expect(clearSecondsUsed("1:30", "used")).toBe(90);
    expect(clearSecondsUsed("5:00", "left")).toBeNull();
    expect(clearSecondsUsed("0:01", "left")).toBe(299);
    expect(clearSecondsUsed("soon", "used")).toBeNull();
  });

  it("turns logged clears into a pace, the median standing in for teams without one", () => {
    const log: ClearLog = {
      v: 1,
      clears: {
        a: { season: 41, floorId: "hazard-1", seconds: 90, sim: 60, at: 0 },
        b: { season: 41, floorId: "hazard-2", seconds: 120, sim: 60, at: 0 },
        c: { season: 41, floorId: "hazard-3", seconds: 300, sim: 100, at: 0 },
      },
    };
    expect(paceOf(log.clears.a)).toBe(1.5);
    expect(defaultPace(log)).toBe(2);
    expect(defaultPace({ v: 1, clears: {} })).toBeNull();
    expect(readClearLog({ getItem: () => "not json" })).toEqual({ v: 1, clears: {} });
    expect(teamSignature(["Lynae", "Aemeath", "Mornye"])).toBe("Aemeath+Lynae+Mornye");
  });

  // wuwa_calc's list goes by the female key; every import writes the key the account plays. A male Rover's team was then none of
  // the "saved teams timed", and a clear logged for it was kept under the engine's key and read under the other
  it("knows a team with a Rover in either form, by the key a clear was always kept under", () => {
    const listKey = "Cartethyia+Ciaccona+RoverAeroFemale";
    expect(teamSignature(["Cartethyia", "RoverAeroMale", "Ciaccona"])).toBe(listKey);
    expect(teamSignature(["Cartethyia", "RoverAeroFemale", "Ciaccona"])).toBe(listKey);
    expect(teamSignature(["Roverelectromale"])).toBe("Roverelectrofemale");
    expect(teamSignature(["YangyangXuanling", "LuukHerssen", "XiangliYao"])).toBe("LuukHerssen+XiangliYao+YangyangXuanling");
  });
});

/* ------------------------------------------------------------------------------------------ the plan */

const opt = (id: string, members: string[], seconds: number, crests: number) => ({ id, members, seconds, crests });
/** 12 stages the S41 way: side 1–3 spare, side 4 and every Hazard floor timed. */
function zone(options: Record<string, ReturnType<typeof opt>[]>): PlanStage[] {
  const out: PlanStage[] = [];
  for (const tower of ["resonant", "hazard", "echoing"]) {
    for (const n of [1, 2, 3, 4]) {
      const id = `${tower}-${n}`;
      const timed = tower === "hazard" || n === 4;
      out.push({ id, cost: tower === "hazard" ? 5 : n, timed, options: timed ? options[id] ?? [] : [], assumedCrests: 3 });
    }
  }
  return out;
}

describe("the Vigor plan", () => {
  const A = ["A1", "A2", "A3"], B = ["B1", "B2", "B3"], C = ["C1", "C2", "C3"], D = ["D1", "D2", "D3"];
  const everywhere = (team: string[], id: string, seconds: number, crests = 3) =>
    Object.fromEntries(["resonant-4", "hazard-1", "hazard-2", "hazard-3", "hazard-4", "echoing-4"].map((s) => [s, [opt(id, team, seconds, crests)]]));
  const merge = (...parts: Array<Record<string, ReturnType<typeof opt>[]>>) => {
    const out: Record<string, ReturnType<typeof opt>[]> = {};
    for (const p of parts) for (const [k, v] of Object.entries(p)) out[k] = [...(out[k] ?? []), ...v];
    return out;
  };
  const roster = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9"];
  const input = (): PlanInput => ({ stages: zone(merge(everywhere(A, "A", 30), everywhere(B, "B", 40), everywhere(C, "C", 50), everywhere(D, "D", 60))), roster });

  it("never spends more than 10 Vigor of anyone across all 12 stages", () => {
    const plan = planVigor(input());
    const spent = new Map<string, number>();
    for (const a of plan.assignments) for (const k of a.members) spent.set(vigorPool(k), (spent.get(vigorPool(k)) ?? 0) + a.cost);
    for (const [k, v] of spent) expect(v, k).toBeLessThanOrEqual(10);
    for (const [k, left] of Object.entries(plan.vigorLeft)) expect(left, k).toBe(10 - (spent.get(k) ?? 0));
    expect(plan.assignments).toHaveLength(12);
  });

  it("maximises crests first, then the summed kill time", () => {
    const plan = planVigor(input());
    expect(plan.crests).toBe(36);
    // four teams, six timed stages, 10 Vigor each: A and B take two Hazard floors apiece (5 + 5), C both side 4s
    // (4 + 4) — D, the slowest, isn't needed
    const hazards = plan.assignments.filter((a) => a.stageId.startsWith("hazard")).map((a) => a.option!.id).sort();
    expect(hazards).toEqual(["A", "A", "B", "B"]);
    expect(plan.seconds).toBe(30 * 2 + 40 * 2 + 50 * 2);
  });

  it("prefers a slower team that earns a crest over a fast one that would starve another stage", () => {
    // only A can 3-crest anything, but A can't do three Hazard floors: the plan spreads
    const stages = zone(merge(everywhere(A, "A", 20), everywhere(B, "B", 200, 1), everywhere(C, "C", 200, 1)));
    const plan = planVigor({ stages, roster });
    expect(plan.assignments.filter((a) => a.option?.id === "A")).toHaveLength(2);
    expect(plan.crests).toBe(3 * 6 + 3 * 2 + 1 * 4);
  });

  it("is deterministic and seats the low floors from spare resonators within their Vigor", () => {
    const a = planVigor(input());
    const b = planVigor(input());
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const low = a.assignments.filter((x) => !x.timed);
    expect(low.every((x) => x.members.length === 3 && x.crests === 3)).toBe(true);
  });

  it("treats Rover's forms as one resonator", () => {
    expect(vigorPool("RoverAeroMale")).toBe(vigorPool("Roverelectrofemale"));
    const stages = zone({
      "hazard-1": [opt("R1", ["RoverAeroMale", "X1", "X2"], 30, 3)],
      "hazard-2": [opt("R2", ["Roverelectrofemale", "Y1", "Y2"], 30, 3)],
      "hazard-3": [opt("R3", ["RoverHavocFemale", "Z1", "Z2"], 30, 3)],
    });
    const plan = planVigor({ stages, roster: [] });
    // one Rover: two Hazard floors at most
    expect(plan.assignments.filter((a) => a.members.some((k) => vigorPool(k) === "Rover"))).toHaveLength(2);
  });

  it("reports what a stage gives up without its team, and picked teams close to the next crest", () => {
    const i = input();
    const plan = planVigor(i);
    const alts = planAlternatives(i, plan);
    expect(alts).toHaveLength(6);
    expect(alts.every((a) => a.crestDelta <= 0)).toBe(true);
    const goals = (id: string) => (id.startsWith("hazard") ? [90, 150, 180] : [0, 120, 180]);
    const slow = planVigor({ stages: zone(everywhere(A, "A", 130, 2)), roster });
    expect(nearMisses(slow, goals).map((m) => [m.stageId, m.crest, m.faster])).toContainEqual(["hazard-1", 3, 10]);
  });
});

/* ------------------------------------------------------------------------------ candidates and the check */

const solve = (teamKey: string, appKeys: string[], total: number, extra: Partial<MineSolve> = {}): MineSolve => ({
  teamKey,
  names: appKeys,
  appKeys,
  status: "ok",
  fieldable: true,
  best: {
    rowKey: `${teamKey}-x`,
    picks: [],
    total,
    bySlot: {},
    seconds: 100,
    members: appKeys.map((k, i) => ({ name: k, appKey: k, mainDps: i === 2, sequence: 0, weapon: "W", refinement: 1 }) as never),
  },
  ...extra,
});

describe("who the times count a standard build for (batch 36, newcomer-06)", () => {
  const gear = (echoes: number) => ({ echoes, sets: [], main: null, stats: [] }) as never;
  const team = (id: string, ...names: string[]) => ({ id, members: names.map((n) => ({ name: n, appKey: n })) }) as never;
  it("the members without an echo, each once; a saved team is asked for its own builds", () => {
    const open = { gear: { A: gear(5), B: gear(0) } };
    const own = { gear: { A: gear(5), B: gear(5), C: gear(3) } };
    expect(standInMembers([team("t1", "A", "B", "C"), team("t2", "A", "C")], () => open)).toEqual(["B", "C"]);
    expect(standInMembers([team("t1", "A", "B", "C"), team("saved", "A", "B", "C")], (id) => (id === "saved" ? own : { gear: { A: gear(5), B: gear(5), C: gear(5) } }))).toEqual([]);
    expect(standInMembers([team("t1", "A")], () => null)).toEqual([]);
  });
});

describe("candidates", () => {
  const account: RileyAccount = { key: "k", buildsKey: "b", builds: [], entries: { A: { sequence: 0, weapon: null, refine: 1, owned: true }, B: { sequence: 0, weapon: null, refine: 1, owned: true }, C: { sequence: 0, weapon: null, refine: 1, owned: true } } };

  it("offers only teams the account owns all three of (a 4-star / Rover form always counts)", () => {
    const teams: RileyTeamInfo[] = [
      { key: "t1", members: [{ name: "A", appKey: "A", mainDps: false }, { name: "B", appKey: "B", mainDps: false }, { name: "C", appKey: "C", mainDps: true }] },
      { key: "t2", members: [{ name: "A", appKey: "A", mainDps: false }, { name: "Mortefi", appKey: "Mortefi", mainDps: false, free: true }, { name: "C", appKey: "C", mainDps: true }] },
      { key: "t3", members: [{ name: "A", appKey: "A", mainDps: false }, { name: "Lily", appKey: "Lily", mainDps: false }, { name: "C", appKey: "C", mainDps: true }] },
    ];
    expect(fieldableKeys(teams, account)).toEqual(["t1", "t2"]);
    expect(fieldableKeys(teams, null)).toEqual([]);
  });

  it("keeps the best variant per composition, the saved teams always, one per main DPS before the rest, never a skipped team", () => {
    const solves = [
      solve("t1", ["A", "B", "C"], 100),
      solve("t9", ["B", "A", "C"], 120), // same three, better variant
      solve("t2", ["A", "D", "C"], 110),
      solve("t3", ["E", "F", "G"], 50),
      solve("t4", ["H", "I", "J"], 10),
      { ...solve("t5", ["A", "Lily", "C"], 999), status: "skipped", reason: "notInApp", best: null } as MineSolve,
      { ...solve("t6", ["K", "L", "M"], 999), fieldable: false },
    ];
    const saved = new Map([[teamSignature(["H", "I", "J"]), "my weak team"]]);
    const picked = pickCandidates(solves, saved, 3);
    expect(picked.map((c) => c.teamKey)).toEqual(["t9", "t3", "t4"]);
    expect(picked.find((c) => c.teamKey === "t4")?.saved).toBe("my weak team");
    expect(picked.flatMap((c) => c.appKeys)).not.toContain("Lily");
  });

  it("carries wuwa_calc's warning on a solved row to the team it times (his 20c7af0), and none where the row has none", () => {
    const said = "A on 43311 HP ER ER hp hp cannot fill their Energy bar using 5 ER rolls.";
    const warned = solve("t1", ["A", "B", "C"], 100);
    const solves = [{ ...warned, best: { ...warned.best!, warning: said } }, solve("t2", ["D", "E", "F"], 90)];
    const picked = pickCandidates(solves, new Map(), 3);
    expect(picked.find((c) => c.teamKey === "t1")?.warning).toBe(said);
    expect("warning" in picked.find((c) => c.teamKey === "t2")!).toBe(false);
  });

  it("runs end to end on a fake engine and ranks each floor by crests, then time", async () => {
    const season = await S41();
    const { profiles } = seasonProfiles(season);
    const dps: Record<string, number> = { t1: 300_000, t2: 30_000 };
    const runner: ToaRunner = {
      commit: "test",
      teams: async () => [
        { key: "t1", members: ["A", "B", "C"].map((n) => ({ name: n, appKey: n, mainDps: n === "C" })) },
        { key: "t2", members: ["A", "B", "Mortefi"].map((n) => ({ name: n, appKey: n, mainDps: n === "Mortefi", free: n === "Mortefi" })) },
      ],
      wornOf: wornAsSolved,
      solveMine: async (keys) => keys.map((k) => solve(k, k === "t1" ? ["A", "B", "C"] : ["A", "B", "Mortefi"], dps[k]!)),
      curves: async (k, _p, specs) => specs.map(() => ({ teamKey: k, rowKey: k, commit: "test", total: dps[k]!, ...curve(dps[k]!) })),
    };
    const check = await runToaCheck(runner, season, { account, limit: 5, savedTeams: [{ name: "saved", characterIds: ["C", "A", "B"] }] });
    // 7 HP segments, 6 distinct fights: Hazard 3's Impermanence Heron and Hazard 4's Crownless resist alike
    expect(profiles.length).toBe(6);
    expect(check.candidates.map((c) => c.teamKey)).toEqual(["t1", "t2"]);
    expect(check.candidates[0]!.saved).toBe("saved");
    const h1 = rankFloor(check, "hazard-1");
    expect(h1[0]!.team.teamKey).toBe("t1");
    expect(h1[0]!.result.seconds).toBeCloseTo(5_510_473 / 300_000, 0);
    expect(h1[0]!.result.crests).toBe(3);
    // 30k DPS on 10M HP: past the run, and past 3 crests' 150 s
    const h4 = rankFloor(check, "hazard-4").find((r) => r.team.teamKey === "t2")!;
    expect(h4.result.extrapolated).toBe(true);
    expect(h4.result.crests).toBeLessThan(3);
    const plan = planVigor(planInputOf(season, check, { owned: ["A", "B", "C", "D", "E", "F", "G", "H", "I"] }));
    expect(plan.assignments).toHaveLength(12);
    expect(plan.crests).toBeGreaterThan(0);
  });

  it("times the variant the gear worn plays, and lists a team refused on that gear without timing it (batch 36)", async () => {
    const season = await S41();
    const comp: Record<string, string[]> = { t1: ["A", "B", "C"], t3: ["B", "A", "C"], t2: ["A", "B", "Mortefi"] };
    const worn: Record<string, number> = { t1: 100_000, t3: 150_000 };
    const refusal = `${ENGINE_REFUSED} (A · B · Mortefi): no`;
    const timed: Array<[string, string]> = [];
    const runner: ToaRunner = {
      commit: "test",
      teams: async () => Object.entries(comp).map(([key, m]) => ({ key, members: m.map((n, i) => ({ name: n, appKey: n, mainDps: i === 2, free: n === "Mortefi" })) })),
      solveMine: async (keys) => keys.map((k) => solve(k, comp[k]!, k === "t1" ? 300_000 : 200_000)),
      wornOf: async (solves) =>
        solves.map((s) => (s.teamKey === "t2" ? { ...s, status: "skipped" as const, reason: "error" as const, message: refusal, best: null } : { ...s, worn: { ...s.best!, rowKey: `${s.teamKey}-worn`, total: worn[s.teamKey]!, off: [[], [], []] } })),
      curves: async (k, _p, specs) => (timed.push([k, "curves"]), specs.map(() => ({ teamKey: k, rowKey: k, commit: "test", total: worn[k]!, ...curve(worn[k]!) }))),
    };
    const check = await runToaCheck(runner, season, { account, limit: 5 });
    expect(check.candidates.find((c) => c.id === teamSignature(["A", "B", "C"]))).toMatchObject({ teamKey: "t3", rowKey: "t3-worn", dps: 150_000 });
    expect(timed.map(([k]) => k)).toEqual(["t3"]);
    expect(stoppedTeams(check)).toEqual([{ teamId: teamSignature(["A", "B", "Mortefi"]), message: refusal }]);
    // the solver's own 200,000 is not a figure of the gear worn: the refused team has none
    expect(check.candidates.find((c) => c.id === teamSignature(["A", "B", "Mortefi"]))).toMatchObject({ dps: 0, refused: refusal });
  });

  it("times the saved teams first when asked, and ends on the same check", async () => {
    const season = await S41();
    const dps: Record<string, number> = { t1: 300_000, t2: 30_000, t3: 200_000 };
    const comp: Record<string, string[]> = { t1: ["A", "B", "C"], t2: ["A", "B", "Mortefi"], t3: ["B", "A", "C"] };
    const solved: string[][] = [];
    const timedKeys: string[] = [];
    const runner: ToaRunner = {
      commit: "test",
      teams: async () => Object.entries(comp).map(([key, names]) => ({ key, members: names.map((n) => ({ name: n, appKey: n, mainDps: n === names[2], free: n === "Mortefi" })) })),
      wornOf: wornAsSolved,
      solveMine: async (keys) => {
        solved.push([...keys]);
        return keys.map((k) => solve(k, comp[k]!, dps[k]!));
      },
      curves: async (k, _p, specs) => {
        timedKeys.push(k);
        return specs.map(() => ({ teamKey: k, rowKey: k, commit: "test", total: dps[k]!, ...curve(dps[k]!) }));
      },
    };
    const savedTeams = [{ name: "saved", characterIds: ["C", "A", "B"] }];
    const plain = await runToaCheck(runner, season, { account, limit: 5, savedTeams, now: () => 1 });
    solved.length = 0;
    timedKeys.length = 0;
    const partials: ToaCheck[] = [];
    const check = await runToaCheck(runner, season, { account, limit: 5, savedTeams, now: () => 1, onPartial: (c) => partials.push(c) });
    // the saved composition's two variants first (t1, t3), then the rest — each team solved once, each timed once
    expect(solved).toEqual([["t1", "t3"], ["t2"]]);
    expect(timedKeys).toEqual(["t1", "t2"]);
    expect(partials).toHaveLength(1);
    expect(partials[0]!.partial).toBe(true);
    expect(partials[0]!.key).not.toBe(check.key);
    expect(partials[0]!.candidates.map((c) => c.teamKey)).toEqual(["t1"]);
    expect(partials[0]!.results.every((r) => r.teamId === partials[0]!.candidates[0]!.id)).toBe(true);
    // the final check is the one a plain run makes
    expect(check).toEqual(plain);
    // nothing saved, or only saved teams to solve: no first pass
    const none: ToaCheck[] = [];
    await runToaCheck(runner, season, { account, limit: 5, savedTeams: [], onPartial: (c) => none.push(c) });
    expect(none).toHaveLength(0);
  });

  it("solves and times a saved team at its own account, the builds it pins, and everyone else at the active builds (hunt 2, item 2)", async () => {
    const season = await S41();
    const comp: Record<string, string[]> = { t1: ["A", "B", "C"], t2: ["A", "B", "Mortefi"], t3: ["B", "A", "C"] };
    // the pinned builds hit for less than the active ones: 363k against 368k on David's Aemeath team
    const dpsAt = (k: string, builds: string | undefined): number => (k === "t2" ? 30_000 : builds === "plan" ? 290_000 : 300_000);
    const solved: Array<[string[], string | undefined]> = [];
    const timedAt: Array<[string, string | undefined]> = [];
    const runner: ToaRunner = {
      commit: "test",
      teams: async () => Object.entries(comp).map(([key, names]) => ({ key, members: names.map((n) => ({ name: n, appKey: n, mainDps: n === names[2], free: n === "Mortefi" })) })),
      wornOf: wornAsSolved,
      solveMine: async (keys, o) => {
        solved.push([[...keys], o?.account?.buildsKey]);
        return keys.map((k) => solve(k, comp[k]!, dpsAt(k, o?.account?.buildsKey)));
      },
      curves: async (k, _p, specs, o) => {
        timedAt.push([k, o?.account?.buildsKey]);
        return specs.map(() => ({ teamKey: k, rowKey: k, commit: "test", total: dpsAt(k, o?.account?.buildsKey), ...curve(dpsAt(k, o?.account?.buildsKey)) }));
      },
    };
    const own = { ...account, buildsKey: "plan" };
    const pinnedTeams = [{ name: "saved", characterIds: ["C", "A", "B"], account: own }];
    const partials: ToaCheck[] = [];
    const check = await runToaCheck(runner, season, { account, limit: 5, savedTeams: pinnedTeams, onPartial: (c) => partials.push(c) });
    // both variants of the saved three at the team's account, the other team at the account's
    expect(solved).toEqual([[["t1", "t3"], "plan"], [["t2"], account.buildsKey]]);
    expect(timedAt).toEqual([["t1", "plan"], ["t2", account.buildsKey]]);
    expect(check.candidates.find((c) => c.saved)!.dps).toBe(290_000);
    expect(partials[0]!.candidates[0]!.dps).toBe(290_000);
    // one pass, no first paint: still each team at its own account
    solved.length = 0;
    const plain = await runToaCheck(runner, season, { account, limit: 5, savedTeams: pinnedTeams });
    expect(solved).toEqual([[["t1", "t3"], "plan"], [["t2"], account.buildsKey]]);
    expect(plain.candidates.find((c) => c.saved)!.dps).toBe(290_000);
    // a check kept before the pin moved is not this one: the key names the team's account
    const unpinned = await runToaCheck(runner, season, { account, limit: 5, savedTeams: [{ name: "saved", characterIds: ["C", "A", "B"], account }] });
    expect(unpinned.candidates.find((c) => c.saved)!.dps).toBe(300_000);
    expect(unpinned.key).not.toBe(check.key);
    expect(unpinned.key).toBe(checkKey("test", account, season, [teamSignature(["A", "B", "C"])], 5));
    expect(pinnedAccounts(pinnedTeams, account).get(teamSignature(["A", "B", "C"]))).toBe(own);
    expect(pinnedAccounts([{ name: "saved", characterIds: ["C", "A", "B"], account }], account).size).toBe(0);
  });

  describe("a team the engine fails on (2026-11-08 hunt F4)", () => {
    const comp: Record<string, string[]> = { t1: ["A", "B", "C"], t2: ["A", "B", "Mortefi"] };
    const dps: Record<string, number> = { t1: 300_000, t2: 30_000 };
    const savedTeams = [{ name: "saved", characterIds: ["C", "A", "B"] }];
    /** t1's curves throw `fails` times, as a worker that ran out of memory under it does */
    function runner(fails: number): ToaRunner & { tries: () => number } {
      let tries = 0;
      return {
        commit: "test",
        teams: async () => Object.entries(comp).map(([key, names]) => ({ key, members: names.map((n) => ({ name: n, appKey: n, mainDps: n === names[2], free: n === "Mortefi" })) })),
        wornOf: wornAsSolved,
        solveMine: async (keys) => keys.map((k) => solve(k, comp[k]!, dps[k]!)),
        curves: async (k, _p, specs) => {
          if (k === "t1" && tries++ < fails) throw new Error("The rankings engine worker failed: Uncaught Error: renderer ran out of memory");
          return specs.map(() => ({ teamKey: k, rowKey: k, commit: "test", total: dps[k]!, ...curve(dps[k]!) }));
        },
        tries: () => tries,
      };
    }

    it("is tried once more, on the fresh worker the crash leaves", async () => {
      const r = runner(1);
      const check = await runToaCheck(r, await S41(), { account, limit: 5, savedTeams });
      expect(failedTeams(check)).toEqual([]);
      expect(check.results.some((x) => x.error)).toBe(false);
      expect(r.tries()).toBe(2);
    });

    it("left untimed, is named by failedTeams, and the saved teams' first pass hands no failure to the check", async () => {
      const season = await S41();
      const always = await runToaCheck(runner(99), season, { account, limit: 5, savedTeams });
      expect(failedTeams(always)).toEqual([always.candidates.find((c) => c.teamKey === "t1")!.id]);
      // failed in the first pass, timed in the second: the check is whole
      const r = runner(2);
      const partials: ToaCheck[] = [];
      const check = await runToaCheck(r, season, { account, limit: 5, savedTeams, onPartial: (c) => partials.push(c) });
      expect(failedTeams(partials[0]!)).toHaveLength(1);
      expect(failedTeams(check)).toEqual([]);
      expect(r.tries()).toBe(3);
    });

    it("a team Riley's engine stops at the account's state is named with the seam's words, not retried, and does not drop the check", async () => {
      const words = `${ENGINE_REFUSED} (A · B · C): C: Skill - X is cast where it isn't valid — it needs Sequence 2`;
      let tries = 0;
      const r: ToaRunner = { ...runner(0), curves: async (k, _p, specs) => {
        if (k === "t1") { tries++; throw Object.assign(new Error(words), { reason: "error" }); }
        return specs.map(() => ({ teamKey: k, rowKey: k, commit: "test", total: dps[k]!, ...curve(dps[k]!) }));
      } };
      const check = await runToaCheck(r, await S41(), { account, limit: 5 });
      const id = check.candidates.find((c) => c.teamKey === "t1")!.id;
      expect(stoppedTeams(check)).toEqual([{ teamId: id, message: words }]);
      // not a crash: the check is kept (useToa keeps a check only when failedTeams is empty), and one try is enough
      expect(failedTeams(check)).toEqual([]);
      expect(tries).toBe(1);
    });
  });
});
