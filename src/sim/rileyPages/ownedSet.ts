// Wuthering Tools+ — Roster value (Riley's Value page) opened on the player's own roster: which resonators his page
// ticks as owned, and who decides when the account and the ticks disagree. DOM-free (unit-tested in ownedSet.test.ts).
//
// The rule, in plain words:
//  1. The account's set: every resonator of his roster the account owns (accountState's `owned`), plus the ones his
//     engine counts as everyone's (`Rarity.FreeS6`: the 4-stars and the Rover forms; solver.ts `accountOf`). Nothing
//     else: his "free" 5-stars (Jianxin, Encore, Lingyang…) and Verina are ticked only when the account has them.
//  2. Nothing set up in the calculator (no resonator owned) → plus touches nothing: his own default stands.
//  3. The account decides who is owned. A tick on someone it does not have is a pull to try: those names are kept
//     (`wtplus:rosterValue.tries`), in a backup too, and one drops out by itself once the account has them. Someone
//     owned who is unticked is a what-if of this visit: ticked again when the page is next opened.
//  4. Riley's page keeps every tick in localStorage `wuwa.owned.v1`. Plus writes it on each open (the account's set and
//     the tries) and reads it once, where no tries were ever kept: ticks from before 2026-12-24 or an older backup.
//  5. Riley's "Reset Account" still does what it did (the free resonators and Verina, the key removed) and ends the tries;
//     the next open is the account's set again.

/** Riley's `Rarity` const enum (engine/stats.ts), the number the loadout carries; rankings/rileyNames.ts has the rest. */
export const RARITY_FREE_S6 = 1;

export interface RosterMember {
  /** His resonator name ("Havoc Rover", "Sanhua"). */
  name: string;
  /** `loadout.resonator.tier`, his `Rarity`. */
  rarity: number;
}

/** The account's set over his roster, sorted; null when the account owns nothing (rule 2). */
export function accountOwnedSet(roster: RosterMember[], entries: Record<string, { owned: boolean }>): string[] | null {
  if (!Object.values(entries).some((e) => e.owned)) return null;
  const out = new Set<string>();
  for (const m of roster) if (entries[m.name]?.owned || m.rarity === RARITY_FREE_S6) out.add(m.name);
  return [...out].sort();
}

export type OwnedSource =
  /** the account's set, with the names tried beside it and the owned ones left out for this visit */
  | { kind: "account"; owned: number; tries: string[]; out: string[] }
  /** Riley's Reset Account was pressed: its default is on screen until the next open */
  | { kind: "reset" }
  /** no account: his default (or his saved ticks) stand */
  | { kind: "none" };

/**
 * The pulls to try, on open: the kept ones the account still lacks. Never kept (null): the ticks the account does not
 * have, less what plus itself had ticked (`applied`, its record until 2026-12-24: someone the account has lost since).
 */
export function triesOnOpen(account: readonly string[], kept: string[] | null, ticks: string[] | null, applied: string[] | null): string[] {
  const names = kept ?? (ticks ?? []).filter((n) => !applied?.includes(n));
  return [...new Set(names)].filter((n) => !account.includes(n)).sort();
}

/** The list for Riley's `wuwa.owned.v1`. */
export function ticksFor(account: readonly string[], tries: readonly string[], out: readonly string[]): string[] {
  return [...new Set([...account.filter((n) => !out.includes(n)), ...tries])].sort();
}

/** What the ticks on screen say beside the account. */
export function readTicks(account: readonly string[], ticks: readonly string[]): OwnedSource {
  return { kind: "account", owned: account.length, tries: ticks.filter((n) => !account.includes(n)).sort(), out: account.filter((n) => !ticks.includes(n)) };
}

/** "Phoebe", "Phoebe and Lucy", "Phoebe, Lucy, Hsin and 4 more". */
export function someNames(names: readonly string[], most = 3): string {
  const shown = names.slice(0, most);
  const rest = names.length - shown.length;
  if (rest) return `${shown.join(", ")} and ${rest} more`;
  return shown.length < 2 ? shown.join("") : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

/** The line over the table, in the app's voice. `idle`: how many of the account's set are only there because everyone has
 *  them (rule 1): with one resonator set up the line said "Your account's 13 resonators". */
export function ownedLine(source: OwnedSource, idle = 0): string {
  if (source.kind === "none") {
    return "Riley's default roster is ticked (the free resonators and Verina). Set up your resonators in the calculator and this page ticks yours.";
  }
  if (source.kind === "reset") return "Riley's default roster is ticked (Reset account). Yours is back when you open this page again.";
  const { owned, tries, out } = source;
  const line = `Your account's ${owned} resonators${idle ? `, ${idle} of them not set up` : ""}${tries.length ? `, and ${tries.length} you are trying: ${someNames(tries)}` : ""}.`;
  if (out.length) return `${line} Left out for this visit: ${someNames(out)}.`;
  return tries.length ? line : `${line} Tick another to try a pull.`;
}

/** His roster as ownedSet.ts reads it: every resonator of his teams, with its Rarity. */
export function rosterOf(teams: Record<string, Array<{ name: string; loadout: { resonator: { tier: number } } }>>): RosterMember[] {
  const seen = new Map<string, number>();
  for (const members of Object.values(teams)) for (const m of members) seen.set(m.name, m.loadout.resonator.tier);
  return [...seen].map(([name, rarity]) => ({ name, rarity }));
}
