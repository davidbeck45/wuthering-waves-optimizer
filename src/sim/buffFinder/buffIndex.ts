// Wuthering Tools+ — the Team buffs finder's index (batch 14, 2026-12-03): every team buff the app's data holds, as
// one flat list a page can filter: who or what brings it (a resonator's kit, a weapon, a 5-piece Sonata Effect, a main
// echo), what it raises and by how much, and what it asks for (a sequence, the next resonator only, a Resonance Mode).
//
// The buffs are the calculator's own definitions (src/buffs/index.ts, the Team Buffs panel's lists): nothing is typed
// in here, so a kit Ryan adds shows up by itself. This module only reads them into a shape a player can search, and
// answers two questions about each: does it fit a given resonator (`fitOf`, on the damage mix of their brief), and
// does the account have it (`ownedOf`). Pure; no Vue, no stores.
import { stripBuffDetailsHtml } from "../../buffs/buffFilters";
import { allEchoBuffs, allWeaponTeamBuffs, buffsByCharacter } from "../../buffs/index";
import { buffMinSequence } from "../../buffs/recommendedTeamBuffs";
import { getModifierLabel } from "../../buffs/teamBuffs";
import { isHandoff } from "../teamContext/resolveTeam";

export type FinderKind = "resonator" | "weapon" | "set" | "echo";

/** What an effect raises, as the page's filter groups them. */
export type EffectGroup = "stat" | "crit" | "element" | "amplify" | "type" | "all" | "enemy" | "other";

export const EFFECT_GROUPS: Array<{ id: EffectGroup; label: string; means: string }> = [
  { id: "amplify", label: "DMG Amplify", means: "Damage Amplification: its own multiplier, the rarest kind of buff" },
  { id: "all", label: "All DMG", means: "A DMG Bonus on everything, or a multiplier on the whole hit" },
  { id: "element", label: "Element DMG", means: "A DMG Bonus for one element, or for every element" },
  { id: "type", label: "Skill type DMG", means: "A DMG Bonus for one kind of attack: Basic, Heavy, Resonance Skill, Liberation or Echo Skill" },
  { id: "crit", label: "Crit", means: "Crit Rate or Crit DMG" },
  { id: "stat", label: "ATK, HP, DEF", means: "A percent or a flat amount of ATK, HP or DEF" },
  { id: "enemy", label: "Enemy RES and DEF", means: "Lowers or ignores the enemy's resistance or defence" },
  { id: "other", label: "Other", means: "Energy Regen, Tune Break Boost and what unlocks an attack" },
];

export interface FinderEffect {
  /** the calculator's modifier key ("DMGDeepen:Basic") */
  modifier: string;
  label: string;
  group: EffectGroup;
  /** the element it is bound to; null = any */
  element: string | null;
  /** the kind of damage it is bound to, in the briefs' words ("Basic", "Heavy", "Skill", "Liberation", "Echo",
   *  "Spectro Frazzle" …); null = any */
  type: string | null;
  /** the stat a stat buff raises ("ATK", "HP", "DEF"); null otherwise */
  stat: string | null;
  /** points, not a share (ATK +200) */
  flat: boolean;
  /** the least it gives when on (one stack, refinement rank 1; 0 for a buff that only grows with a stat) and the most
   *  (every stack, rank 5, a growing buff's cap); shares as fractions (0.38 = 38 %) */
  min: number;
  max: number;
  /** grows with this stat of whoever brings it ("Energy Regen"); null = a fixed value */
  scalesWith: string | null;
  /** the stat value it starts growing from, in the stat's own unit (200 = 200 % Energy Regen); null where none */
  scalesFrom: number | null;
  /** only these characters receive it (app keys); null = whoever qualifies */
  only: string[] | null;
  /** it turns an attack on rather than raising a figure */
  unlock: boolean;
  /** how many stacks `max` counts; 1 = it does not stack */
  stacks: number;
}

export interface FinderBuff {
  id: string;
  kind: FinderKind;
  /** a resonator's app key, a weapon's key, a set's or an echo's key */
  providerKey: string;
  /** the calculator's buff key */
  key: string;
  name: string;
  /** the game's wording, tags taken out */
  text: string;
  /** the sequence node it needs; 0 = none */
  sequence: number;
  /** worded for the one resonator who comes in after the provider's Outro */
  handoff: boolean;
  /** the Resonance Mode it belongs to ("Unison"); null = any */
  mode: string | null;
  /** how many times it stacks; 0 or 1 = it does not */
  stacks: number;
  /** its value grows with the weapon's refinement rank */
  refinements: boolean;
  weaponType: string | null;
  imageUrl: string | null;
  effects: FinderEffect[];
}

