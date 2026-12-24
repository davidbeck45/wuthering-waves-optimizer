// Wuthering Tools+: the undo of one team that was brought up to date by itself (follow.ts; the copy is in history.ts).
import { nextTick } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { reslotActions, type PreparedTeam } from "../rankings/importFromRankings";
import { sameKit } from "../rankings/rileyNames";
import type { TeamLike } from "../rankings/syncTeams";
import { accountStoresRefused } from "../storage/persistGuard";
import { markPutBack } from "../syncNotice/keptNotice";
import { isWrittenTeamName } from "../syncNotice/teamName";
import { contentHash } from "../syncNotice/teamOrigin";
import type { StampedTeam } from "../syncNotice/teamState";
import type { UndoAnswer } from "./follow";
import { changedHistory, readHistory, saveHistory } from "./history";
import { writeFields } from "./runSync";

/** The team as it was, in the slots it stands in today: a slot move is no edit, and the pins (not in the copy) go by slot,
 *  so the old order would hand each member another one's build. A Rover comes back in the form the copy names. */
function inTodaysSlots(before: TeamLike, now: TeamLike): TeamLike {
  const characterIds = now.characterIds.map((id) => (id && before.characterIds.find((was) => was && sameKit(was, id))) || id);
  const actions = reslotActions({ keys: before.characterIds, actions: before.actions } as PreparedTeam, characterIds);
  return actions ? { ...before, characterIds, actions } : before;
}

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
  const back = inTodaysSlots(entry.before, now);
  put(isWrittenTeamName(now.name, now.characterIds) ? back : { ...back, name: now.name });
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
  markPutBack(store.teams.filter((t) => t.id === id) as StampedTeam[], useCharacterStore().characters);
  return "undone";
}
