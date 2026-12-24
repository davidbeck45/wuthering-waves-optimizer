// An account with both forms of a Rover (batch 36). wuwa_calc has one Rover per element: one of the two records is what it
// is told, on every page the same, whichever the store lists last.
import { describe, expect, it } from "vitest";
import { accountStateOf, rileyAccountEntries } from "../account/accountState";
import { ownKeyOf, teamForAccount } from "../buildTeam/teamForAccount";
import { wornGearOf } from "../engine/wornGear";
import { buildRollsOf } from "./myBuilds";
import { ownByRileyName } from "./phoneCards";
import { accountKeyOf, standsForKit } from "./rileyNames";

const nodes = (n: number) => ({ resonanceChains: Object.fromEntries(Array.from({ length: n }, (_, i) => [`SequenceNode${i + 1}Hue`, { isEnabled: true }])) });
const worn = (echoId: string) => ({ echoes: { 0: { echoId } } });
const echo = (echoId: string, value: number) => ({ echoId, echo: "Crownless", echoSet: "HavocEclipse", type: 4, stat: "CritRate", echoSubStatsType1: "CritRate", echoSubStatsValue1: value });
const echoes = [echo("e1", 10.5), echo("e2", 6.3)];

/** each account in both orders of the store */
const orders = <T,>(a: [string, T], b: [string, T]): Array<Record<string, T>> => [Object.fromEntries([a, b]), Object.fromEntries([b, a])];
const toldOf = (characters: Record<string, Record<string, any>>) => ({
  entry: rileyAccountEntries(accountStateOf(characters))["Havoc Rover"],
  rolls: buildRollsOf(characters, echoes).map((b) => [b.name, b.characterKey, b.rolls[0]!.value]),
  gear: Object.keys(wornGearOf(characters, echoes)),
  card: ownByRileyName(accountStateOf(characters).characters as never).get("Havoc Rover"),
});

describe("a Rover's other form, only opened once in the calculator", () => {
  const male: [string, Record<string, any>] = ["RoverHavocMale", { weapon: "EmeraldofGenesis", ...nodes(6), ...worn("e1") }];
  const opened: [string, Record<string, any>] = ["RoverHavocFemale", { weapon: null, ...nodes(6), ...worn("e2") }];

  it("changes nothing wuwa_calc is told, in either order of the store", () => {
    const alone = toldOf({ RoverHavocMale: male[1] });
    expect(alone.entry).toEqual({ sequence: 6, weapon: "EmeraldofGenesis", refine: 1, owned: true });
    expect(alone.rolls).toEqual([["Havoc Rover", "RoverHavocMale", 10.5]]);
    for (const characters of orders(male, opened)) expect(toldOf(characters)).toEqual(alone);
  });

  it("is not whom a generated key or a saved team means", () => {
    for (const characters of orders(male, opened)) {
      expect(accountKeyOf("RoverHavocFemale", characters)).toBe("RoverHavocMale");
      expect(ownKeyOf("RoverHavocFemale", characters)).toBe("RoverHavocMale");
    }
  });
});

describe("both forms set up", () => {
  const male: [string, Record<string, any>] = ["RoverHavocMale", { weapon: "BloodpactsPledge", ...nodes(6), ...worn("e1") }];
  const female: [string, Record<string, any>] = ["RoverHavocFemale", { weapon: "EmeraldofGenesis", ...nodes(0), ...worn("e2") }];

  it("the one with more sequences stands for the Rover: the brief said S0 where Team rankings said S6", () => {
    for (const characters of orders(male, female)) {
      expect(accountKeyOf("RoverHavocFemale", characters)).toBe("RoverHavocMale");
      expect(toldOf(characters)).toMatchObject({ entry: { sequence: 6, weapon: "BloodpactsPledge" }, rolls: [["Havoc Rover", "RoverHavocMale", 10.5]], card: { key: "RoverHavocMale" } });
      expect(standsForKit("RoverHavocFemale", characters)).toBe(false);
    }
  });

  it("a saved team keeps the form it names", () => {
    const team = { characterIds: ["RoverHavocFemale", "Mornye", null] };
    for (const characters of orders(male, female)) expect(teamForAccount(team, characters)).toBe(team);
  });

  // both filled in truthfully are at one sequence, for a player has one Rover: 225,469 DPS beside 158.0% Energy Regen, where the form that
  // wears the echoes gives 221,864, and "yours: no echoes on" in the brief
  it("at the same sequence the one who wears more echoes", () => {
    const dressed: [string, Record<string, any>] = ["RoverHavocMale", { ...male[1], ...nodes(6) }];
    const bare: [string, Record<string, any>] = ["RoverHavocFemale", { ...female[1], ...nodes(6), echoes: { 0: {}, 1: {} } }];
    for (const characters of orders(dressed, bare)) {
      expect(toldOf(characters)).toEqual(toldOf({ RoverHavocMale: dressed[1] }));
      for (const key of ["RoverHavocFemale", "RoverHavocMale"]) expect(accountKeyOf(key, characters)).toBe("RoverHavocMale");
    }
  });

  it("with as many echoes too the one wuwa_calc's data names, whichever comes last and whichever is asked for", () => {
    for (const characters of orders(["RoverHavocMale", { ...male[1], ...nodes(6) }], ["RoverHavocFemale", { ...female[1], ...nodes(6) }])) {
      expect(toldOf(characters)).toMatchObject({ entry: { weapon: "EmeraldofGenesis" }, rolls: [["Havoc Rover", "RoverHavocFemale", 6.3]], card: { key: "RoverHavocFemale" } });
      for (const key of ["RoverHavocFemale", "RoverHavocMale"]) expect(accountKeyOf(key, characters)).toBe("RoverHavocFemale");
    }
  });
});

it("a saved team keeps the form it names while both are only opened and alike", () => {
  for (const characters of orders<Record<string, any>>(["RoverHavocMale", { weapon: null, ...nodes(6) }], ["RoverHavocFemale", { weapon: null, ...nodes(6) }])) {
    for (const key of ["RoverHavocFemale", "RoverHavocMale"]) expect(ownKeyOf(key, characters)).toBe(key);
  }
});

it("anyone but a Rover stands for themselves", () => {
  expect(standsForKit("Mornye", { Mornye: {} })).toBe(true);
  expect(standsForKit("RoverHavocMale", { RoverHavocMale: {} })).toBe(true);
});
