// Wuthering Tools+ — the Buff finder's two tables, held to the calculator's own character modules: a kit that gains a
// Resonance Mode, or Unison, without its line in kitTraits.ts fails here.
import { describe, expect, it } from "vitest";
import { buffsByCharacter } from "../../buffs/index";
import { getCharByName } from "../../characters/characters";
import { modesOfKit } from "../teamContext/modes";
import { unisonKitOf } from "../teamContext/resolveTeam";
import { ALL_MODES, RESONANCE_MODES, UNISON_KITS, meetsUnison, modesOf, unisonOf } from "./kitTraits";

/* eslint-disable @typescript-eslint/no-explicit-any */

describe("the kits' Resonance Modes and Unison, as the finder reads them", () => {
  it("are the character modules' own, for every kit with team buffs", async () => {
    const modes: Record<string, string[]> = {};
    const unison: Record<string, { gains: boolean; boon: boolean }> = {};
    for (const key of Object.keys(buffsByCharacter)) {
      const chosen: any = await getCharByName(key);
      const stances = [...modesOfKit(key, chosen?.basic?.stances)];
      if (stances.length) modes[key] = stances;
      // a kit with a mode named Unison holds it in that mode only: the finder asks whether it can at all
      const kit = unisonKitOf(chosen, stances.includes("Unison") ? "Unison" : stances[0] ?? null);
      if (kit.gains || kit.boon) unison[key] = { gains: kit.gains, boon: kit.boon };
    }
    expect(modes).toEqual(RESONANCE_MODES);
    expect(unison).toEqual(UNISON_KITS);
  }, 60_000);

  it("answers for a kit with neither", () => {
    expect(modesOf("Verina")).toEqual([]);
    expect(unisonOf("Verina")).toEqual({ gains: false, boon: false });
    expect(ALL_MODES.has("Tune Rupture")).toBe(true);
    expect(ALL_MODES.has("Hack")).toBe(false);
  });

  it("holds a buff's Unison need against a kit: Unison Boon is asked of a reactor, Unison of either", () => {
    expect(meetsUnison(null, unisonOf("Verina"))).toBe(true);
    expect(meetsUnison("unison", unisonOf("Verina"))).toBe(false);
    expect(meetsUnison("unison", unisonOf("Jinhsi"))).toBe(true);
    expect(meetsUnison("boon", unisonOf("Jinhsi"))).toBe(false);
    expect(meetsUnison("boon", unisonOf("Suoming"))).toBe(true);
  });
});
