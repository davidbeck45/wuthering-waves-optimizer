// Wuthering Tools+ Echo Lab — "Farm next", by place: the rows of the list gathered under the Tacet Fields and Nightmare
// Nests that drop their Sonatas. No score of its own: a place stands where its best row stands in the list. Pure.
import { placesOf, type EchoPlace } from "./echoSources";
import type { FarmRow } from "./farmNext";
import { gainOf, type FarmSort } from "./farmView";

type PlaceRow = Pick<FarmRow, "key" | "characterId" | "expectedGain" | "team"> & { target: Pick<FarmRow["target"], "cost" | "main" | "set" | "anySet"> };

export interface FarmPlace<T extends PlaceRow = FarmRow> {
  place: EchoPlace;
  /** the row that puts the place where it stands */
  best: T;
  /** every row the place serves */
  slots: number;
  /** the place's Sonatas that somebody gains from, the best row's first, with the resonators who do, best first */
  sets: Array<{ set: string; characterIds: string[] }>;
}

/** The places worth a visit for `rows`, which come in the page's order. Left out: Cost 4 echoes (they come from their
 *  boss), slots any Sonata fills, and rows with nothing to gain. */
export function placesFor<T extends PlaceRow>(rows: readonly T[], by: FarmSort = "team"): FarmPlace<T>[] {
  const out = new Map<EchoPlace, FarmPlace<T>>();
  for (const row of rows) {
    const { set, anySet, cost } = row.target;
    if (!set || anySet || cost === 4 || !(gainOf(row, by) > 0)) continue;
    for (const place of placesOf(set)) {
      const entry = out.get(place) ?? { place, best: row, slots: 0, sets: [] };
      out.set(place, entry);
      entry.slots += 1;
      const of = entry.sets.find((s) => s.set === set);
      if (!of) entry.sets.push({ set, characterIds: [row.characterId] });
      else if (!of.characterIds.includes(row.characterId)) of.characterIds.push(row.characterId);
    }
  }
  return [...out.values()];
}
