// Wuthering Tools+ — /wastes: which of the player's own teams suit one half of a stage (batch 31, journeys-07). Pure.
//
// All the game's data says about a half is which enemies it lists and their attribute: no HP, no resistances, no count.
// What an attribute means is known from elsewhere: an enemy resists its own attribute most. The app's enemy list
// (src/enemies, 10 % to all and 40 % to its own) holds every enemy both captured seasons name, and all of them agree,
// the Physical ones aside, which resist nothing more than the rest (halfTeams.test.ts checks each). So a team whose
// main DPS deals the attribute most listed in a half meets the most resistance there, and is left out; the rest keep
// the ranking's order. No score and no clear time: nothing here could tell one.
import { vigorPool } from "../endgame/vigorPlan";
import { byAttribute, type WastesEnemy, type WastesSeason, type WastesStage } from "./wastesData";

export interface OwnTeam {
  id: string;
  name: string;
  /** app character keys, the main DPS first */
  members: string[];
  /** the attribute the main DPS deals */
  element: string;
  /** wuwa_calc has these three, so their cue card opens; absent until it is known */
  cue?: boolean;
}

/** the six attributes an enemy resists its own of; "Physical" and an attribute the page does not know are none */
const RESISTED = new Set(["Glacio", "Fusion", "Electro", "Aero", "Spectro", "Havoc"]);

/** The attributes most listed in a half (two when they tie) that its enemies resist. */
export function resistedMost(enemies: readonly WastesEnemy[]): string[] {
  const groups = byAttribute(enemies);
  const top = groups[0]?.listed ?? 0;
  return groups.filter((g) => g.listed === top && RESISTED.has(g.attribute)).map((g) => g.attribute);
}

/** The player's teams for a half, in the order given (the ranking's), none whose main DPS deals what is listed most. */
export function teamsForHalf(teams: readonly OwnTeam[], enemies: readonly WastesEnemy[], limit = Infinity): OwnTeam[] {
  const avoid = resistedMost(enemies);
  return teams.filter((t) => !avoid.includes(t.element)).slice(0, limit);
}

export interface HalfPick {
  /** the team to bring */
  bring: OwnTeam | null;
  /** at most two others, each with a main DPS of its own */
  others: OwnTeam[];
}

/** One answer for a stage: a different team for each half with nobody in both (a resonator fights in one half only;
 *  Rover's forms are one resonator). The pair whose places in the order add up to the least, so the strongest team is
 *  spent where it costs the other half nothing. Each half named the same three teams before (batch 36). */
export function picksForHalves(teams: readonly OwnTeam[], halves: ReadonlyArray<readonly WastesEnemy[]>): HalfPick[] {
  const lists = halves.map((h) => teamsForHalf(teams, h));
  let chosen: Array<OwnTeam | null> = lists.map((l) => l[0] ?? null);
  if (lists.length === 2) {
    const [one, two] = lists as [OwnTeam[], OwnTeam[]];
    let least = Infinity;
    let pair: [OwnTeam, OwnTeam] | null = null;
    const pools = new Map(teams.map((t) => [t.id, new Set(t.members.map(vigorPool))]));
    one.forEach((a, i) => {
      if (i >= least) return;
      const j = two.findIndex((b) => b.members.every((m) => !pools.get(a.id)!.has(vigorPool(m))));
      if (j < 0 || i + j >= least) return;
      least = i + j;
      pair = [a, two[j]!];
    });
    chosen = pair ?? [one[0] ?? null, one[0] ? null : (two[0] ?? null)];
  }
  return chosen.map((bring, h) => {
    const mains = new Set(bring ? [vigorPool(bring.members[0]!)] : []);
    const others: OwnTeam[] = [];
    for (const t of lists[h]!) {
      const main = vigorPool(t.members[0]!);
      if (others.length === 2 || t === bring || mains.has(main)) continue;
      mains.add(main);
      others.push(t);
    }
    return { bring, others };
  });
}

/** The teams with `cue` set where wuwa_calc has the trio: a saved team can be one it does not list, and its cue card was
 *  a page that only said so. `keysOf` is the engine client's `teamKeysFor`. */
// eslint-disable-next-line no-unused-vars -- the parameter of a function type
export async function withCues(teams: readonly OwnTeam[], keysOf: (members: string[]) => Promise<string[]>): Promise<OwnTeam[]> {
  return Promise.all(teams.map(async (t) => ({ ...t, cue: (await keysOf(t.members)).length > 0 })));
}

/** The stage to open first: the endless one (the season's score is made there), else the last the season lists. */
export function leadStage(season: WastesSeason): WastesStage | null {
  const all = season.groups.flatMap((g) => g.stages);
  return all.find((s) => s.endless) ?? all.at(-1) ?? null;
}
