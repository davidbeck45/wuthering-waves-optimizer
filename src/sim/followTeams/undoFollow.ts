// Wuthering Tools+: the undo of one team that was brought up to date by itself (follow.ts; the copy is in history.ts).
import { nextTick } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import type { TeamLike } from "../rankings/syncTeams";
import { accountStoresRefused } from "../storage/persistGuard";
import { markHandledNow } from "../syncNotice/keptNotice";
import { isWuwaCalcTeam } from "../syncNotice/syncNotice";
import { contentHash } from "../syncNotice/teamOrigin";
import type { StampedTeam } from "../syncNotice/teamState";
import type { UndoAnswer } from "./follow";
import { changedHistory, readHistory, saveHistory } from "./history";
import { writeFields } from "./runSync";

export async function putTeamBack(id: string): Promise<UndoAnswer> {
  const store = useTeamRotationsStore() as unknown as { teams: TeamLike[]; $patch: (fn: (s: { teams: TeamLike[] }) => void) => void };
  const rec = readHistory();
  const entry = rec.teams[id];
  const team = store.teams.find((t) => t.id === id);
  if (!team || !entry?.before) return "gone";
  const now = JSON.parse(JSON.stringify(team)) as TeamLike;
  if (contentHash(now) !== entry.after) return "edited";
  const put = (from: TeamLike): void =>
    store.$patch((s) => {
      const t = s.teams.find((x) => x.id === id);
      if (t) writeFields(t, from);
    });
  // a name the player typed since is theirs
  put(isWuwaCalcTeam({ name: now.name }) ? entry.before : { ...entry.before, name: now.name });
  await nextTick();
  const held = changedHistory(rec, new Set(store.teams.map((t) => t.id)), (teams) => {
    teams[id] = { changes: entry.changes, held: true };
  });
  // both or neither: a team put back without its hold would be brought up to date again
  if (accountStoresRefused() || !saveHistory(held)) {
    put(now);
    await nextTick();
    return "full";
  }
  // it is behind again, by the player's own choice: the notice does not say so
  markHandledNow(store.teams as StampedTeam[], useCharacterStore().characters);
  return "undone";
}
