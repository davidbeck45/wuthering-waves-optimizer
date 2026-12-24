// Wuthering Tools+: a saved team in the search has the name it has on every other page (batch 36, figures-06).
import { expect, it } from "vitest";
import { isGeneratedName } from "../display/teamName";
import { paletteWithCommands } from "./paletteCommands";
import type { PaletteSources } from "./paletteItems";

const KEYS = ["Aemeath", "Mornye", "Lynae"];
const saved = (id: string, support: string) => ({ id, name: `Aemeath · Mornye + Lynae · S6R5 DPS · S1R1/${support} team (wuwa_calc)`, members: KEYS, memberKeys: KEYS });
const lines = (teams: PaletteSources["teams"]) =>
  paletteWithCommands({ hasRoute: () => true, characters: [], teams, themeStyle: "dark", classicUi: false, aiKeySet: false, aiChat: false, mod: "Ctrl" })
    .filter((i) => i.key === "team:a" || i.key === "command:team:a:build")
    .map((i) => i.subtitle);

it("a wuwa_calc team is named without the sequences of its import day, unless the same three are saved twice", () => {
  expect(isGeneratedName(saved("a", "S6R1").name)).toBe(true);
  expect(lines([saved("a", "S6R1")])).toEqual(["Open in Teams", "new builds from your inventory, no echo used twice"]);
  const twins = lines([saved("a", "S6R1"), saved("b", "S0R1")]);
  expect(twins).toHaveLength(2);
  for (const line of twins) expect(line).toContain("S6R1");
});
