// Wuthering Tools+ — the gear a resonator wears, found on wuwa_calc's own lists (batch 36). The engine takes echoes as
// places on each loadout's lists (a set with its main echo, a main-stat build) beside the substat rolls; left to itself
// it picks the best of each. "On your echoes" means the ones worn, so this module turns the worn gear into picks:
//
//   wornPicks(lists, gears, base)  one pick per member: the worn set, main echo and main stats where the engine lists
//                                  them, the nearest it lists where not, and by name what was not on the list (`off`)
//   wornGear.ts `wornGearOf`       the stores' plain data → the gear per resonator (`RileyAccount.gear`)
//   rileyRun.ts `gearListsOf`      a team's lists; `runWorn` = lists + picks + one untraced run
//   rileyClient().wornRun          the same from the page: { total, seconds, bySlot, members, picks, off }
//
// Weapon, sequence, Matrix Buff and spread stay as `base` has them (the solve at the account). Pure plain data, no
// engine and none of this app's tables: it runs in the solver worker, on the CLI and in tests.
import { echoIdOf, LAYOUT_COSTS, mainStatSlots, piecesOf, setIdOf } from "./gearNames";
import type { RileyPick } from "./rileyRun";

/** One resonator's worn echoes, as `wornGearOf` reads them. */
export interface WornGear {
  /** echoes in the five slots */
  echoes: number;
  /** each set worn: `setIdOf` its label, the label and the pieces */
  sets: Array<{ id: string; label: string; pieces: number }>;
  /** the echo in the main slot */
  main: { id: string; label: string } | null;
  /** each echo's cost and main stat (`statsTable` keys), highest cost first */
  stats: Array<[cost: number, stat: string]>;
  /** none of the echoes carries a substat the engine reads (a fresh one, or an import without them): the run wears its
   *  standard substats instead */
  noSubstats?: true;
}

/** What the engine lets one member of one team wear, by its own names. `at`: the place on the loadout's list. */
export interface GearLists {
  echoes: Array<{ at: number; sets: string[]; mainEcho: string }>;
  mainStats: string[];
}

/** One worn thing the engine has no entry for, and what the run counted in its place. */
export interface WornOff {
  what: "echoes" | "set" | "mainEcho" | "mainStats" | "substats";
  worn: string;
  counted: string;
}

export interface WornPick {
  pick: RileyPick;
  /** empty: the run wears what the player wears */
  off: WornOff[];
}

const setText = (label: string, pieces: number): string => (pieces === 5 ? label : `${label} ${pieces}pc`);
const listedSets = (e: GearLists["echoes"][number]): string => e.sets.map((s) => setText(s.replace(/\s*\d+\s*pc$/i, ""), piecesOf(s))).join(" + ");
const wornSets = (g: WornGear): string => g.sets.map((s) => setText(s.label, s.pieces)).join(" + ") || "no set";

const STAT_LABEL: Record<string, string> = { CritRate: "Crit Rate", CritDMG: "Crit DMG", EnergyRegen: "Energy Regen", HealingBonus: "Healing Bonus", ATK: "ATK%", HP: "HP%", DEF: "DEF%" };
const statText = (stats: Array<[number, string]>): string => {
  const count = new Map<string, number>();
  for (const [cost, stat] of stats) {
    const text = `${STAT_LABEL[stat] ?? `${stat} DMG`} on a ${cost}-cost`;
    count.set(text, (count.get(text) ?? 0) + 1);
  }
  return [...count].map(([text, n]) => (n > 1 ? `${n} × ${text}` : text)).join(" and ");
};

