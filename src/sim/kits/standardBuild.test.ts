import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isRosterCharacter } from "../display/names";
import type { KitsFile } from "./kits";
import { skillGain, skillOrder } from "./skillOrder";
import { aimHave, aimStats, aimText, spreadOf, standardRecord } from "./standardBuild";

const file = JSON.parse(readFileSync("src/sim/kits/data/kits.json", "utf8")) as KitsFile;
const lead = (name: string) => file.kits[name]!.loadouts[0]!;

describe("a brief's build in this app's calculator", () => {
  it("every released build becomes a record with its weapon, five echoes and stats to aim for", async () => {
    for (const kit of Object.values(file.kits).filter((k) => isRosterCharacter(k.appKey)))
      for (const l of kit.loadouts) {
        const record = await standardRecord(kit.appKey, l);
        expect(record?.weapon, l.id).toBeTruthy();
        const echoes = Object.values(record!.echoes) as Array<Record<string, any>>;
        expect(echoes.map((e) => e.type && e.stat && e.echoSet), l.id).toEqual(Array(5).fill(expect.any(String)));
        const aim = await aimStats(kit.appKey, l, null);
        expect(aim!.own).toBe(false);
        expect(aim!.stats.length, l.id).toBeGreaterThanOrEqual(2);
        for (const s of aim!.stats) expect(s.high, `${l.id} ${s.label}`).toBeGreaterThan(s.low);
      }
  });
  it("spends 24 rolls, five of each of the first two, one line of a stat an echo", () => {
    const echoes = spreadOf(["Crit DMG", "Crit Rate", "ATK%", "Basic DMG", "flat ATK", "Liberation DMG"], true);
    expect(echoes.flat()).toHaveLength(24);
    for (const e of echoes) {
      expect(e.map((l) => l.key)).toEqual(expect.arrayContaining(["CritDMG", "CritRate"]));
      expect(new Set(e.map((l) => l.key)).size).toBe(e.length);
    }
  });
  it("holds the player's own five echoes against the range, on the player's weapon", async () => {
    const mine = (await standardRecord("Anna", lead("Anna")))!;
    const aim = (await aimStats("Anna", lead("Anna"), { characters: { Anna: mine }, echoes: [] }))!;
    expect(aim.own).toBe(true);
    for (const s of aim.stats) expect(s.have).toBeCloseTo(s.low, 6); // the standard build is the median spread itself
    expect(aimHave(aim.stats)).toMatch(/^[\d,]+ · \d+% · \d+%$/);
    expect(aimText([{ label: "Crit Rate", low: 96, high: 112, have: null, percent: true }])).toBe("Crit Rate 96 to 100%");
  });
});

describe("which skills first", () => {
  const input = { appKey: "Anna", name: "Anna", build: lead("Anna"), echoes: [], teams: [], autoTeamBuffs: true, ranking: null };
  it("orders the five skills on the brief's build for a resonator the account lacks, with nothing to buy", async () => {
    const order = await skillOrder({ ...input, characters: {} });
    expect(order.rows).toHaveLength(5);
    const gains = order.rows.map((r) => Number.parseFloat(r.gain || "0"));
    expect(gains[0]).toBeGreaterThan(0);
    expect([...gains].sort((a, b) => b - a)).toEqual(gains);
    expect(order.next).toBeNull();
    expect(order.basis).toContain("the build above");
    expect(order.rows.every((r) => r.at == null)).toBe(true);
  });
  it("a skill that only heals says so, and one that moves no figure has no gain", () => {
    const f = (gain: number) => ({ base: 1, after: 1 + gain, gain });
    const row = { own: f(0), healing: f(0.152), shield: null, team: null, inert: false };
    expect(skillGain(row, "own")).toBe("+15.2% healing");
    expect(skillGain({ ...row, own: f(0.05) }, "own")).toBe("+5.0%");
    expect(skillGain({ ...row, healing: null }, "own")).toBe("");
    expect(skillGain({ ...row, inert: true }, "own")).toBe("");
  });
  it("on an owned one it says the saved levels and the next level to buy", async () => {
    const record = (await standardRecord("Anna", lead("Anna")))!;
    const talents = { basic: 6, skill: 6, forte: 6, liberation: 6, intro: 6 };
    const order = await skillOrder({ ...input, characters: { Anna: { ...record, characterLevel: "90", talents } } });
    expect(order.basis).toContain("your build");
    expect(order.next).toMatch(/^Next to buy: .+, \+[\d.]+% for [\d,]+ Shell Credits/);
  });
});
