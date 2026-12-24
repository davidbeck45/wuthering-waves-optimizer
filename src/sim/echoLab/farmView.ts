// Wuthering Tools+ Echo Lab — the "Farm next" tab's view model: the ranking order, the character filter, and the words
// for a farm target (Sonata, cost, main stat) and a blocked alternative. Pure, and no engine imports (the numbers all
// come from the worker's farmNext.ts), so the page can sort and filter without loading the engine.
import { ECHO_LEVEL_EXP, ECHO_MAX_LEVEL, FEED_EXP_REFUND, FEED_TUNER_REFUND, LEVELS_PER_TUNE, TUNERS_PER_TUNE } from "../../echoes/levelingCost";
import { YIELDS } from "../materials/farmTime";
import type { FarmAlternative, FarmRow, FarmTarget } from "./farmNext";
import { mainLabel, setLabel } from "./echoLabView";
import { LINE_MODEL_NOTE } from "./lineModelNote";

export const FARM_ASSUMPTIONS = [
  "Every gain is for an echo that drops with the main stat named; how often one does stands beside it and is not in the gain.",
  "A fresh echo is a 5★ copy levelled to +25: five substat lines, five different types drawn uniformly from all thirteen (the game does not publish type odds), each at Kuro's published tier odds.",
  LINE_MODEL_NOTE,
  "You keep the new echo only when it beats the one there now; the Tuners and EXP of a try are spent either way, and feeding a failed try back (75% of its EXP, 30% of its Tuners) is not counted.",
  "The build's cost layout and set bonuses stay: the farmed echo has the slot's cost, the main slot takes another copy of the main echo, and the Sonata keeps every bonus the build has.",
  "Team figures re-score the resonator's strongest team you can field, as My account does; the team engine scores damage only, so Energy Regen and healing count for nothing there.",
] as const;

export type FarmSort = "team" | "own";

/** What a try adds, as far as it is known: to the team where that is worked out, else (or by own gain) to the resonator. */
export const gainOf = (row: Pick<FarmRow, "expectedGain" | "team">, by: FarmSort = "team"): number => (by === "team" && row.team ? row.team.expectedGain : row.expectedGain);

/** Rows best first: by team gain where there is one, then the rest by own gain (ties by key, so the order never jitters). */
export function sortFarmRows<T extends Pick<FarmRow, "key" | "expectedGain" | "team">>(rows: readonly T[], by: FarmSort = "team"): T[] {
  return [...rows].sort((a, b) => {
    if (by === "team") {
      if (a.team && !b.team) return -1;
      if (!a.team && b.team) return 1;
      if (a.team && b.team) {
        const t = b.team.expectedGain - a.team.expectedGain;
        if (t) return t;
      }
    }
    return b.expectedGain - a.expectedGain || a.key.localeCompare(b.key);
  });
}

/** Under this a try adds little: the page's own line, so the page prints it. */
export const LITTLE_LEFT = 0.005;

/** The builds where no slot adds `line` or more a try, in the list's order; each stands as the row the list shows first for
 *  it, so what is said about a build is what its first card says (a team gain and an own gain are not one scale). */
export function littleLeft<T extends Pick<FarmRow, "key" | "characterId" | "expectedGain" | "team">>(rows: readonly T[], by: FarmSort = "team", line = LITTLE_LEFT): T[] {
  const more = new Set(rows.filter((r) => gainOf(r, by) >= line).map((r) => r.characterId));
  const first = new Map<string, T>();
  for (const row of sortFarmRows(rows, by)) {
    const had = first.get(row.characterId);
    if (!more.has(row.characterId) && (!had || (!(gainOf(had, by) > 0) && gainOf(row, by) > 0))) first.set(row.characterId, row);
  }
  return [...first.values()];
}

/** Waveplates to level tries until one wins, at Tacet Field yields: the Tuners and the EXP, whichever takes more claims,
 *  every failed try fed back at the game's rates. Finding the echoes to try comes on top. */
export function levellingWaveplates(tries: number): number {
  const failed = Math.max(0, tries - 1);
  const exp = ECHO_LEVEL_EXP[ECHO_MAX_LEVEL] * (1 + failed * (1 - FEED_EXP_REFUND));
  const tuners = (ECHO_MAX_LEVEL / LEVELS_PER_TUNE) * TUNERS_PER_TUNE * (1 + failed * (1 - FEED_TUNER_REFUND));
  return Math.max(exp / YIELDS.tacet.echoExp, tuners / YIELDS.tacet.tuners) * YIELDS.tacet.waveplates;
}

