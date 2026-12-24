// Wuthering Tools+ — Riley31415/wuwa_calc resonator names ⇄ this app's character keys. Without dependencies on purpose
// (account/sequence.ts has none either): `presets/` and `account/` need `rileyNameOf` on every page, the cast mapper
// (castMapper.ts) only on /rankings.
import { sequenceOf } from "../account/sequence";

/** Riley's resonator name -> app character key, where the two differ */
export const ALIAS: Record<string, string> = {
  Xuanling: "YangyangXuanling",
  "Electro Rover": "Roverelectrofemale",
  "Aero Rover": "RoverAeroFemale",
  "Spectro Rover": "RoverSpectroFemale",
  "Havoc Rover": "RoverHavocFemale",
  "Luuk Herssen": "LuukHerssen",
  "Xiangli Yao": "XiangliYao",
};
export const appKeyOf = (name: string): string => ALIAS[name] ?? name.replace(/ /g, "");
/** app character key -> Riley's resonator name (ALIAS inverted; both Rover genders are his one form) */
const RILEY_NAME: Record<string, string> = Object.fromEntries(Object.entries(ALIAS).map(([riley, app]) => [app, riley]));
for (const [riley, app] of Object.entries(ALIAS)) if (/female$/i.test(app)) RILEY_NAME[app.replace(/(f)emale$/i, (_, f) => (f === "F" ? "Male" : "male"))] = riley;
export const rileyNameOf = (appKey: string): string => RILEY_NAME[appKey] ?? appKey;

/** A Rover form's key in the other gender ("RoverAeroFemale" ⇄ "RoverAeroMale", "Roverelectrofemale" ⇄
 *  "Roverelectromale"); null for everyone else. The two are one kit: Riley has one Rover per element. */
const ROVER_TWIN: Record<string, string> = {};
for (const app of Object.values(ALIAS)) {
  if (!/female$/i.test(app)) continue;
  const male = app.replace(/(f)emale$/i, (_, f) => (f === "F" ? "Male" : "male"));
  ROVER_TWIN[app] = male;
  ROVER_TWIN[male] = app;
}
export const roverTwinOf = (appKey: string): string | null => ROVER_TWIN[appKey] ?? null;

/** Whether two app keys are one kit: the same character, or a Rover's two genders of one element. */
export const sameKit = (a: string, b: string): boolean => a === b || rileyNameOf(a) === rileyNameOf(b);

/**
 * The key this account plays a character under. Everything generated from wuwa_calc (the loops, the stock teams) names
 * a Rover by the female key, and an account holds one form: `key` comes back as it is unless the account has only the
 * other gender's record. With both records there it is the one that counts for more (`countsMore`), and of two alike the
 * one wuwa_calc's data names, whichever of the two was asked for. Anyone but a Rover: `key`.
 * One rule for every reader that asks "does this account have that character" of a generated key (2026-11-08 hunt,
 * numbers 4: a male Rover read 0 wuwa_calc loops and 0 stock teams where the female form read 3 to 6), and for what
 * wuwa_calc is told of the account (`standsForKit`). A saved team keeps the form it names where that one is set up
 * (buildTeam/teamForAccount.ts `ownKeyOf`).
 */
export function accountKeyOf(key: string, characters: Record<string, any> | null | undefined): string {
  const twin = roverTwinOf(key);
  if (!twin || !characters) return key;
  const own = characters[key];
  const other = characters[twin];
  // An element the account holds in neither gender takes the gender of the Rover it does play (`roverGenderOf`): Rover
  // is one resonator who changes element, so a male Aero Rover's account reads the Electro and Spectro Rover of a stock
  // team as the male ones, on /rotation's picker and wherever a team is listed for someone who does not own all of it
  // (2026-11-16)
  if (!own && !other) {
    const gender = roverGenderOf(characters);
    return gender && (gender === "male") !== isMaleForm(key) ? twin : key;
  }
  if (!other) return key;
  if (!own) return twin;
  if (countsMore(other, own)) return twin;
  return countsMore(own, other) ? key : appKeyOf(rileyNameOf(key));
}

/**
 * Of a Rover's two records: the one that is set up (a weapon), then the one with more sequences, then the one that wears
 * more echoes. The last decides wherever both were filled in truthfully, for a player's Rover has one sequence: the form
 * without an echo counted there (225,469 DPS for a team of 221,864, "yours: no echoes on" in the brief).
 */
export function countsMore(a: Record<string, any>, b: Record<string, any>): boolean {
  if (Boolean(a.weapon) !== Boolean(b.weapon)) return Boolean(a.weapon);
  const at = (c: Record<string, any>): number => (typeof c.sequence === "number" ? c.sequence : sequenceOf(c)); // an AccountCharacter has it read
  return (at(a) - at(b) || wornCount(a) - wornCount(b)) > 0;
}

/** Echoes worn: a record of the store keeps five slots, an AccountCharacter the ids of the build the calculator runs. */
const wornCount = (c: Record<string, any>): number =>
  Object.values((c.build?.echoes ?? c.echoes ?? {}) as Record<string, any>).filter((slot) => (typeof slot === "string" ? slot : slot?.echoId || slot?.echo)).length;

/**
 * Whether this record is the one its resonator's figures are worked out on. wuwa_calc has one Rover per element, and the
 * account is told it by that one name (sequence and weapon, substats, sets): with both forms held, whichever the store
 * lists last used to win, so opening the other form once in the calculator, without a weapon, gave every team of that
 * Rover other figures (batch 36: 1,995,772 to 2,032,254, "S6R1" with a sword nobody holds).
 */
export const standsForKit = (key: string, characters: Record<string, any> | null | undefined): boolean =>
  !roverTwinOf(key) || accountKeyOf(appKeyOf(rileyNameOf(key)), characters) === key;

function isMaleForm(key: string): boolean {
  return /male$/i.test(key) && !/female$/i.test(key);
}

/**
 * The gender an account plays Rover in, read off the Rover forms it holds: "male" when every form it has set up (a
 * weapon; any record when none carries one) is male, "female" when every one is female. null when it holds no Rover,
 * or holds both genders across elements.
 */
export function roverGenderOf(characters: Record<string, any> | null | undefined): "male" | "female" | null {
  if (!characters) return null;
  const held = Object.keys(ROVER_TWIN).filter((key) => characters[key]);
  if (!held.length) return null;
  const setUp = held.filter((key) => characters[key]?.weapon);
  const forms = setUp.length ? setUp : held;
  if (forms.every(isMaleForm)) return "male";
  return forms.some(isMaleForm) ? null : "female";
}

/** His `Rarity` (engine/def/stats.ts since his c37c7f4, engine/stats.ts before; `Tier` until his e7a10a9) is a `const enum`, erased at build, so the page reads its
 *  numbers: Limited 0, FreeS6 1 (a 4★ or Rover form: everyone's, S6), FreeS2 2 (a free standard 5★ run from S2),
 *  FreeS0 3. Until Nov 2026 the everyone's-at-S6 kind was `Free` = 2. rileyNames.test.ts reads the order off his source. */
export const RARITY = { Limited: 0, FreeS6: 1, FreeS2: 2, FreeS0: 3 } as const;
