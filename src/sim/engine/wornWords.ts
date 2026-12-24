// Wuthering Tools+ — the words beside a figure "on your echoes" where the run could not wear exactly what the player
// wears (`wornPicks.ts` `off`): a quiet line per member, or one short note in a list's row. Main thread / Node.
import { sonataText } from "../echoPlan/catalog";
import { characterShortName } from "../display/names";
import { wornOffText, type WornOff } from "./wornPicks";

interface WornMember {
  appKey: string;
  off?: readonly WornOff[];
}

/** One line per member with something the engine has no build for, in the sets' names as the game writes them. */
export const wornOffLines = (members: readonly WornMember[] | undefined): Array<{ appKey: string; text: string }> =>
  (members ?? []).filter((m) => m.off?.length).map((m) => ({ appKey: m.appKey, text: sonataText(wornOffText(characterShortName(m.appKey), m.off)) }));

/** The same for a row with no room for the lines: " (nearest gear on wuwa_calc's lists for Suisui; Chisa wears none)". */
export function wornOffNote(members: readonly WornMember[] | undefined): string {
  const and = (list: string[]): string => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : (list[0] ?? ""));
  const off = (members ?? []).filter((m) => m.off?.length);
  const none = off.filter((m) => m.off!.some((o) => o.what === "echoes")).map((m) => characterShortName(m.appKey));
  const near = off.filter((m) => m.off!.some((o) => o.what !== "echoes" && o.what !== "substats")).map((m) => characterShortName(m.appKey));
  const bare = off.filter((m) => m.off!.some((o) => o.what === "substats")).map((m) => characterShortName(m.appKey));
  const parts = [
    near.length ? `nearest gear on wuwa_calc's lists for ${and(near)}` : "",
    bare.length ? `standard substats for ${and(bare)}` : "",
    none.length ? `${and(none)} ${none.length > 1 ? "wear" : "wears"} none` : "",
  ].filter(Boolean);
  return parts.length ? ` (${parts.join("; ")})` : "";
}
