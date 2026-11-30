// Wuthering Tools+: what a team's DPS is made of beyond its three members. Riley's report scores a fourth slot,
// "Tune Break", beside the members (RunLite.slots / bySlot); each member's `share` is of the team's `total`, so the
// members alone add up to less than 100 % — 96 % on the RunLite fixture's Lynae team, 98 % on Aemeath · Chisa + Denia.
// The cue card lists the rest by name so the shares a player reads add up.
import type { RunLite } from "../engine/rileyRun";

export interface ShareRest {
  name: string;
  dps: number;
  /** of the team's `total`, like RunMember.share */
  share: number;
}

/** Every report slot that is not a member and dealt damage, largest first. */
export function shareRest(run: Pick<RunLite, "members" | "bySlot" | "total">): ShareRest[] {
  const members = new Set(run.members.map((m) => m.name));
  return Object.entries(run.bySlot)
    .filter(([name, dps]) => !members.has(name) && dps > 0)
    .map(([name, dps]) => ({ name, dps, share: run.total > 0 ? dps / run.total : 0 }))
    .sort((a, b) => b.dps - a.dps);
}
