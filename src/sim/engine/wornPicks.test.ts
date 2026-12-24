// @vitest-environment node
// "On your echoes" is the gear worn (batch 36): the worn sets, main echo and main stats found on wuwa_calc's own lists.
// Over every loadout of its roster first — a set, echo or main stat of a new version that does not read fails here —
// then the cases where the engine has no entry for what is worn, and the run itself on a made-up account.
import { beforeAll, describe, expect, it } from "vitest";
import { mainEchoesData } from "../../echoes/index";
import { echoSetLabelMap } from "../../echoes/stats";
import { appKeyOf } from "../rankings/rileyNames";
import { echoIdOf, LAYOUT_COSTS, mainStatSlots, piecesOf, setIdOf } from "./gearNames";
import { rileyHeadless, type HeadlessRiley } from "./rileyNode";
import { gearListsOf, runWorn, wornBestOf, wornOf, type MineSolve, type RileyAccount, type RileyPick } from "./rileyRun";
import { SYNTHETIC_ACCOUNT, SYNTHETIC_TEAM } from "./__fixtures__/syntheticAccount";
import { wornGearOf } from "./wornGear";
import { wornOffText, wornPick, type GearLists, type WornGear } from "./wornPicks";

/* eslint-disable @typescript-eslint/no-explicit-any */
let h: HeadlessRiley;
beforeAll(async () => {
  h = await rileyHeadless(SYNTHETIC_ACCOUNT);
}, 60_000);

const pick = (over: Partial<RileyPick> = {}): RileyPick => ({ weapon: 0, echo: 0, sequence: 0, mainstat: 0, ...over }) as RileyPick;

/** the gear that is exactly one entry of the lists */
function gearFor(echo: GearLists["echoes"][number], mainStats: string): WornGear {
  const read = mainStatSlots(mainStats)!;
  return {
    echoes: 5,
    sets: echo.sets.map((s) => ({ id: setIdOf(s), label: s.replace(/ \d+pc$/, ""), pieces: piecesOf(s) })),
    main: { id: echoIdOf(echo.mainEcho), label: echo.mainEcho },
    stats: read.slots.map((stat, i): [number, string] => [LAYOUT_COSTS[read.layout][i]!, stat]),
  };
}

describe("every loadout of wuwa_calc's roster", () => {
  const appSets = new Set(Object.values(echoSetLabelMap).map(setIdOf));
  const appEchoes = new Set(Object.values(mainEchoesData as Record<string, { name: string }>).map((e) => echoIdOf(e.name)));

  it("each set, main echo and main stat it lists reads as one of the app's, and worn gear equal to an entry finds it", () => {
    const seen = new Set<unknown>();
    const unread = new Set<string>();
    let entries = 0;
    for (const members of Object.values(h.engine.model.TEAMS as Record<string, any[]>)) {
      for (const m of members) {
        if (h.blocked.includes(appKeyOf(m.name)) || seen.has(m.loadout)) continue;
        seen.add(m.loadout);
        const lists: GearLists = {
          echoes: m.loadout.echoLoadouts.map((e: any, at: number) => ({ at, sets: e.sets.map((g: any) => String(g.name)), mainEcho: String(e.mainslot.name) })),
          mainStats: m.loadout.mainstats.map((x: any) => String(x.name)),
        };
        for (const e of lists.echoes) {
          for (const s of e.sets) if (!appSets.has(setIdOf(s))) unread.add(s);
          if (!appEchoes.has(echoIdOf(e.mainEcho))) unread.add(e.mainEcho);
        }
        for (const s of lists.mainStats) if (!mainStatSlots(s)) unread.add(s);
        if (unread.size) continue;
        for (const e of lists.echoes) {
          const w = wornPick(lists, gearFor(e, lists.mainStats[lists.mainStats.length - 1]!), pick());
          const got = lists.echoes.find((x) => x.at === w.pick.echo)!;
          entries++;
          // two entries may name the same gear (its ranks apart): the names are what is worn
          expect([w.off, got.sets, got.mainEcho], `${m.name} ${e.sets.join(" + ")}`).toEqual([[], e.sets, e.mainEcho]);
        }
        lists.mainStats.forEach((s, i) => expect(lists.mainStats[wornPick(lists, gearFor(lists.echoes[0]!, s), pick()).pick.mainstat], m.name).toBe(lists.mainStats[i]));
      }
    }
    expect([...unread]).toEqual([]);
    expect(seen.size).toBeGreaterThan(50);
    expect(entries).toBeGreaterThan(150);
  });
});

