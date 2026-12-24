// Wuthering Tools+ — the stock teams /rotation's picker lists: the compositions of the bundled wuwa_calc presets, one
// per three members, as THIS account fields them. The presets name a Rover by the female key (wuwa_calc has one Rover
// per element), so a male Rover's account read every Rover team under the other gender's name, portrait and address,
// and a team opened from such a tile was not recognised as the one the player had saved (its pinned builds were not read).
// `teamPresetForAccount` puts each member under the key the account plays, as it does for the rankings, Teams › List
// Presets and the assistant (2026-11-09) — for every Rover element, also one the account has not set up yet
// (`accountKeyOf`). Pure: no Vue, no stores.
import type { TeamRotationPreset } from "../../teamRotations/presets";
import { teamLabel } from "../display/names";
import { teamPresetForAccount } from "../presets";
import { ENGINE_UPDATES, isBehind, isWuwaCalcTeam, updateDayText, type TeamOrigin } from "../syncNotice/syncNotice";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { isEdited, type StampedTeam } from "../syncNotice/teamState";

export interface PickerEntry {
  /** the composition, whoever sits where */
  id: string;
  title: string;
  subtitle: string;
  /** app character keys, the preset's slot order (its main DPS first) */
  chars: string[];
  /** a saved team only: where it came from (`originOf`) */
  origin?: "older" | "rankings" | null;
}

/** Where a saved team came from, in the row's words: "rankings" for a copy of a Team rankings team, "older" for such a
 *  copy read before the engine's last update while the sync notice is up, null for a team the player made. One the
 *  player edited is not "older": a sync leaves it alone. (Every generated name read "synced" whatever its age: batch 31,
 *  journeys-04.) */
export function originOf(team: TeamOrigin, syncDue: boolean, current?: string): "older" | "rankings" | null {
  if (!isWuwaCalcTeam(team)) return null;
  return syncDue && isBehind(team, current) && !isEdited(team as StampedTeam) ? "older" : "rankings";
}

/** How the list says that saved teams are older versions: a tag on each while they are few, one line over the list
 *  when more than half of it is behind (seven teams carried the same amber tag, which singled out none). */
export function olderShown(entries: ReadonlyArray<Pick<PickerEntry, "origin">>): { line: string; tags: boolean } {
  const older = entries.filter((e) => e.origin === "older").length;
  if (older < 2 || older * 2 <= entries.length) return { line: "", tags: older > 0 };
  const day = ENGINE_UPDATES[WUWA_CALC_COMMIT];
  return { line: `${older === entries.length ? "Your" : `${older} of your`} teams were read before Team rankings' ${day ? `update of ${updateDayText(day)}` : "last update"}. The cue cards play the newest version.`, tags: false };
}

/** One entry per stock composition, in the presets' order, titled the way every plus page names a team (the main DPS,
 *  then the others: "Electro Rover · Mornye + Lynae"). A preset without three members is left out. */
export function stockEntries(presets: ReadonlyArray<TeamRotationPreset>, characters: Record<string, any> | null | undefined): PickerEntry[] {
  const seen = new Set<string>();
  const out: PickerEntry[] = [];
  for (const stock of presets) {
    const chars = (teamPresetForAccount(stock, characters).data?.characterIds ?? []) as Array<string | null>;
    if (chars.length !== 3 || chars.some((c) => !c)) continue;
    const ids = chars as string[];
    const id = [...ids].sort().join("+");
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title: teamLabel(ids, ids[0]), subtitle: "", chars: ids });
  }
  return out;
}
