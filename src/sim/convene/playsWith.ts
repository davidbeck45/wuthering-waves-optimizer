// Wuthering Tools+ — who a featured resonator plays with, and which of them the player has (batch 36): the first line
// of an Advisor row. Read from the brief's own "On your account" block (kits/onAccount.ts): the strongest of Riley's
// standard teams, and the strongest whose teammates the account already has. No figure: the run on the account has its
// own button below. Pure.
import type { OnAccount } from "../kits/onAccount";

export interface PlaysWith {
  /** the words before the names */
  lead: string;
  mates: { key: string; owned: boolean }[];
}

/** at most two lines; none when Riley's table has no team with them */
export function playsWith(a: Pick<OnAccount, "team" | "wanted" | "ifPulled">, riley: string): PlaysWith[] {
  type Listed = NonNullable<OnAccount["wanted"]> | NonNullable<OnAccount["team"]>;
  const line = (lead: string, t: Listed): PlaysWith => {
    const missing = new Set("missing" in t ? t.missing.map((m) => m.name) : []);
    return { lead, mates: t.team.members.flatMap((m, i) => (m.name === riley ? [] : [{ key: t.keys[i]!, owned: !missing.has(m.name) }])) };
  };
  if (a.team) return [line("Strongest team you can field: with", a.team)];
  const lines = a.wanted ? [line("Strongest team: with", a.wanted)] : [];
  if (a.ifPulled && lines[0]?.mates.some((m) => !m.owned)) lines.push(line("With who you have:", a.ifPulled));
  return lines;
}
