// Wuthering Tools+ — wuwa_calc's names for echo gear, read once for everyone: its set names ("Crown of Valor 3pc"), its
// main-slot echoes and its main-stat labels ("43311 CD ATK Fusion atk atk"). Two readers share it: `buildTeam/rileyPlan.ts`
// turns a pick of the engine into this app's keys, `engine/wornPicks.ts` finds the worn gear on the engine's lists.
// Pure and without this app's data, so the solver worker can load it. `wornPicks.test.ts` walks every loadout of the
// roster: a new set, echo or main-stat name that does not read fails there.

/** The cost layouts wuwa_calc's builds come in (its `mainstatOptions()`): one 4-cost, two 3-costs, two 1-costs; two
 *  4-costs and three 1-costs; one 4-cost and four 1-costs (only on loadouts that offer HP 1-costs). */
export type RileyLayout = "43311" | "44111" | "41111";
export const RILEY_LAYOUTS: readonly RileyLayout[] = ["43311", "44111", "41111"];

/** Costs per slot for each layout, highest first (the order the engine's names list them in). */
export const LAYOUT_COSTS: Record<RileyLayout, readonly number[]> = {
  "43311": [4, 3, 3, 1, 1],
  "44111": [4, 4, 1, 1, 1],
  "41111": [4, 1, 1, 1, 1],
};

/** A name without its case, apostrophes and punctuation. */
export const normName = (s: string): string =>
  s
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "");

/** wuwa_calc's set names that do not normalise onto the app's label, as the app's label (none as of 64ab416). */
export const SET_NAME_OVERRIDES: Readonly<Record<string, string>> = {};

/** wuwa_calc's main-slot echo names that differ from the app's echo names, as the app's (it drops the article, an
 *  epithet or a "Reminiscence -" prefix). */
export const ECHO_NAME_OVERRIDES: Readonly<Record<string, string>> = {
  "False Sovereign": "The False Sovereign",
  "Nightmare: Adam Smasher": "Reminiscence - Nightmare: Adam Smasher",
  "Reminiscence: Suhsin": "Reminiscence: Suhsin the Inevitable",
  "Reminiscence: Threnodian - Voidborne": "Reminiscence: Threnodian - Voidborne Construct",
};

/** A set by name, whichever of the two apps wrote it and with or without its piece count. */
export function setIdOf(name: string): string {
  const base = name.replace(/\s*\d+\s*pc$/i, "").trim();
  return normName(SET_NAME_OVERRIDES[base] ?? base);
}

/** The piece count in one of the engine's set names ("Crown of Valor 3pc" → 3); 5 when it names none. */
export function piecesOf(name: string): number {
  const m = /(\d+)\s*pc$/i.exec(name.trim());
  return m ? Number(m[1]) : 5;
}

/** An echo by name, whichever of the two apps wrote it; a "Phantom:" skin is the echo it dresses. */
export const echoIdOf = (name: string): string => normName((ECHO_NAME_OVERRIDES[name] ?? name).replace(/^Phantom:\s*/i, ""));

/** The engine's main-stat labels (mainstats.ts `label()`: initials for multi-word stats, the element alone for a 3-cost
 *  element, lowercase for a 1-cost) as the app's main-stat keys (`statsTable`). */
const STAT_OF_LABEL: Record<string, string> = {
  CR: "CritRate",
  CD: "CritDMG",
  ATK: "ATK",
  HP: "HP",
  DEF: "DEF",
  ER: "EnergyRegen",
  Glacio: "Glacio",
  Fusion: "Fusion",
  Electro: "Electro",
  Aero: "Aero",
  Spectro: "Spectro",
  Havoc: "Havoc",
};

/** "43311 CD ATK Fusion atk atk" → the layout and the app's main stat per slot; null when it does not read. */
export function mainStatSlots(label: string): { layout: RileyLayout; slots: string[] } | null {
  const parts = label.trim().split(/\s+/);
  const layout = parts[0] as RileyLayout;
  if (!RILEY_LAYOUTS.includes(layout)) return null;
  const words = parts.slice(1);
  const costs = LAYOUT_COSTS[layout];
  if (words.length !== costs.length) return null;
  const slots: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const cost = costs[i]!;
    // a 1-cost is written lowercase; everything else as printed
    const stat = cost === 1 ? STAT_OF_LABEL[word.toUpperCase()] : STAT_OF_LABEL[word];
    if (!stat) return null;
    if (cost === 1 && !["ATK", "HP", "DEF"].includes(stat)) return null;
    slots.push(stat);
  }
  return { layout, slots };
}
