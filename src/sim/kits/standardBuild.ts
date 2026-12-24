// Wuthering Tools+ — a build of a brief as a record of this app's calculator: wuwa_calc's weapon, set, main echo and
// main stats for the build, with a made-up spread of substats in the build's own order. Two uses: the level order of a
// resonator the account does not have, and the stats to aim for. Nothing here is stored. It loads the calculator, so
// the page imports it after the brief stands.
import { getCharByName } from "../../characters/characters";
import { isStatBonusBuff } from "../../characters/statBonusBuffs";
import { buildCharacterCalculationContext } from "../../calculator/buildCharacterContext";
import { BUILD_ONLY_ENEMY_CONFIG } from "../../calculator/buildOnlyStats";
import { mainEchoesData } from "../../echoes/index";
import { echoSetLabelMap } from "../../echoes/stats";
import { labSlots, withLines } from "../echoLab/core";
import { placeSpread, REFERENCE_SHAPE } from "../echoLab/benchmarkScore";
import { echoIdOf, piecesOf, setIdOf } from "../engine/gearNames";
import { weaponOptionsFor, withWeapon } from "../myRankings/rankRoster";
import { SUBSTAT_KEYS, maxRoll, medianRoll, type SubstatKey } from "../substats/substatWeights";
import { statKey } from "./glance";
import { sameWeaponName } from "./ladderChart";
import type { KitLoadout } from "./kits";

type Build = Pick<KitLoadout, "pick" | "substats">;
type Lines = Array<Array<{ key: string; value: number }>>;

/** Five echoes' substats: 5, 5, 2, 2 and 2 rolls of the build's first five, one of every other stat, as wuwa_calc's
 *  standard spread. `best`: each roll at its top tier, else at the median one. */
export function spreadOf(substats: readonly string[], best: boolean): Lines {
  const named = substats.map((s) => statKey(s) as SubstatKey).filter((k) => SUBSTAT_KEYS.includes(k)).slice(0, REFERENCE_SHAPE.length);
  const counts = new Map<SubstatKey, number>(SUBSTAT_KEYS.map((k) => [k, 1]));
  named.forEach((k, i) => counts.set(k, REFERENCE_SHAPE[i]!));
  return placeSpread(counts, best ? maxRoll : medianRoll);
}

/** The build as a character record; null where this app lacks its weapon or main echo. */
export async function standardRecord(appKey: string, l: Build): Promise<Record<string, any> | null> {
  const { pick } = l;
  if (!pick) return null;
  const weapon = (await weaponOptionsFor(appKey)).find((w) => sameWeaponName(w.name, pick.weapon));
  const species = Object.entries(mainEchoesData as Record<string, { name: string }>).find(([, e]) => echoIdOf(e.name) === echoIdOf(pick.mainEcho))?.[0];
  if (!weapon || !species) return null;
  const setKeys = pick.sets.flatMap((s) => {
    const key = Object.entries(echoSetLabelMap).find(([, label]) => setIdOf(label) === setIdOf(s))?.[0];
    return Array.from({ length: piecesOf(s) }, () => key ?? null);
  });
  const lines = spreadOf(l.substats, false);
  const slots = [...pick.mainstat].sort((a, b) => b[0] - a[0]);
  const echoes = Object.fromEntries(
    slots.map(([cost, stat], i) => [i, withLines({ type: String(cost), echo: i === 0 ? species : null, echoSet: setKeys[i] ?? null, stat: statKey(stat), echoId: null }, lines[i] ?? [])]),
  );
  const kit = (await getCharByName(appKey)) as { buffs?: Array<{ key: string }> } | null;
  const buffs = Object.fromEntries((kit?.buffs ?? []).filter((b) => isStatBonusBuff(b.key)).map((b) => [b.key, { isEnabled: true }]));
  return withWeapon({ echoes, buffs, resonanceChains: {}, rotations: [] }, weapon.key, pick.rank);
}

export interface AimStat {
  label: string;
  low: number;
  high: number;
  /** the worn build's own figure; null without one */
  have: number | null;
  percent: boolean;
}

const STATS: Record<string, { label: string; field: string; percent: boolean }> = {
  ATK: { label: "ATK", field: "totalAtk", percent: false },
  HP: { label: "HP", field: "totalHp", percent: false },
  DEF: { label: "DEF", field: "totalDef", percent: false },
  CritRate: { label: "Crit Rate", field: "critRate", percent: true },
  CritDMG: { label: "Crit DMG", field: "critDMG", percent: true },
};

/** What the resonator screen shows with five good echoes: the build's first substats among ATK, HP, DEF and Crit, from
 *  median rolls to the best ones. On the account's own weapon, set and main stats where five echoes are on, else on the
 *  build's own. Stats only: no rotation is run. */
export async function aimStats(appKey: string, l: Build, account: { characters: Record<string, any>; echoes: any[] } | null): Promise<{ own: boolean; stats: AimStat[] } | null> {
  const worn = account?.characters[appKey] ?? null;
  const slots = worn?.weapon ? labSlots(worn, account!.echoes) : [];
  const own = slots.length === 5 && slots.every((s) => s?.cost && s.record?.stat);
  const base = own ? worn : await standardRecord(appKey, l);
  if (!base) return null;
  const records = own ? slots.map((s) => s!.record) : [0, 1, 2, 3, 4].map((i) => base.echoes[i]);
  const statsOf = async (record: Record<string, any>): Promise<Record<string, number>> =>
    (await buildCharacterCalculationContext(appKey, { ...(account?.characters ?? {}), [appKey]: record }, BUILD_ONLY_ENEMY_CONFIG, account?.echoes ?? [], { alwaysEnabledOnly: true })).finalStats;
  const withSpread = (lines: Lines): Record<string, any> => ({ ...base, echoes: Object.fromEntries(records.map((r, i) => [i, { ...withLines(r!, lines[i] ?? []), echoId: null }])) });
  const [low, high, have] = await Promise.all([statsOf(withSpread(spreadOf(l.substats, false))), statsOf(withSpread(spreadOf(l.substats, true))), own ? statsOf(worn!) : null]);
  const wanted = [...new Set(l.substats.map((s) => statKey(s).replace("_FLAT", "")))].filter((k) => STATS[k]);
  const order = Object.keys(STATS).filter((k) => wanted.includes(k));
  return {
    own,
    stats: order.map((k) => {
      const { label, field, percent } = STATS[k]!;
      return { label, low: low[field] ?? 0, high: high[field] ?? 0, have: have ? (have[field] ?? 0) : null, percent };
    }),
  };
}

/** Crit Rate past 100% adds nothing, so the range ends there */
const cap = (s: AimStat, v: number): number => (s.label === "Crit Rate" ? Math.min(100, v) : v);
const show = (s: AimStat, v: number): string => (s.percent ? `${v.toFixed(0)}%` : Math.round(v).toLocaleString("en-US"));
/** "ATK 2,110 to 2,250 · Crit Rate 65 to 70%" */
export const aimText = (stats: readonly AimStat[]): string => stats.map((s) => (cap(s, s.low) === cap(s, s.high) ? `${s.label} ${show(s, cap(s, s.low))}` : `${s.label} ${show(s, cap(s, s.low)).replace("%", "")} to ${show(s, cap(s, s.high))}`)).join(" · ");
/** "2,050 · 61% · 240%" in the same order; "" without a worn build */
export const aimHave = (stats: readonly AimStat[]): string => (stats.every((s) => s.have != null) ? stats.map((s) => show(s, s.have!)).join(" · ") : "");
