import { describe, expect, it } from "vitest";
import kitsFile from "./data/kits.json";
import { subStatsTable, statsTable } from "../../echoes/stats";
import { energyNeed, glanceLines, otherMains, shortMains, shortTitle, statKey, substatLines, versionOn } from "./glance";
import { loadoutTitles, type KitLoadout, type KitsFile, type MainstatSlot } from "./kits";

const kits = Object.values((kitsFile as unknown as KitsFile).kits);
const anna = kits.find((k) => k.name === "Anna")!.loadouts.find((l) => l.id === "ANNA_RUPTURE_MDPS")!;
const mains: MainstatSlot[] = [[4, "Crit DMG"], [3, "ATK%"], [3, "Fusion DMG"], [1, "ATK%"], [1, "ATK%"]];
const worn = (over: object = {}) => ({
  echoes: 5,
  sets: [{ id: "trailblazingstar", label: "Trailblazing Star", pieces: 5 }],
  main: { id: "twinnovacollapsarblade", label: "Twin Nova: Collapsar Blade" },
  stats: [[4, "CritDMG"], [3, "ATK"], [3, "ATK"], [1, "ATK"], [1, "ATK"]] as Array<[number, string]>,
  ...over,
});
const lines = (gear: ReturnType<typeof worn> | null, weapon = "Nightmare’s Desire") => Object.fromEntries(glanceLines(anna, { weapon, refinement: 2, gear, lines: { CritDMG: 4, CritRate: 5 } }).map((l) => [l.id, l.worn]));

describe("a build at a glance", () => {
  it("ticks what the account wears, and says what it wears instead", () => {
    expect(lines(worn())).toMatchObject({ weapon: { ok: true }, set: { ok: true }, echo: { ok: true }, mains: { ok: true }, subs: { text: "on 4, 5 and 0 echoes" } });
    const other = lines(worn({ sets: [{ id: "moltenrift", label: "Molten Rift", pieces: 5 }], main: { id: "nightmareinfernorider", label: "Nightmare: Inferno Rider" }, stats: [[4, "CritRate"], [3, "Fusion"], [3, "ATK"], [1, "ATK"], [1, "ATK"]] }), "Static Mist");
    expect(other.weapon).toEqual({ ok: false, text: "Static Mist R2" });
    expect(other.set!.text).toMatch(/^Molten Rift/);
    expect(other.echo!.text).toMatch(/^Nightmare: Inferno Rider/);
    expect(other.mains).toEqual({ ok: false, text: "Crit Rate on a 4-cost, Fusion DMG on a 3-cost" });
  });

  it("compares nothing for a resonator the account lacks, and only the weapon where no echoes are on", () => {
    expect(glanceLines(anna, null).every((l) => l.worn === null)).toBe(true);
    expect(lines(null)).toEqual({ weapon: { ok: true, text: "" }, set: { ok: false, text: "no echoes on" }, echo: null, mains: null, subs: null });
    expect(lines(worn({ echoes: 4, stats: [[4, "CritDMG"], [3, "ATK"], [3, "ATK"], [1, "ATK"]] })).mains).toEqual({ ok: false, text: "4 of 5 echoes on" });
  });

  it("a worn set the build also lists is said to fit", () => {
    const two = kits.flatMap((k) => k.loadouts).find((l) => l.pick && l.echoes.some((e) => e.sets.length === 1 && /5pc/.test(e.sets[0]!) && e.sets[0] !== l.pick!.sets[0]))!;
    const alt = two.echoes.find((e) => e.sets.length === 1 && /5pc/.test(e.sets[0]!) && e.sets[0] !== two.pick!.sets[0])!;
    const label = alt.sets[0]!.replace(" 5pc", "");
    const gear = worn({ sets: [{ id: label.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, ""), label, pieces: 5 }] });
    expect(glanceLines(two, { weapon: "x", refinement: 1, gear, lines: {} }).find((l) => l.id === "set")!.worn).toEqual({ ok: false, text: `${label}, which fits too` });
  });

  it("writes main stats by cost, and names only the ones that differ", () => {
    expect(shortMains(mains)).toBe("4: Crit DMG · 3: ATK%, Fusion DMG · 1: ATK% ×2");
    expect(otherMains(mains, [[4, "CritDMG"], [3, "Fusion"], [3, "ATK"], [1, "ATK"], [1, "ATK"]])).toBe("");
    expect(otherMains(mains, [[4, "HealingBonus"], [3, "EnergyRegen"], [3, "ATK"], [1, "HP"], [1, "ATK"]])).toBe("Healing Bonus on a 4-cost, Energy Regen on a 3-cost, HP% on a 1-cost");
    expect(otherMains(mains, [[4, "CritDMG"], [3, "Fusion"], [3, "ATK"], [1, "HP"], [1, "HP"]])).toBe("HP% on two 1-costs");
  });

  it("every stat of the shipped builds is one this app knows, and every build has its lines", () => {
    for (const kit of kits)
      for (const l of kit.loadouts) {
        expect(glanceLines(l, null), l.id).toHaveLength(5);
        for (const [cost, stat] of l.pick!.mainstat) expect(statsTable[cost as 4]?.[statKey(stat)], `${l.id} ${cost} ${stat}`).toBeTruthy();
        for (const stat of [...l.substats, ...l.substatsHigh]) expect(subStatsTable[statKey(stat)], `${l.id} ${stat}`).toBeTruthy();
      }
  });

  it("counts the echoes that carry a substat", () => {
    const echo = (type: string, value: number | null) => ({ echoSubStatsType1: "CritRate", echoSubStatsValue1: 6.3, echoSubStatsType2: type, echoSubStatsValue2: value });
    expect(substatLines([echo("ATK", 7.1), echo("ATK", null), null, {}])).toEqual({ CritRate: 2, ATK: 1 });
  });

  it("the Energy Regen a build needs: its run's, the kit's own floor where that is higher, none without a cost", () => {
    const l = (erNeed: number | undefined, more = {}) => ({ erRolls: [1], pick: { erNeed } as KitLoadout["pick"], ...more });
    expect(energyNeed(l(121))).toBe(121);
    expect(energyNeed(l(66))).toBe(100);
    expect(energyNeed(l(173, { minEr: 260 }))).toBe(260);
    expect(energyNeed(l(undefined))).toBeNull();
    expect(energyNeed({ ...l(120), erRolls: [] })).toBeNull();
  });

  it("short names for the switch, different ones within every kit", () => {
    expect(shortTitle("Anna (Rupture), support build", "Anna")).toBe("Rupture, support");
    expect(shortTitle("Phrolova, main DPS build, rotation 1", "Phrolova")).toBe("Main DPS, rotation 1");
    expect(shortTitle("Jinhsi, either role", "Jinhsi")).toBe("Either role");
    for (const kit of kits) {
      const short = loadoutTitles(kit.loadouts).map((t) => shortTitle(t, kit.name));
      expect(new Set(short).size, kit.name).toBe(short.length);
    }
  });

  it("the version live on a day is the latest one started by then", () => {
    const banners = [{ version: "4.0", startMs: Date.parse("2026-12-22T03:00:00Z") }, { version: "3.8", startMs: Date.parse("2026-11-20T03:00:00Z") }, { version: null, startMs: Date.parse("2026-12-23T03:00:00Z") }];
    expect(versionOn("2026-12-22", banners)).toBe("4.0");
    expect(versionOn("2026-12-20", banners)).toBe("3.8");
    expect(versionOn("2026-01-01", banners)).toBeNull();
  });
});
