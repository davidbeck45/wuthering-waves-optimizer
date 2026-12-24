// Wuthering Tools+: the one sentence under Team rankings' title at My account: which teams, at whose build, on which
// substats. Why another page reads another figure is behind "How to read" (display/numberBasis.ts rankingsMineNote).
import { spreadOf } from "../display/numberBasis";

/** `wearers`: how many resonators wear echoes. With none, "my substats" has nobody to speak for and every row runs the
 *  standard ones (batch 36, newcomer-02). */
export function mineIntro(mode: string | null | undefined, ownedOnly: boolean, wearers = 1): string {
  const s = spreadOf(mode);
  const substats = !wearers && s !== "high" ? "with standard substats: nobody wears echoes yet" : s === "mine" ? "with your own substats on the best set" : `with ${s === "high" ? "high-investment" : "standard"} substats instead of yours`;
  return `${ownedOnly ? "The teams you can field" : "Every team"}, at your own sequences and weapons, ${substats}.`;
}

/** The same in the head of a phone's cards: "with …". */
export function cardsSpread(mode: string, wearers: number): string {
  if (mode === "h") return "high-investment substats (not yours)";
  if (!wearers) return "standard substats";
  return mode === "m" ? "your substats where you have them, a standard build for the rest" : "standard substats (not yours)";
}
