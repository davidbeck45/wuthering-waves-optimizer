/**
 * Released content only, on Riley's pages: his team list can field a resonator the game has not released yet (since
 * c37c7f4, Anna and Lucielle), which the app has no character for. Every page of his that the app hosts reads the teams
 * from one object, `page/model.ts` `TEAMS` (the table's passes, the search's candidates, the tier list and value pages,
 * the team page's address), so the teams with such a member are taken out of it once, right after his modules load and
 * before anything reads it: no row, no search hit, no chip, no team page. `notInApp` decides (importFromRankings.ts), so
 * a resonator comes back on its own once the app lists them.
 */
interface MemberLike { name: string; loadout?: { resonator?: { name?: string } } }

/** The name the app knows a member by (their kit's resonator, not a loadout label such as "Anna (Rupture)"). */
const nameOf = (m: MemberLike): string => m.loadout?.resonator?.name ?? m.name;

/** Removes from `teams` (in place) every team with a member `missing` names. @returns the team keys removed. */
export function dropUnreleasedTeams(teams: Record<string, MemberLike[]>, missing: (names: string[]) => string[]): string[] {
  const dropped: string[] = [];
  for (const [key, members] of Object.entries(teams)) {
    if (missing(members.map(nameOf)).length) {
      delete teams[key];
      dropped.push(key);
    }
  }
  return dropped;
}
