// Wuthering Tools+ — "Build at a glance", the first block of a brief: one build in six lines, each held against what the
// account wears. Pure: the page hands in the build (Riley's solver's pick in the best team that uses it) and the worn
// gear (`engine/wornGear.ts`), or none for a resonator the account does not have.
import type { WornGear } from "../engine/wornPicks";
import { echoIdOf, piecesOf, setIdOf } from "../engine/gearNames";
import { sameWeaponName } from "./ladderChart";
import { mainstatText, type KitLoadout, type MainstatSlot } from "./kits";

/** What the account has in one line's place: `ok` = the same thing. */
export interface Worn {
  ok: boolean;
  /** what is worn instead, "" when it is the same */
  text: string;
}

export interface GlanceLine {
  id: "weapon" | "set" | "echo" | "mains" | "subs";
  label: string;
  value: string;
  /** null: nothing to compare (not owned, or nothing worn) */
  worn: Worn | null;
}

/** wuwa_calc's stat names as this app's keys, for the main stats and the substats a build asks for */
const STAT_KEY: Record<string, string> = {
  "Crit Rate": "CritRate",
  "Crit DMG": "CritDMG",
  "ATK%": "ATK",
  "HP%": "HP",
  "DEF%": "DEF",
  "flat ATK": "ATK_FLAT",
  "flat HP": "HP_FLAT",
  "flat DEF": "DEF_FLAT",
  ER: "EnergyRegen",
  "Energy Regen": "EnergyRegen",
  "Basic DMG": "BasicAttackDMGBonus",
  "Heavy DMG": "HeavyAttackDMGBonus",
  "Skill DMG": "ResonanceSkillDMGBonus",
  "Liberation DMG": "ResonanceLiberationDMGBonus",
};
/** "Fusion DMG" is the key "Fusion" */
export const statKey = (name: string): string => STAT_KEY[name] ?? name.replace(/ DMG$/, "");
const NAME_OF = new Map(Object.entries(STAT_KEY).map(([name, key]) => [key, name]));
NAME_OF.set("EnergyRegen", "Energy Regen");
NAME_OF.set("HealingBonus", "Healing Bonus");
const statName = (key: string): string => NAME_OF.get(key) ?? `${key} DMG`;

/** A substat's name as a player reads it: the table writes "ER". */
export const substatName = (name: string): string => (name === "ER" ? "Energy Regen" : name);

/** The five main stats by echo cost, short enough for a phone: "4: Crit DMG · 3: ATK%, Fusion DMG · 1: ATK% ×2" */
export const shortMains = (slots: readonly MainstatSlot[]): string => mainstatText(slots).replace(/(\d)-cost /g, "$1: ").replace(/ \+ /g, ", ");

const HOW_MANY = ["", "a", "two", "three", "four"];

/** The worn main stats that differ from the build's, in words, for they stand after "yours:": "ATK% on a 3-cost, HP% on two 1-costs"; "" when they are the same. */
export function otherMains(want: readonly MainstatSlot[], worn: ReadonlyArray<[number, string]>): string {
  const left = want.map(([cost, stat]) => `${cost}:${statKey(stat)}`);
  const other: MainstatSlot[] = [];
  for (const [cost, stat] of worn) {
    const at = left.indexOf(`${cost}:${stat}`);
    if (at >= 0) left.splice(at, 1);
    else other.push([cost, statName(stat)]);
  }
  const same = new Map<string, number>();
  for (const [cost, stat] of other) same.set(`${stat} on|${cost}-cost`, (same.get(`${stat} on|${cost}-cost`) ?? 0) + 1);
  return [...same].map(([what, n]) => what.replace("|", ` ${HOW_MANY[n]} `) + (n > 1 ? "s" : "")).join(", ");
}