/* ---- reading one modifier ---- */

const ELEMENTS = ["Glacio", "Fusion", "Electro", "Aero", "Spectro", "Havoc"] as const;
const isElement = (s: string): boolean => (ELEMENTS as readonly string[]).includes(s);

/** A DMG Amplify bound to a kind of attack, in the briefs' words for that kind. */
const AMPLIFY_TYPE: Record<string, string> = { Basic: "Basic", Heavy: "Heavy", Skill: "Skill", Liberation: "Liberation", Echo: "Echo", Coordinated: "Coordinated" };
/** A DMG Amplify bound to a Negative Status: its name as the briefs word it, and the element whose status it is. The
 *  calculator labels these "<Element> DMG Amplify", but the game's text is "<Status> DMG Amplification": it does not
 *  reach the element's other damage. */
const AMPLIFY_STATUS: Record<string, { type: string; element: string }> = {
  SpectroFrazzle: { type: "Spectro Frazzle", element: "Spectro" },
  AeroErosion: { type: "Aero Erosion", element: "Aero" },
  GlacioChafe: { type: "Glacio Chafe", element: "Glacio" },
  FusionBurst: { type: "Fusion Burst", element: "Fusion" },
  ElectroFlare: { type: "Electro Flare", element: "Electro" },
};
const TYPE_BONUS: Record<string, string> = { BasicAttackDMGBonus: "Basic", HeavyAttackDMGBonus: "Heavy", ResonanceSkillDMGBonus: "Skill", ResonanceLiberationDMGBonus: "Liberation", EchoDMGBonus: "Echo" };
const STAT_OF: Record<string, string> = { ATK: "ATK", ATK_FLAT: "ATK", HP: "HP", HP_FLAT: "HP", DEF: "DEF", DEF_FLAT: "DEF" };

type Place = Pick<FinderEffect, "label" | "group" | "element" | "type" | "stat" | "flat" | "unlock">;

/** Where a modifier key belongs. A key this table does not know lands under Other with the calculator's own label,
 *  never dropped: a new kind of buff must show up, even unsorted. */
