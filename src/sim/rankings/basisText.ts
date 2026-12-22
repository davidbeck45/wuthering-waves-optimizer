// Wuthering Tools+: the one sentence under Team rankings' title at My account: which teams, at whose build, on which
// substats. Why another page reads another figure is behind "How to read" (display/numberBasis.ts rankingsMineNote).
import { spreadOf } from "../display/numberBasis";

export function mineIntro(mode: string | null | undefined, ownedOnly: boolean): string {
  const s = spreadOf(mode);
  const substats = s === "mine" ? "with your own echoes" : `with ${s === "high" ? "high-investment" : "standard"} substats instead of your echoes`;
  return `Every team${ownedOnly ? " you can field" : ""}, at your own sequences and weapons, ${substats}.`;
}