/** `a` without the entries of `b` (each entry of `b` takes one away). */
function without(a: ReadonlyArray<[number, string]>, b: ReadonlyArray<[number, string]>): Array<[number, string]> {
  const left = b.map(String);
  return a.filter((x) => {
    const i = left.indexOf(String(x));
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
}

const costed = (label: string): Array<[number, string]> => {
  const read = mainStatSlots(label);
  return read ? read.slots.map((stat, i) => [LAYOUT_COSTS[read.layout][i]!, stat]) : [];
};

/** The first of the best by `score`, the solver's own pick (`base`) where it is among them. */
function nearest<T>(list: readonly T[], isBase: (x: T) => boolean, score: (x: T) => number): T | undefined {
  const top = Math.max(...list.map(score));
  const best = list.filter((x) => score(x) === top);
  return best.find(isBase) ?? best[0];
}

/** One member's pick on the gear worn. `gear` null: they wear no echoes, and the solver's own pick stands in. */
export function wornPick(lists: GearLists, gear: WornGear | null, base: RileyPick): WornPick {
  const own = lists.echoes.find((e) => e.at === base.echo);
  if (!gear?.echoes) return { pick: base, off: [{ what: "echoes", worn: "no echoes", counted: own ? listedSets(own) : "a standard set" }] };
  const off: WornOff[] = [];

  const worn = new Map(gear.sets.map((s) => [s.id, s.pieces]));
  const matched = (e: GearLists["echoes"][number]): number => e.sets.reduce((n, s) => n + Math.min(worn.get(setIdOf(s)) ?? 0, piecesOf(s)), 0);
  const whole = (e: GearLists["echoes"][number]): boolean => e.sets.every((s) => (worn.get(setIdOf(s)) ?? 0) >= piecesOf(s));
  const main = (e: GearLists["echoes"][number]): boolean => echoIdOf(e.mainEcho) === gear.main?.id;
  const echo = nearest(lists.echoes, (e) => e.at === base.echo, (e) => (whole(e) ? 100 : 0) + matched(e) * 2 + (main(e) ? 1 : 0));
  if (echo && !whole(echo)) off.push({ what: "set", worn: wornSets(gear), counted: listedSets(echo) });
  if (echo && !main(echo)) off.push({ what: "mainEcho", worn: gear.main ? `${gear.main.label} as main echo` : "an empty main slot", counted: `${echo.mainEcho} as main echo` });

  const builds = lists.mainStats.map((label, at) => ({ at, stats: costed(label) }));
  const build = nearest(builds, (b) => b.at === base.mainstat, (b) => -without(b.stats, gear.stats).length);
  if (build) {
    const counted = without(build.stats, gear.stats);
    const missing = without(gear.stats, build.stats);
    if (counted.length || missing.length)
      off.push({ what: "mainStats", worn: missing.length ? statText(missing) : `${gear.echoes} of 5 echoes`, counted: counted.length ? statText(counted) : "5 echoes" });
  }
  if (gear.noSubstats) off.push({ what: "substats", worn: "no substats", counted: "standard substats" });
  return { pick: { ...base, echo: echo?.at ?? base.echo, mainstat: build?.at ?? base.mainstat }, off };
}

/** A team's picks on the gear worn, slot by slot. `gears`: by member, null for one who wears no echoes. */
export function wornPicks(lists: readonly GearLists[], gears: ReadonlyArray<WornGear | null>, base: readonly RileyPick[]): { picks: RileyPick[]; off: WornOff[][] } {
  const all = lists.map((l, i) => wornPick(l, gears[i] ?? null, base[i]!));
  return { picks: all.map((w) => w.pick), off: all.map((w) => w.off) };
}

const and = (items: string[]): string => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : (items[0] ?? ""));

/** The quiet line under a figure for one member whose gear is not all on the engine's lists; "" where it is.
 *  "Counted with Forbidden Bastion as main echo: wuwa_calc has no Suisui build with Thousand-Puppet Pavilion as main echo." */
export function wornOffText(name: string, off: readonly WornOff[] | undefined): string {
  if (!off?.length) return "";
  const none = off.find((o) => o.what === "echoes");
  if (none) return `${name} wears no echoes: counted with ${none.counted} and standard substats.`;
  const lists = off.filter((o) => o.what !== "substats");
  return [
    lists.length ? `Counted with ${and(lists.map((o) => o.counted))}: wuwa_calc has no ${name} build with ${and(lists.map((o) => o.worn))}.` : "",
    lists.length < off.length ? `No substats on the echoes ${name} wears: counted with standard substats.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