export function placeOf(modifier: string): Place {
  const base: Place = { label: getModifierLabel(modifier), group: "other", element: null, type: null, stat: null, flat: false, unlock: false };
  if (modifier in STAT_OF) return { ...base, group: "stat", stat: STAT_OF[modifier]!, flat: modifier.endsWith("_FLAT") };
  if (modifier === "CritRate" || modifier === "CritDMG") return { ...base, group: "crit" };
  if (modifier === "CritRate:Echo" || modifier === "CritDMG:Echo") return { ...base, group: "crit", type: "Echo" };
  if (isElement(modifier)) return { ...base, group: "element", element: modifier };
  if (modifier === "AllElementAttributeBonus") return { ...base, group: "element" };
  if (modifier === "DMGDeepen") return { ...base, group: "amplify" };
  if (modifier.startsWith("DMGDeepen:")) {
    const tail = modifier.slice("DMGDeepen:".length);
    if (isElement(tail)) return { ...base, group: "amplify", element: tail };
    const status = AMPLIFY_STATUS[tail];
    if (status) return { ...base, label: `${status.type} DMG Amplify`, group: "amplify", element: status.element, type: status.type };
    if (AMPLIFY_TYPE[tail]) return { ...base, group: "amplify", type: AMPLIFY_TYPE[tail]! };
    return { ...base, group: "amplify" };
  }
  if (modifier in TYPE_BONUS) return { ...base, group: "type", type: TYPE_BONUS[modifier]! };
  // the calculator has no label for its final multiplier and prints the key
  if (modifier === "TotalDamage") return { ...base, label: "Total DMG", group: "all" };
  if (modifier === "DMGBonus" || modifier === "specialMultiplier") return { ...base, group: "all" };
  if (modifier.startsWith("ResistShred:") || modifier.startsWith("ResistIgnore:") || modifier.startsWith("DEFIgnore:")) {
    const tail = modifier.slice(modifier.indexOf(":") + 1);
    return { ...base, group: "enemy", element: isElement(tail) ? tail : null };
  }
  if (modifier === "DEFIgnore" || modifier === "DefReduction") return { ...base, group: "enemy" };
  if (modifier === "EnableAttack") return { ...base, label: "Unlocks an attack", unlock: true };
  return base;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

/** One modifier of a definition as an effect; null for one that carries nothing a player can read. */
export function effectOf(def: Record<string, any>, mod: Record<string, any>): FinderEffect | null {
  const modifier = typeof mod?.modifier === "string" ? mod.modifier : "";
  if (!modifier) return null;
  const place = placeOf(modifier);
  const only = Array.isArray(mod.specificCharacters) && mod.specificCharacters.length ? (mod.specificCharacters as string[]) : null;
  const stacks = def.hasStacks ? Math.max(1, Number(def.maxStacks) || 1) : 1;
  let min = 0;
  let max = 0;
  let scalesWith: string | null = null;
  let scalesFrom: number | null = null;
  if (place.unlock) {
    // nothing to add up
  } else if (mod.modifierByRefinement && typeof mod.modifierByRefinement === "object") {
    const ranks = Object.values(mod.modifierByRefinement as Record<string, number>).map(Number).filter(Number.isFinite);
    if (!ranks.length) return null;
    min = Math.min(...ranks);
    max = Math.max(...ranks) * stacks;
  } else if (def.inputBase) {
    // grows with a stat of whoever brings it, from nothing up to a cap (per stack where it stacks)
    scalesWith = typeof def.modifierBasedOn === "string" ? def.modifierBasedOn : "a stat";
    scalesFrom = Number.isFinite(Number(mod.minStatValue)) ? Number(mod.minStatValue) : null;
    const cap = Number(mod.maximumValue);
    const perStack = Number(mod.perStackMaximumValue);
    if (!Number.isFinite(cap) || cap <= 0) return null;
    max = Number.isFinite(perStack) && perStack > 0 ? Math.min(cap, perStack * stacks) : cap;
    min = 0;
  } else {
    const value = Number(mod.modifierValue);
    if (!Number.isFinite(value) || value === 0) return null;
    min = value;
    max = value * stacks;
  }
  return { modifier, ...place, min, max, scalesWith, scalesFrom, only, stacks: place.unlock ? 1 : stacks };
}

/** Six effects that are the six elements' DMG Bonus by the same amount are one: an All-Attribute DMG Bonus. Several
 *  kits list them one by one; six chips said what one says. */
export function mergeElements(effects: FinderEffect[]): FinderEffect[] {
  const six = effects.filter((e) => e.group === "element" && e.element != null);
  if (new Set(six.map((e) => e.element)).size !== ELEMENTS.length || six.length !== ELEMENTS.length) return effects;
  const first = six[0]!;
  const same = six.every((e) => e.min === first.min && e.max === first.max && e.stacks === first.stacks && e.scalesWith === first.scalesWith && String(e.only) === String(first.only));
  if (!same) return effects;
  const all: FinderEffect = { ...first, ...placeOf("AllElementAttributeBonus"), modifier: "AllElementAttributeBonus" };
  const out: FinderEffect[] = [];
  for (const e of effects) {
    if (!six.includes(e)) out.push(e);
    else if (e === first) out.push(all);
  }
  return out;
}

/* ---- the index ---- */

const basename = (url: string | undefined): string | null => {
  if (!url) return null;
  const file = url.split("/").pop() ?? "";
  return file.replace(/\.[a-z0-9]+$/i, "") || null;
};
const SEQUENCE_RE = /^(?:Sequence Node|S)\s?(\d+):/;
const plain = (html: unknown): string => stripBuffDetailsHtml(String(html ?? "")).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

function buffOf(kind: FinderKind, providerKey: string, def: Record<string, any>): FinderBuff | null {
  const effects = mergeElements(((def.modifiers ?? []) as Array<Record<string, any>>).map((m) => effectOf(def, m)).filter((e): e is FinderEffect => e !== null));
  // a definition with no readable effect (a marker the calculator keeps for another buff's rule) is no buff to find
  if (!effects.length) return null;
  const name = String(def.name ?? def.key);
  const text = plain(def.details);
  return {
    id: `${kind}:${providerKey}:${def.key}`,
    kind,
    providerKey,
    key: String(def.key),
    name,
    text,
    sequence: kind === "resonator" ? Number(SEQUENCE_RE.exec(name)?.[1] ?? 0) || buffMinSequence(String(def.key)) : 0,
    handoff: isHandoff(typeof def.details === "string" ? def.details : undefined),
    mode: typeof def.stance === "string" && def.stance ? def.stance : null,
    stacks: def.hasStacks ? Math.max(0, Number(def.maxStacks) || 0) : 0,
    refinements: effects.length > 0 && ((def.modifiers ?? []) as Array<Record<string, any>>).some((m) => m?.modifierByRefinement),
    weaponType: typeof def.weaponType === "string" ? def.weaponType : null,
    imageUrl: typeof def.imageUrl === "string" ? def.imageUrl : null,
    effects,
  };
}

export interface IndexOptions {
  /** which character keys the app lists (released only); a kit outside it is left out */
  inRoster?: (key: string) => boolean;
  /** a Rover's other gender, for keeping one of the two (rileyNames.ts `roverTwinOf`) */
  twinOf?: (key: string) => string | null;
}

/**
 * Every team buff, resonators first. A Rover's two genders hold the same kit: one is kept, the female key (what every
 * generated table names; the page shows the account's own gender through `accountKeyOf`).
 */
export function buildBuffIndex(opts: IndexOptions = {}): FinderBuff[] {
  const out: FinderBuff[] = [];
  const kits = buffsByCharacter as Record<string, Array<Record<string, any>>>;
  const keys = Object.keys(kits);
  const dropped = new Set<string>();
  if (opts.twinOf)
    for (const k of keys) {
      const twin = opts.twinOf(k);
      // of a pair keep the one whose key reads "female"; a pair where neither does keeps the first listed
      if (twin && keys.includes(twin) && !dropped.has(twin) && !/female/i.test(k)) dropped.add(k);
    }
  for (const key of keys) {
    if (dropped.has(key)) continue;
    if (opts.inRoster && !opts.inRoster(key)) continue;
    for (const def of kits[key] ?? []) {
      const b = buffOf("resonator", key, def);
      if (b) out.push(b);
    }
  }
  for (const def of allWeaponTeamBuffs as Array<Record<string, any>>) {
    const b = buffOf("weapon", basename(def.imageUrl) ?? String(def.key), def);
    if (b) out.push(b);
  }
  for (const def of allEchoBuffs as Array<Record<string, any>>) {
    const url = String(def.imageUrl ?? "");
    // a Sonata Effect's picture is named by its set key, and one set can hold two buffs (two definition keys); a main
    // echo's definition key is the echo's own key, whatever host or spelling its picture has
    const isSet = url.includes("/echoes/sets/");
    const b = buffOf(isSet ? "set" : "echo", isSet ? basename(url) ?? String(def.key) : String(def.key), def);
    if (b) out.push(b);
  }
  return out;
}

/* ---- does it fit a resonator ---- */

/** Whose damage a buff is held against: their element and where their own damage comes from (a brief's `mix`). */
export interface DamageProfile {
  /** app key */
  key: string;
  element: string | null;
  /** share of their damage by kind, 0 to 1 ("Liberation" → 0.63); null = not known (the briefs did not load) */
  types: Map<string, number> | null;
  /** share of their damage by the stat it scales on ("ATK" → 1); null = not known */
  scaling: Map<string, number> | null;
}

export function profileOf(key: string, element: string | null, mix: { types: Array<[string, number]>; scaling: Array<[string, number]> } | null | undefined): DamageProfile {
  const shares = (rows: Array<[string, number]> | undefined): Map<string, number> | null => (rows?.length ? new Map(rows.map(([k, pct]) => [k, pct / 100])) : null);
  return { key, element, types: shares(mix?.types), scaling: shares(mix?.scaling) };
}

/** The share of a resonator's damage one effect reaches, 0 to 1; null = it reaches some, how much is not known. */
export function coverageOf(effect: FinderEffect, who: DamageProfile): number | null {
  if (effect.only && !effect.only.some((k) => k.toLowerCase() === who.key.toLowerCase())) return 0;
  if (effect.unlock) return 0;
  // an element the brief does not name cannot be ruled out: unknown, not zero
  const elementOk = effect.element == null ? true : who.element == null ? null : effect.element === who.element;
  if (elementOk === false) return 0;
  const typed = (type: string | null): number | null => (type == null ? 1 : who.types == null ? null : who.types.get(type) ?? 0);
  let share: number | null;
  switch (effect.group) {
    case "stat":
      share = effect.stat == null ? 0 : who.scaling == null ? null : who.scaling.get(effect.stat) ?? 0;
      break;
    case "crit":
    case "amplify":
    case "type":
      share = typed(effect.type);
      break;
    case "element":
    case "all":
    case "enemy":
      share = 1;
      break;
    default:
      // Energy Regen and Tune Break Boost are not a share of anyone's damage: found by their own filter
      share = 0;
  }
  if (share === 0) return 0;
  return elementOk == null || share == null ? null : share;
}

export interface Fit {
  /** the widest share of their damage any one effect reaches; null = it fits, the share is not known */
  coverage: number | null;
  /** the effect that reaches it */
  effect: FinderEffect;
}

/** How a buff fits a resonator: null when no effect of it reaches their damage. Their own kit's buffs never fit
 *  them: a team buff is listed for what it gives a teammate. */
export function fitOf(buff: FinderBuff, who: DamageProfile, sameKit: (a: string, b: string) => boolean = (a, b) => a === b): Fit | null {
  if (buff.kind === "resonator" && sameKit(buff.providerKey, who.key)) return null;
  let best: Fit | null = null;
  for (const effect of buff.effects) {
    const c = coverageOf(effect, who);
    if (c === 0) continue;
    // a known share beats an unknown one only when it is the whole; otherwise unknown stays "at least some"
    if (!best) best = { coverage: c, effect };
    else if (c != null && (best.coverage == null ? c >= 1 : c > best.coverage)) best = { coverage: c, effect };
  }
  return best;
}

/* ---- does the account have it ---- */

export interface AccountHas {
  /** per character key the account plays: their sequence and the weapon they hold */
  characters: Map<string, { sequence: number; weapon: string | null; refinement: number }>;
  /** echoes in the inventory per set key, and per echo key */
  sets: Map<string, number>;
  echoes: Map<string, number>;
}

export type OwnedState = "have" | "short" | "none";

export interface Owned {
  state: OwnedState;
  /** "S2, needs S6" / "Chisa holds it at R1" / "3 of 5 pieces" — said beside the badge */
  note: string;
}

const compact = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function ownedOf(buff: FinderBuff, has: AccountHas, names: { character: (key: string) => string } = { character: (k) => k }): Owned {
  if (buff.kind === "resonator") {
    const mine = has.characters.get(buff.providerKey);
    if (!mine) return { state: "none", note: "not on your account" };
    if (buff.sequence > mine.sequence) return { state: "short", note: `yours is S${mine.sequence}, this needs S${buff.sequence}` };
    return { state: "have", note: buff.sequence ? `yours is S${mine.sequence}` : "on your account" };
  }
  if (buff.kind === "weapon") {
    // a Rover is in the map under both genders' keys with one record: one holder, not two
    const seen = new Set<unknown>();
    const holders = [...has.characters].filter(([, c]) => c.weapon && (c.weapon === buff.providerKey || compact(c.weapon) === compact(buff.providerKey)) && !seen.has(c) && seen.add(c));
    if (!holders.length) return { state: "none", note: "nobody on your account holds it" };
    const [key, c] = holders.sort((a, b) => b[1].refinement - a[1].refinement)[0]!;
    return { state: "have", note: `${names.character(key)} holds it at R${c.refinement}${holders.length > 1 ? `, and ${holders.length - 1} more` : ""}` };
  }
  if (buff.kind === "set") {
    const n = has.sets.get(buff.providerKey) ?? 0;
    if (n >= 5) return { state: "have", note: `${n} pieces in your inventory` };
    return n > 0 ? { state: "short", note: `${n} of the 5 pieces it needs` } : { state: "none", note: "no piece in your inventory" };
  }
  const n = has.echoes.get(buff.providerKey) ?? [...has.echoes].find(([k]) => compact(k) === compact(buff.providerKey))?.[1] ?? 0;
  return n > 0 ? { state: "have", note: n > 1 ? `${n} in your inventory` : "in your inventory" } : { state: "none", note: "not in your inventory" };
}

/* ---- filtering and wording ---- */

export interface FinderFilter {
  group: EffectGroup | null;
  element: string | null;
  kind: FinderKind | null;
  query: string;
}

/** A buff passes a group when one effect is of it, an element when one effect is bound to it or to none within the
 *  groups an element can mean something in (an ATK buff is not "a Fusion buff"). */
export function matches(buff: FinderBuff, filter: FinderFilter, providerName: string): boolean {
  if (filter.kind && buff.kind !== filter.kind) return false;
  if (filter.group && !buff.effects.some((e) => e.group === filter.group)) return false;
  if (filter.element && !buff.effects.some((e) => e.element === filter.element || (e.element == null && e.modifier === "AllElementAttributeBonus"))) return false;
  const q = filter.query.trim().toLowerCase();
  if (!q) return true;
  return [providerName, buff.name, buff.text, ...buff.effects.map((e) => e.label)].some((s) => s.toLowerCase().includes(q));
}

const pct = (x: number): string => {
  const v = x * 100;
  // 12.5 % stays 12.5 %; 38.00000001 reads 38
  const r = Math.round(v * 10) / 10;
  return `${Number.isInteger(r) ? r : r.toFixed(1)} %`;
};

/** Past this many stacks a buff is a meter that fills, not a count a player keeps: "up to +35 %", not "+0.5 to 35 %". */
const METER_STACKS = 5;

/** "+38 % Basic Attack DMG Amplify" · "+10 to 20 % ATK" · "up to +12.5 % Crit Rate" · "+200 ATK" · "Unlocks an attack". */
export function effectText(e: FinderEffect): string {
  if (e.unlock) return e.label;
  const amount = (x: number): string => (e.flat ? String(Math.round(x)) : pct(x));
  const label = e.flat ? e.label.replace(/ \(Flat\)$/, "") : e.label;
  if (e.scalesWith || e.stacks > METER_STACKS) return `up to +${amount(e.max)} ${label}`;
  if (e.max > e.min) return `+${e.flat ? Math.round(e.min) : pct(e.min).replace(" %", "")} to ${amount(e.max)} ${label}`;
  return `+${amount(e.max)} ${label}`;
}

/** What the spread in a figure is: stacks, refinement rank, or the stat it grows with. Null for a fixed value. */
export function rangeNote(buff: FinderBuff, e: FinderEffect): string | null {
  if (e.scalesWith) return `grows with their ${e.scalesWith}${e.scalesFrom ? ` past ${e.scalesFrom}${e.scalesWith === "Energy Regen" || /crit/i.test(e.scalesWith) ? " %" : ""}` : ""}`;
  const parts: string[] = [];
  if (buff.refinements) parts.push("refinement rank 1 to 5");
  if (e.stacks > METER_STACKS) parts.push(`builds over ${e.stacks} stacks`);
  else if (e.stacks > 1) parts.push(`${e.stacks} stacks`);
  return e.max > e.min && parts.length ? parts.join(", ") : null;
}

/** "about 63 % of her damage" in neutral words: "reaches about 63 % of Aemeath's damage (Liberation)". */
export function fitText(fit: Fit, name: string): string {
  const what = fit.effect.type ?? fit.effect.stat ?? (fit.effect.element ? `${fit.effect.element}` : null);
  if (fit.coverage == null) return `reaches ${name}'s damage${what ? ` (${what})` : ""}; how much is in their brief`;
  if (fit.coverage >= 0.995) return `reaches all of ${name}'s damage`;
  const p = Math.round(fit.coverage * 100);
  return `reaches about ${p < 1 ? "under 1" : p} % of ${name}'s damage${what ? ` (${what})` : ""}`;
}

/** A figure to order a list by, never shown: the buff's biggest share where no resonator is chosen; with one, every
 *  share weighed by how much of their damage it reaches (a +25 % Heavy Attack Amplify on someone who is 96 % Heavy
 *  outranks a +20 % Amplify on a Skill they barely use). Shares of different kinds are not one multiplier, so this
 *  is an order, not a damage estimate. A reach that is not known counts as half. */
export function worthOf(buff: FinderBuff, who: DamageProfile | null): number {
  const shares = buff.effects.filter((e) => !e.flat && !e.unlock);
  if (!who) return Math.max(...shares.map((e) => e.max), 0);
  return shares.reduce((sum, e) => sum + (coverageOf(e, who) ?? 0.5) * e.max, 0);
}

/** The order within a list: what the account has first, then the bigger worth (`worthOf`), then by name: stable, so a
 *  filter change never shuffles ties. */
export function sortBuffs<T extends { buff: FinderBuff; owned: Owned; worth: number; provider: string }>(rows: T[]): T[] {
  const rank: Record<OwnedState, number> = { have: 0, short: 1, none: 2 };
  return [...rows].sort(
    (a, b) => rank[a.owned.state] - rank[b.owned.state] || b.worth - a.worth || a.provider.localeCompare(b.provider) || a.buff.name.localeCompare(b.buff.name),
  );
}