describe("worn gear the engine has no entry for", () => {
  const lists: GearLists = {
    echoes: [
      { at: 0, sets: ["Rejuvenating Glow 5pc"], mainEcho: "Bell-Borne Geochelone" },
      { at: 2, sets: ["Moonlit Clouds 5pc"], mainEcho: "Impermanence Heron" },
      { at: 3, sets: ["Moonlit Clouds 2pc", "Crown of Valor 3pc"], mainEcho: "Hyvatia" },
    ],
    mainStats: ["43311 CR ATK ER atk atk", "43311 CD ATK ATK atk atk", "44111 CR CR atk atk atk"],
  };
  const worn = (over: Partial<WornGear> = {}): WornGear => ({ ...gearFor(lists.echoes[1]!, lists.mainStats[1]!), ...over });

  it("all of it listed: the worn entry, whatever the solver chose, the rest of the pick kept", () => {
    const base = pick({ weapon: 4, echo: 0, sequence: 3, mainstat: 0 });
    expect(wornPick(lists, worn(), base)).toEqual({ pick: { ...base, echo: 2, mainstat: 1 }, off: [] });
  });

  it("another main echo: the worn set stays, the main echo is named", () => {
    const w = wornPick(lists, worn({ main: { id: echoIdOf("Hecate"), label: "Hecate" } }), pick());
    expect(w.pick.echo).toBe(2);
    expect(w.off).toEqual([{ what: "mainEcho", worn: "Hecate as main echo", counted: "Impermanence Heron as main echo" }]);
    expect(wornOffText("Mortefi", w.off)).toBe("Counted with Impermanence Heron as main echo: wuwa_calc has no Mortefi build with Hecate as main echo.");
  });

  it("a set it does not list: the entry with the most worn pieces, else the solver's own, never no set at all", () => {
    const four = wornPick(lists, worn({ sets: [{ id: setIdOf("Crown of Valor"), label: "Crown of Valor", pieces: 4 }] }), pick());
    expect(four.pick.echo).toBe(3);
    expect(four.off[0]).toEqual({ what: "set", worn: "Crown of Valor 4pc", counted: "Moonlit Clouds 2pc + Crown of Valor 3pc" });
    const none = wornPick(lists, worn({ sets: [{ id: setIdOf("Molten Rift"), label: "Molten Rift", pieces: 5 }], main: null }), pick({ echo: 2 }));
    expect(none.pick.echo).toBe(2);
    expect(none.off.map((o) => [o.what, o.worn, o.counted])).toEqual([
      ["set", "Molten Rift", "Moonlit Clouds"],
      ["mainEcho", "an empty main slot", "Impermanence Heron as main echo"],
    ]);
  });

  it("main stats it does not list: the nearest build, and only what differs is named", () => {
    const w = wornPick(lists, worn({ stats: [[4, "HealingBonus"], [3, "ATK"], [3, "ATK"], [1, "ATK"], [1, "ATK"]] }), pick());
    expect(w.pick.mainstat).toBe(1);
    expect(w.off).toEqual([{ what: "mainStats", worn: "Healing Bonus on a 4-cost", counted: "Crit. DMG on a 4-cost" }]);
  });

  it("no echoes, and fewer than five", () => {
    const none = wornPick(lists, null, pick({ echo: 2, mainstat: 2 }));
    expect(none.pick).toEqual(pick({ echo: 2, mainstat: 2 }));
    expect(wornOffText("Phoebe", none.off)).toBe("Phoebe wears no echoes: counted with Moonlit Clouds and standard substats.");
    const three = wornPick(lists, worn({ echoes: 3, stats: [[4, "CritDMG"], [3, "ATK"], [3, "ATK"]] }), pick());
    expect(three.pick.mainstat).toBe(1);
    expect(three.off).toEqual([{ what: "mainStats", worn: "3 of 5 echoes", counted: "2 × ATK on a 1-cost" }]);
    expect(wornOffText("Phoebe", [])).toBe("");
  });
});