/** The lines of one build. `lines`: how many of the worn echoes carry each substat, by this app's keys. */
export function glanceLines(l: Pick<KitLoadout, "pick" | "echoes" | "substats">, account: { weapon: string; refinement: number; gear: WornGear | null; lines: Record<string, number> } | null): GlanceLine[] {
  const { pick } = l;
  if (!pick) return [];
  const gear = account?.gear ?? null;
  const top = l.substats.slice(0, 3);
  const pieces = new Map(gear?.sets.map((s) => [s.id, s.pieces]) ?? []);
  const wornSets = gear?.sets.filter((s) => s.pieces >= 2).map((s) => (s.pieces === 5 ? s.label : `${s.label} ${s.pieces}pc`)).join(" + ") || "no set";
  const hasSet = (sets: readonly string[]): boolean => sets.every((s) => (pieces.get(setIdOf(s)) ?? 0) >= piecesOf(s));
  const setOk = hasSet(pick.sets);
  const echoOk = gear?.main?.id === echoIdOf(pick.mainEcho);
  const mains = gear ? otherMains(pick.mainstat, gear.stats) : "";
  const missing = gear && gear.stats.length < 5 ? `${gear.stats.length} of 5 echoes on` : "";
  // what the build also lists fits it too: said, not marked as wrong
  const also = (fits: boolean): string => (fits ? ", which fits too" : "");
  return [
    {
      id: "weapon",
      label: "Weapon",
      value: pick.weapon,
      worn: account ? (sameWeaponName(account.weapon, pick.weapon) ? { ok: true, text: "" } : { ok: false, text: `${account.weapon} R${account.refinement}` }) : null,
    },
    { id: "set", label: "Set", value: pick.sets.map((s) => s.replace(/ 5pc$/, "")).join(" + "), worn: gear ? { ok: setOk, text: setOk ? "" : wornSets + also(l.echoes.some((e) => hasSet(e.sets))) } : account ? { ok: false, text: "no echoes on" } : null },
    {
      id: "echo",
      label: "Main echo",
      value: pick.mainEcho,
      worn: gear ? { ok: echoOk, text: echoOk ? "" : (gear.main?.label ?? "none") + also(l.echoes.some((e) => echoIdOf(e.main) === gear.main?.id && hasSet(e.sets))) } : null,
    },
    { id: "mains", label: "Main stats by cost", value: shortMains(pick.mainstat), worn: gear ? { ok: !mains && !missing, text: mains || missing } : null },
    {
      id: "subs",
      label: "Substats",
      value: top.map(substatName).join(", "),
      // no tick: how many lines are enough is Echo Lab's question
      worn: gear ? { ok: false, text: `on ${countWords(top.map((s) => account!.lines[statKey(s)] ?? 0))} echoes` } : null,
    },
  ];
}

const countWords = (counts: number[]): string => `${counts.slice(0, -1).join(", ")} and ${counts.at(-1)}`;

/** How many of the worn echoes carry each substat. */
export function substatLines(echoes: ReadonlyArray<Record<string, any> | null | undefined>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of echoes) for (const n of [1, 2, 3, 4, 5]) if (e?.[`echoSubStatsType${n}`] && e[`echoSubStatsValue${n}`]) out[e[`echoSubStatsType${n}`]] = (out[e[`echoSubStatsType${n}`]] ?? 0) + 1;
  return out;
}

/** The Energy Regen a build needs in the team it was picked in, on the resonator screen in percent; null when the
 *  Liberation costs no energy or the run named no need. The kit's own floor (Mornye's 260%) counts where it is higher. */
export function energyNeed(l: Pick<KitLoadout, "pick" | "erRolls" | "minEr">): number | null {
  if (!l.erRolls.length || l.pick?.erNeed == null) return null;
  return Math.max(100, l.pick.erNeed, l.minEr ?? 0);
}

/** "Anna (Rupture), support build" on a switch that already stands under Anna's name: "Rupture, support" */
export function shortTitle(title: string, name: string): string {
  const rest = title
    .replace(name, "")
    .replace(/^\s*\(([^)]*)\)/, "$1")
    .replace(/^[\s,]+/, "")
    .replace(/ build\b/, "");
  return rest ? rest[0]!.toUpperCase() + rest.slice(1) : title;
}

/** The game version that was live on a day (YYYY-MM-DD), from the banners Kuro announced: the latest start at or before
 *  its end; null when none carries a version. */
export function versionOn(day: string, banners: ReadonlyArray<{ version: string | null; startMs: number }>): string | null {
  const end = Date.parse(`${day}T23:59:59Z`);
  const live = banners.filter((b) => b.version && b.startMs <= end).sort((a, b) => b.startMs - a.startMs);
  return live[0]?.version ?? null;
}
