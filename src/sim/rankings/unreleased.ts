/**
 * Released content only, on Riley's pages: his team list can field a resonator the game has not released yet (since
 * c37c7f4, Anna and Lucielle), which the app has no character for. Every page of his that the app hosts reads the teams
 * from one object, `page/model.ts` `TEAMS` (the table's passes, the search's candidates, the banners, the tier list and
 * value pages), always by listing it (`Object.entries` / `values`), so the teams with such a member are made
 * non-enumerable in it once, right after his modules load and before anything reads it: no row, no search hit, no
 * chip. They stay readable by key, because his code also looks a team up by its `ALL_TEAMS` position
 * (`fieldablePrimaries`, a team code's address) and would throw on a missing one; the controller refuses those keys a
 * team page (`isUnreleasedTeam`). `notInApp` decides (importFromRankings.ts), so a resonator comes back on its own once
 * the app lists them.
 */
interface MemberLike { name: string; loadout?: { resonator?: { name?: string } } }

/** The name the app knows a member by (their kit's resonator, not a loadout label such as "Anna (Rupture)"). */
const nameOf = (m: MemberLike): string => m.loadout?.resonator?.name ?? m.name;

/** Hides from every listing of `teams` (in place: non-enumerable, still readable by key) every team with a member
 *  `missing` names. @returns the team keys hidden. */
export function dropUnreleasedTeams(teams: Record<string, MemberLike[]>, missing: (names: string[]) => string[]): string[] {
  const dropped: string[] = [];
  // every own key, hidden or not: the Tier list / Roster value pages hide the same teams on his shared list, and a
  // walk of the enumerable ones only (`Object.entries`) found nothing left to record when one of them ran first
  for (const key of Object.getOwnPropertyNames(teams)) {
    const members = teams[key]!;
    if (missing(members.map(nameOf)).length) {
      Object.defineProperty(teams, key, { value: members, enumerable: false, writable: true, configurable: true });
      dropped.push(key);
    }
  }
  return dropped;
}

/** Whether a row key or team key (`t12`, `t12-0.0.1…`) names a team `hidden` holds. */
export const isUnreleasedTeam = (hidden: ReadonlySet<string>, key: string | null | undefined): boolean =>
  !!key && hidden.has(key.split("-")[0]!);