describe("echoes without substats", () => {
  // a fresh echo, or an import without its lines: the engine then runs its standard substats, and the page says so
  // (batch 36's check: the figure read "on your echoes" and nothing named the substats nobody has)
  const echo = (type: number, stat: string, i: number, over: Record<string, unknown> = {}) => ({ type, stat, echo: "ImpermanenceHeron", echoSet: "MoonlitClouds", ...(i ? over : {}) });
  const stats: Array<[number, string]> = [[4, "CritDMG"], [3, "ATK"], [3, "ATK"], [1, "ATK"], [1, "ATK"]];
  const wear = (over: Record<string, unknown>) => ({ Mortefi: { echoes: stats.map(([t, s], i) => echo(t, s, i, over)) } });
  const lists: GearLists = { echoes: [{ at: 0, sets: ["Moonlit Clouds 5pc"], mainEcho: "Impermanence Heron" }], mainStats: ["43311 CD ATK ATK atk atk"] };
  it("are named, beside gear that is not listed or alone; one with a line of their own is not", () => {
    const bare = wornGearOf(wear({}), []).Mortefi!;
    const { off } = wornPick(lists, bare, pick());
    expect(off).toEqual([{ what: "substats", worn: "no substats", counted: "standard substats" }]);
    expect(wornOffText("Mortefi", off)).toBe("No substats on the echoes Mortefi wears: counted with standard substats.");
    expect(wornOffText("Mortefi", wornPick(lists, { ...bare, main: null }, pick()).off)).toBe(
      "Counted with Impermanence Heron as main echo: wuwa_calc has no Mortefi build with an empty main slot. No substats on the echoes Mortefi wears: counted with standard substats.",
    );
    expect(wornPick(lists, wornGearOf(wear({ echoSubStatsType1: "CritRate", echoSubStatsValue1: 8.1 }), []).Mortefi!, pick()).off).toEqual([]);
  });
});

describe("the stores' data as worn gear", () => {
  const key = (label: string): string => Object.entries(echoSetLabelMap).find(([, l]) => l === label)![0];
  const echo = (type: number, stat: string, set: string, name = "ImpermanenceHeron"): Record<string, any> => ({ type, stat, echo: name, echoSet: key(set) });

  it("the sets by their pieces, the main slot, the main stats; a pinned bonus is the set worn; none is left out", () => {
    const echoes = [echo(4, "CritRate", "Moonlit Clouds"), echo(3, "ATK", "Moonlit Clouds"), echo(3, "EnergyRegen", "Crown of Valor"), echo(1, "ATK", "Crown of Valor"), echo(1, "ATK", "Crown of Valor")];
    const gear = wornGearOf({ Mortefi: { echoes }, Verina: { echoes: [] }, Sanhua: { echoes, setOverride: true, echoSetBonus: { a: "Moonlit Clouds 5 Set" } } }, []);
    expect(Object.keys(gear)).toEqual(["Mortefi", "Sanhua"]);
    expect(gear.Mortefi).toMatchObject({ echoes: 5, main: { label: "Impermanence Heron" }, stats: [[4, "CritRate"], [3, "ATK"], [3, "EnergyRegen"], [1, "ATK"], [1, "ATK"]] });
    expect(gear.Mortefi!.sets.map((s) => [s.label, s.pieces])).toEqual([["Crown of Valor", 3], ["Moonlit Clouds", 2]]);
    expect(gear.Sanhua!.sets.map((s) => [s.label, s.pieces])).toEqual([["Moonlit Clouds", 5]]);
  });
});

