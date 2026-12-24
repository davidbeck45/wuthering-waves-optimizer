// Wuthering Tools+ — which saved team three resonators are (batch 36). Three places answered it three ways: the account a
// figure is worked out at took the first match with a Rover in either form, the links took none where two teams match and
// told the forms apart, the real-team buffs took the first and told them apart. One trio saved twice, or a team saved with
// the other Rover, then read one team's builds and linked to another. One rule, here: the team named by id where the
// caller knows it, else the one with these very keys, else the first with the same resonators. Pure.
import { teamTierLine } from "../display/teamName";
import { rileyNameOf } from "../rankings/rileyNames";

interface TeamLike {
  characterIds?: ReadonlyArray<string | null> | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  id?: any;
}
type Members = ReadonlyArray<string | null | undefined> | null | undefined;

const keysOf = (members: Members): string => (members ?? []).filter(Boolean).slice().sort().join("+");

/** The same resonators in any order, a Rover in either form. */
export const sameTeam = (a: Members, b: Members): boolean => {
  // by wuwa_calc's name: both forms of a Rover are its one
  const form = (m: Members): string => keysOf((m ?? []).map((x) => (x ? rileyNameOf(x) : null)));
  return keysOf(a) !== "" && form(a) === form(b);
};

/** The saved team `members` are, or null when nobody saved them. An `id` that names another team, or none, is passed over. */
export function savedTeamFor<T extends TeamLike>(teams: ReadonlyArray<T> | null | undefined, members: Members, options: { id?: string | null } = {}): T | null {
  const hits = (teams ?? []).filter((t) => sameTeam(t?.characterIds, members));
  return (options.id != null ? hits.find((t) => String(t.id) === String(options.id)) : undefined) ?? hits.find((t) => keysOf(t.characterIds) === keysOf(members)) ?? hits[0] ?? null;
}

/** What tells two saved copies of one trio apart: the sequences and ranks in the name it was saved with. "" for a team
 *  saved once: that tier is frozen on the day of the import, and beside a figure worked out today it stated a rank the
 *  player had long passed ("supports S0R5 / S0R1" over a Chisa at S2 R1: batch 36). */
export const twinNote = (team: TeamLike & { name?: string | null }, teams: ReadonlyArray<TeamLike> | null | undefined): string =>
  (teams ?? []).filter((t) => sameTeam(t?.characterIds, team.characterIds)).length > 1 ? (teamTierLine(team.name) ?? "") : "";
