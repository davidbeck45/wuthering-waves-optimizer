// Wuthering Tools+ — two facts about a kit the Buff finder asks of every row, as tables: which Resonance Modes it has,
// and whether it can hold Unison. Both live in the calculator's character modules (`basic.stances`, the kit's texts),
// which load one by one and on demand; the finder lists sixty kits at once, in a browser and in the CLI. So the answers
// are written down here, and kitTraits.test.ts recomputes each from the modules: a kit Ryan adds or changes fails that
// test until its line is here.
//
// The rules themselves are the team derivation's (teamContext/resolveTeam.ts: `modeOfKey`, `addOnStatusOfKey`,
// `unisonKitOf`, `unisonNeed`), so /buffs and /teams bind a buff to a mode, and to Unison, the same way.

/** `basic.stances` of every character that has any, in the calculator's order, and the modes of a kit the calculator
 *  lists none for (teamContext/modes.ts `modesOfKit`: Anna). */
export const RESONANCE_MODES: Record<string, readonly string[]> = {
  Aemeath: ["Fusion Burst", "Tune Rupture"],
  Anna: ["Tune Concord", "Tune Rupture"],
  Denia: ["Fusion Burst", "Tune Strain"],
  Hsin: ["Unison", "Electro Flare"],
  Lucilla: ["Glacio Chafe", "Echo"],
  Lynae: ["Tune Rupture", "Tune Strain"],
  Phoebe: ["Absolution", "Confession"],
};

export const modesOf = (key: string): readonly string[] => RESONANCE_MODES[key] ?? [];

/** Every mode name any kit has: a status worded like one of these is laid by the kits in that mode, and by the few kits
 *  without modes that inflict its Shifting (teamContext/modes.ts `kitShiftings`). */
export const ALL_MODES: ReadonlySet<string> = new Set(Object.values(RESONANCE_MODES).flat());

/** What a kit can do with Unison, in a mode where it can at all (Hsin's is the Unison mode): `gains` = a skill of
 *  theirs grants it, `boon` = they answer a Unison Response and hold Unison Boon. Kits that can do neither are not
 *  listed. */
export const UNISON_KITS: Record<string, { gains: boolean; boon: boolean }> = {
  Jinhsi: { gains: true, boon: false },
  Hsin: { gains: true, boon: true },
  Suoming: { gains: true, boon: true },
};

export const unisonOf = (key: string): { gains: boolean; boon: boolean } => UNISON_KITS[key] ?? { gains: false, boon: false };

/** Whether a kit meets what a buff asks of its receiver (`unisonNeed`): "boon" needs Unison Boon, "unison" either. */
export const meetsUnison = (need: "boon" | "unison" | null, kit: { gains: boolean; boon: boolean }): boolean => !need || (need === "boon" ? kit.boon : kit.gains || kit.boon);