/** What is left on one build with little left, in one sentence: "Galbrena: the best new echo adds 0.08% a try and beats
 *  the one worn about 1 time in 17. Levelling alone, failed tries fed back, takes about 1,780 Waveplates until one does." */
export function littleLeftText(row: Pick<FarmRow, "expectedGain" | "pBeat" | "team">, name: string, by: FarmSort = "team"): string {
  const team = by === "team" ? row.team : null;
  const chance = team ? team.pGain : row.pBeat;
  if (!(gainOf(row, by) > 0) || !(chance > 0)) return `${name}: no new echo we tried adds anything.`;
  const adds = `the best new echo adds ${addsText(gainOf(row, by))} a try${team ? " to the team" : ""}`;
  const tries = 1 / chance;
  const does = team ? "lifts it" : "beats the one worn";
  if (tries < 1.5) return `${name}: ${adds} and ${does} most of the time.`;
  return `${name}: ${adds} and ${does} about 1 time in ${Math.round(tries)}. Levelling alone, failed tries fed back, takes about ${roundTo(levellingWaveplates(tries), 10).toLocaleString("en-US")} Waveplates until one does.`;
}

const addsText = (gain: number): string => (gain < 0.0001 ? "under 0.01%" : `${(gain * 100).toFixed(2)}%`);
const roundTo = (n: number, step: number): number => Math.round(n / step) * step;

/** A row with the team figure a later request worked out (the first pass leaves most slots pending). */
export function withTeamResult(row: FarmRow, extra: { team: FarmRow["team"]; teamNote: string | null } | null | undefined): FarmRow {
  if (!extra || row.team) return row;
  return { ...row, team: extra.team, teamNote: extra.teamNote, teamPending: false };
}

export const filterFarmRows = <T extends Pick<FarmRow, "characterId">>(rows: readonly T[], characterId: string): T[] =>
  characterId === "all" ? [...rows] : rows.filter((r) => r.characterId === characterId);

/** The characters the list has rows for, by name, with their row count. */
// eslint-disable-next-line no-unused-vars -- the parameters of a function type
export function farmCharacters(rows: readonly Pick<FarmRow, "characterId" | "name">[], nameOf: (id: string) => string): Array<{ id: string; name: string; count: number }> {
  const out = new Map<string, { id: string; name: string; count: number }>();
  for (const r of rows) {
    const entry = out.get(r.characterId) ?? { id: r.characterId, name: nameOf(r.characterId) || r.name, count: 0 };
    entry.count += 1;
    out.set(r.characterId, entry);
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** "Cost 3 · Spectro DMG" */
export const targetMainText = (t: Pick<FarmTarget, "cost" | "main">): string => `Cost ${t.cost} · ${mainLabel(t.main)}`;

/** Which Sonata to farm, in words. */
export function targetSetText(t: Pick<FarmTarget, "set" | "anySet" | "adds">): string {
  if (t.anySet) return "Any Sonata: this slot is not part of a set bonus";
  const name = setLabel(t.set);
  if (t.adds.length) return `${name}: ${t.adds.map(bonusPieces).join(" and ")}`;
  return name;
}

/** "Eternal Radiance 5 Set" → "completes the 5-piece" */
const bonusPieces = (bonus: string): string => {
  const m = /(\d) Set$/.exec(bonus);
  return m ? `completes the ${m[1]}-piece` : `adds ${bonus}`;
};

/** A few of the echoes to farm for the target, by name ("Diurnus Knight, Lumiscale Construct or 2 more"). */
export function speciesText(names: readonly string[], max = 3): string {
  if (!names.length) return "";
  if (names.length <= max) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
  return `${names.slice(0, max).join(", ")} or ${names.length - max} more`;
}

/** "Brant", "Brant and Zani", "Brant, Zani, Chisa and 2 more" */
export function namesText(names: readonly string[], max = 3): string {
  const rest = names.length - max;
  const said = rest > 0 ? [...names.slice(0, max), `${rest} more`] : names;
  return said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}` : (said[0] ?? "");
}

/** Why the swap rules close an alternative, in words. */
export function blockedText(a: Pick<FarmAlternative, "blocked">): string | null {
  if (a.blocked === "er") return "would cost more Energy Regen than one roll";
  if (a.blocked === "heal") return "would lower the build's Healing Bonus";
  if (a.blocked === "set") return "would break a set bonus";
  return null;
}

/** "about 3.8 tries for one that does" */
export function triesText(tries: number | null): string {
  if (tries === null) return "no try beats it";
  if (tries <= 1.005) return "every try does";
  if (tries <= 1.05) return "almost every try does";
  return `about ${tries < 10 ? tries.toFixed(1) : Math.round(tries)} tries for one that does`;
}
