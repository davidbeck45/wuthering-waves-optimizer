// Wuthering Tools+ (/energy): the words after a team's DPS in the two lists. A file of its own: the energy chips stand on
// most plus pages and need none of the set names this reads.
import type { WornOff } from "../engine/wornPicks";
import { wornOffNote } from "../engine/wornWords";
import { nameOf } from "./energyFormat";

/** What a team's DPS in a list was worked out on: "on your echoes", and who has none. "On your echoes (Buling and Sanhua
 *  wear none)" said two things at once for a team where nobody wears one (batch 36). */
export function echoBasisText(members: ReadonlyArray<{ appKey: string; off?: readonly WornOff[] }> | undefined): string {
  const bare = (members ?? []).filter((m) => m.off?.some((o) => o.what === "echoes"));
  if (bare.length && bare.length === members!.length) return "on standard builds: nobody here wears echoes";
  const names = bare.map((m) => nameOf(m.appKey));
  const who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  return `on your echoes${who ? `, a standard build for ${who}` : ""}${wornOffNote((members ?? []).filter((m) => !bare.includes(m)))}`;
}
