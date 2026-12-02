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

/* ---------------------------------------------------------------------------------------------------------------
 * "Unreleased resonators" on Team rankings (2026-12-02, David: "add a toggle for the resonators that aren't currently
 * in the game to be added to the team rankings"). Off (the default) is the rule above. On, while /rankings is on
 * screen: the hidden teams are listed again, and at My account their unreleased members count as owned at S0 with
 * their signature at R1, which is what his `mine` cost runs a resonator the account lacks at (solver.ts `costGrant`,
 * `accountWeapon`): the same figures, but "Teams I can field" lists them, beside the teams the account fields without
 * them and never in their place (`registerAccount` below). Nothing can be imported from such a team
 * (the app has no character to put in it), and his Tier list and Roster value pages keep the rule above: the
 * controller takes the switch's effect down when /rankings leaves the screen.
 * ------------------------------------------------------------------------------------------------------------- */

/** This browser's choice (localStorage, as the cards' Cards / Table face). */
export const UNRELEASED_KEY = "wt.rankings.unreleased";
export function readShowUnreleased(): boolean {
  try {
    return localStorage.getItem(UNRELEASED_KEY) === "1";
  } catch {
    return false;
  }
}
export function writeShowUnreleased(on: boolean): void {
  try {
    if (on) localStorage.setItem(UNRELEASED_KEY, "1");
    else localStorage.removeItem(UNRELEASED_KEY);
  } catch {
    /* a private window: the choice lasts for the visit */
  }
}

/** Lists (`on`) or hides the teams `keys` names in every listing of `teams`, in place; their order never changes. */
export function listTeams(teams: Record<string, MemberLike[]>, keys: Iterable<string>, on: boolean): void {
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(teams, key)) continue;
    Object.defineProperty(teams, key, { value: teams[key], enumerable: on, writable: true, configurable: true });
  }
}

/** The kit names (his `resonator.name`) among `keys`' teams that `missing` names, sorted. */
export function unreleasedNames(teams: Record<string, MemberLike[]>, keys: Iterable<string>, missing: (names: string[]) => string[]): string[] {
  const names = new Set<string>();
  for (const key of keys) for (const name of missing((teams[key] ?? []).map(nameOf))) names.add(name);
  return [...names].sort();
}

interface AccountEntryLike { sequence: number; weapon: string | null; refine: number; owned: boolean }

/** What an unreleased resonator counts as while the switch is on: owned, at exactly what `mine` runs a resonator the
 *  account lacks at (S0, no weapon of their own: the signature at R1). */
export const UNRELEASED_ENTRY: Readonly<AccountEntryLike> = Object.freeze({ sequence: 0, weapon: null, refine: 1, owned: true });

/** The account's entries with every name in `names` counted as owned (`UNRELEASED_ENTRY`). A copy; null stays null
 *  (no account: one of his tiers runs, which asks nobody what they own). */
export function withUnreleasedOwned<E extends AccountEntryLike>(entries: Record<string, E> | null, names: readonly string[]): Record<string, E | AccountEntryLike> | null {
  if (!entries || !names.length) return entries;
  const out: Record<string, E | AccountEntryLike> = { ...entries };
  for (const name of names) out[name] = { ...UNRELEASED_ENTRY };
  return out;
}

/**
 * Registers the account with his engine, the `guests` (the unreleased resonators, while the switch is on) counted as
 * owned, and makes his "teams I can field" list (the fork's `fieldablePrimaries()`, page/model.ts) answer for it.
 *
 * Two things about that list. It keeps its answer per account key, and the switch changes who is owned under one key
 * (the key stays, so every solve kept for the account stays good: a guest runs the same either way): so it is first
 * asked under a key nothing else carries, which moves its memo off the real one. And it stands one team per support
 * group, the ones his list names if the account owns all three, else the first it owns: so a guest counted as plainly
 * owned takes a released team's place (an account without Mornye lost Shorekeeper / Lynae / Aemeath to Lucielle /
 * Lynae / Aemeath). The list without the guests is therefore read first and added back into the list with them, which
 * is the set he returns and keeps: turning the switch on only adds teams, and every team it adds fields a guest.
 */
export function registerAccount(
  solver: { setAccountState: (entries: any, key?: string) => number },
  model: { fieldablePrimaries?: () => Set<string> },
  entries: Record<string, AccountEntryLike> | null,
  key: string,
  guests: readonly string[] = [],
): void {
  if (!entries || !key || !model.fieldablePrimaries) {
    solver.setAccountState(entries, entries ? key : "");
    return;
  }
  solver.setAccountState(entries, `${key}\u0000plain`);
  const without = [...model.fieldablePrimaries()];
  solver.setAccountState(withUnreleasedOwned(entries, guests), key);
  if (!guests.length) return;
  const listed = model.fieldablePrimaries();
  for (const team of without) listed.add(team);
}
