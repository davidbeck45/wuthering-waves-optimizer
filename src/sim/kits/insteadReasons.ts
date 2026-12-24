// Wuthering Tools+ — why somebody fits a slot, from the Buff finder's own rows: the buff of their kit that does most for
// the main DPS of that team. Its own module, because the finder's index reads every kit: the page imports it when
// "Who instead" is opened.
import { indexOptions, sameResonator, traitsOf } from "../buffFinder/buffAccount";
import { buildBuffIndex, effectText, fitOf, fitText, profileOf, worthOf, type FinderBuff } from "../buffFinder/buffIndex";
import { isRosterCharacter } from "../display/names";
import type { KitsFile } from "./kits";

let index: FinderBuff[] | null = null;

/** "+25% Basic DMG Amplify, which reaches about 63% of Aemeath's damage (Basic)"; null where no buff of theirs fits.
 *  A buff behind a sequence they are not played at is left out. */
export function reasonFor(kits: KitsFile["kits"], by: { appKey: string; sequence: number }, to: { name: string; appKey: string; label: string }): string | null {
  index ??= buildBuffIndex(indexOptions(isRosterCharacter));
  const kit = kits[to.name];
  if (!kit) return null;
  const who = profileOf(to.appKey, kit.element, kit.mix, traitsOf(to.appKey));
  let best: { text: string; worth: number } | null = null;
  for (const buff of index) {
    if (buff.kind !== "resonator" || buff.providerKey !== by.appKey || buff.sequence > by.sequence) continue;
    const fit = fitOf(buff, who, sameResonator);
    if (!fit || fit.effect.unlock) continue;
    const worth = worthOf(buff, who);
    if (!best || worth > best.worth) best = { worth, text: `${effectText(fit.effect)}, which ${fit.coverage == null ? "fits" : fitText(fit, to.label)}${fit.coverage == null ? ` ${to.label}` : ""}` };
  }
  return best?.text ?? null;
}
