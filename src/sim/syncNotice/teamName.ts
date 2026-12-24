// Wuthering Tools+: is a saved team's name one the site wrote, or did the player type it? A sync keeps a written name in
// step with the account ("S6R5" to "S6R1") and never touches a typed one, so the WHOLE name has to be one the importer or
// the stock teams can have written for these very members. "Boss team, fast start (wuwa_calc)" and "My main team, Aemeath ·
// Mornye + Lynae (wuwa_calc)" end like one and are typed. In doubt it is typed: an old written name kept is a small thing,
// a typed one lost is not. (`isWuwaCalcTeam` asks something else, whether the team is from Team rankings at all.)
//
// What was ever written, all of it with the investment in one of two forms, "S6R5" or "S6R5 DPS · S1R1/S6R1 team":
//   "Aemeath · Mornye + Lynae · S6R5 (wuwa_calc)"        since 2026-11-02 (presets/presetName.ts `wuwaCalcTeamName`),
//                                                         with " · Aemeath lead" where two stock teams would share a name
//   "wuwa_calc Aemeath S6R5 · Mornye + Lynae"            before it
//   "Mornye + Lynae + Aemeath · S6R5 (wuwa_calc t307)"   the stock teams of September
import { appKeyOf, sameKit } from "../rankings/rileyNames";

const TAG = String.raw`S\d(?:R\d)?(?: DPS · S\d(?:R\d)?(?:\/S\d(?:R\d)?)* team)?`;
const WRITTEN = [
  new RegExp(String.raw`^([^·+()]+) · ([^·+()]+) \+ ([^·+()]+) · ${TAG}(?: · \S+ lead)? \(wuwa_calc\)$`),
  new RegExp(String.raw`^wuwa_calc ([^·+()]+) ${TAG} · ([^·+()]+) \+ ([^·+()]+)$`),
  new RegExp(String.raw`^([^·+()]+) \+ ([^·+()]+) \+ ([^·+()]+) · ${TAG} \(wuwa_calc t\d+\)$`),
];

export function isWrittenTeamName(name: string | null | undefined, characterIds: ReadonlyArray<string | null> | null | undefined): boolean {
  const names = WRITTEN.map((form) => form.exec(name ?? "")?.slice(1)).find(Boolean);
  if (!names) return false;
  const left = (characterIds ?? []).filter((id): id is string => Boolean(id));
  return names.length === left.length && names.every((n) => {
    const at = left.findIndex((id) => sameKit(appKeyOf(n), id));
    return at >= 0 && left.splice(at, 1).length === 1;
  });
}
