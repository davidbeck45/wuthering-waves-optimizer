// Wuthering Tools+ — who a featured resonator plays with, and which of them the player has (batch 36): the first line
// of an Advisor row. Read from the brief's own "On your account" block (kits/onAccount.ts): the strongest of Riley's
// standard teams, and the strongest whose teammates the account already has. No figure: the run on the account has its
// own button below. Pure.
import type { OnAccount } from "../kits/onAccount";
import { roverTwinOf } from "../rankings/rileyNames";

export interface PlaysWith {
  /** the words before the names */
  lead: string;
  mates: { key: string; owned: boolean }[];
}

/** on the account: with a weapon (accountState.ts), or a form of Rover, whom every account has */
export const hasMate = (key: string, characters: Record<string, any>): boolean => roverTwinOf(key) != null || Boolean(characters[key]?.weapon);

/** at most two lines; none when Riley's table has no team with them */
// eslint-disable-next-line no-unused-vars -- the parameter of a function type
export function playsWith(a: Pick<OnAccount, "team" | "wanted" | "ifPulled">, riley: string, has: (key: string) => boolean): PlaysWith[] {
  type Listed = NonNullable<OnAccount["wanted"]> | NonNullable<OnAccount["team"]>;
  const line = (lead: string, t: Listed): PlaysWith => {
    // `missing` leaves out 4★s and Rover forms (Riley counts them as everyone's): the tick asks the account itself
    return { lead, mates: t.team.members.flatMap((m, i) => (m.name === riley ? [] : [{ key: t.keys[i]!, owned: has(t.keys[i]!) }])) };
  };
  if (a.team) return [line("Plays best with", a.team)];
  const lines = a.wanted ? [line("Plays best with", a.wanted)] : [];
  const yours = a.ifPulled && line("With who you have:", a.ifPulled);
  if (yours?.mates.every((m) => m.owned) && lines[0]?.mates.some((m) => !m.owned)) lines.push(yours);
  return lines;
}