describe("a team run on the gear worn", () => {
  let solves: MineSolve[];
  const at = (gear: Record<string, WornGear>): RileyAccount => ({ ...SYNTHETIC_ACCOUNT, gear, gearKey: "g" });
  const run = (gear: Record<string, WornGear>, s: MineSolve = solves[0]!) => runWorn(h.engine, s.teamKey, s.best!.picks, { account: at(gear), blocked: h.blocked });
  beforeAll(() => {
    solves = h.solveMine(h.teamKeysFor(SYNTHETIC_TEAM)).filter((s) => s.best);
  }, 60_000);
  /** each member in the entry their solve picked, main stats aside */
  const asSolved = (s: MineSolve): Record<string, WornGear> => {
    const lists = gearListsOf(h.engine, h.engine.model.TEAMS[s.teamKey]);
    return Object.fromEntries(s.best!.members.map((m, i) => [m.name, gearFor(lists[i]!.echoes.find((e) => e.at === s.best!.picks[i]!.echo)!, lists[i]!.mainStats[s.best!.picks[i]!.mainstat]!)]));
  };

  it("wearing what the solver would pick is the solver's figure, to the unit", () => {
    const row = run(asSolved(solves[0]!));
    expect(row.off).toEqual([[], [], []]);
    expect({ ...row, off: undefined }).toEqual({ ...solves[0]!.best, off: undefined });
  });

  it("wearing a worse main stat costs what it costs", () => {
    const s = solves[0]!;
    const gear = asSolved(s);
    const i = s.best!.members.findIndex((m) => m.name === "Iuno");
    const lists = gearListsOf(h.engine, h.engine.model.TEAMS[s.teamKey]);
    const totals = lists[i]!.mainStats.map((label) => run({ ...gear, Iuno: { ...gear.Iuno!, stats: gearFor(lists[i]!.echoes[0]!, label).stats } }).total);
    expect(Math.max(...totals)).toBeCloseTo(s.best!.total, 0);
    expect(Math.min(...totals)).toBeLessThan(s.best!.total * 0.97);
  });

  it("`wornOf` keeps the solves and their order; of the variants, the one whose sets are worn comes before a higher DPS", () => {
    const worn = wornOf(h.engine, solves, { account: at(asSolved(solves[0]!)), blocked: h.blocked });
    expect(worn.map((s) => [s.teamKey, s.best])).toEqual(solves.map((s) => [s.teamKey, s.best]));
    const row = worn[0]!.worn!;
    const other = { ...worn[0]!, teamKey: "other", worn: { ...row, total: row.total * 2, off: [[{ what: "set" as const, worn: "a", counted: "b" }], [], []] } };
    expect(wornBestOf([other, worn[0]!])!.teamKey).toBe(worn[0]!.teamKey);
    expect(wornBestOf([worn[0]!, { ...worn[0]!, teamKey: "more", worn: { ...row, total: row.total + 1 } }])!.teamKey).toBe("more");
    expect(wornBestOf([{ ...worn[0]!, worn: undefined }])).toBeNull();
  });

  it("an account made by hand, without gear, reads as solved", () => {
    const [s] = wornOf(h.engine, [solves[0]!], { account: SYNTHETIC_ACCOUNT, blocked: h.blocked });
    expect(s!.worn!.total).toBe(solves[0]!.best!.total);
  });

  it("a team the engine stops on that gear is skipped with the words, never the solver's own pick unsaid", () => {
    const stopped = { ...h.engine, teamrun: { ...h.engine.teamrun, runTeam: () => { throw new Error("no"); } } };
    const [s] = wornOf(stopped as never, [solves[0]!], { account: at(asSolved(solves[0]!)), blocked: h.blocked });
    expect(s).toMatchObject({ status: "skipped", reason: "error", best: null });
    expect(s!.worn).toBeUndefined();
  });
});
