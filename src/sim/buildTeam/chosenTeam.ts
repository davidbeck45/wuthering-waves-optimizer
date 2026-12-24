// Wuthering Tools+ — where three chosen resonators lead on Build my team (batch 31): the saved team with exactly these
// members, one with a rotation before one without, or the three on their own. A Rover is the same member in either form.
import { ownKeyOf } from "./teamForAccount";

interface SavedTeam {
  id: string;
  characterIds?: ReadonlyArray<string | null> | null;
  actions?: ReadonlyArray<unknown> | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function chosenTeamQuery(members: readonly string[], teams: readonly SavedTeam[], characters?: Record<string, any> | null): { team: string } | { members: string } {
  const key = (ids: ReadonlyArray<string | null>): string => ids.filter((id): id is string => !!id).map((id) => ownKeyOf(id, characters)).sort().join("+");
  const wanted = key(members);
  const same = (teams ?? []).filter((t) => key(t.characterIds ?? []) === wanted);
  const saved = same.find((t) => t.actions?.length) ?? same[0];
  return saved ? { team: saved.id } : { members: members.join(",") };
}
