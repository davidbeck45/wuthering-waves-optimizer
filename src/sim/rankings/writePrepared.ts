// Wuthering Tools+: a prepared import written over a saved team (moved out of syncTeamsHeadless.ts, which is Node's, in
// batch 36: the site's own sync stages its teams with the same writer).
import { randomString } from "../../utils/strings";
import { isWrittenTeamName } from "../syncNotice/teamName";
import { openStampOf, stampOrigin } from "../syncNotice/teamState";
import {
  enemyConfigForTeam,
  preparedForTeam,
  reslotActions,
  syncedContent,
  syncMoved,
  teamIdsForAccount,
  toCharacterRotation,
  toImportedActions,
  type ImportResult,
  type PreparedTeam,
} from "./importFromRankings";
import { accountKeyOf as rileyAccountKeyOf } from "./rileyNames";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** One prepared import written into a copy of the saved teams, in place (the CLI's export, or the copy the site's sync
 *  stages, followTeams/runSync.ts) — what `importTeamFromRankings` does to the stores: the team's actions re-pointed at the slots it holds the three in (fresh ids), the run's enemy
 *  settings merged over its own (a per-attribute resistance table it had is cleared), the loop's rotation time, a name the site wrote renamed (a typed one stays, teamName.ts), the
 *  description and handoffs; with `rotations`, each member's loop saved on that character, replacing a rotation of the
 *  same name (a second sync never appends it twice). Nothing else in `teams` or `characters` is touched. `atOpenBuilds`:
 *  the run was read at the open builds (the CLI's), so a team that plays another one is stamped as behind, not as current. */
export function writePreparedTeam(teams: any[], characters: Record<string, any>, teamId: string, run: PreparedTeam, options: { rotations?: boolean; atOpenBuilds?: boolean } = {}): ImportResult {
  const target = teams.find((t) => t.id === teamId);
  if (!target) throw new Error("The team to update no longer exists.");
  // under the keys the saved team holds its three by: a male Rover's team names him, the run names the female form
  const ids = teamIdsForAccount(target.characterIds as Array<string | null>, characters);
  const forTeam = preparedForTeam(run, ids);
  const written = forTeam && reslotActions(forTeam, ids);
  if (!forTeam || !written) throw new Error(`${target.name} does not hold the same three resonators as the rankings row.`);
  const prepared = forTeam;
  const before = syncedContent(target);
  target.characterIds = ids;
  target.actions = written.map((a) => ({ ...a, id: randomString(12) }));
  // as the page writes it: a resistance table per attribute the team had (Ryan's enemy panel, #775) goes with the old
  // enemy; it wins over `enemyResist`, so left in the file the synced team read the old enemy's resistances. So does
  // that enemy's Defense Level
  target.enemyConfig = { ...(target.enemyConfig ?? {}), ...enemyConfigForTeam(prepared.enemyConfig, target.enemyConfig) };
  if (prepared.duration != null) target.duration = prepared.duration;
  if (isWrittenTeamName(target.name, ids)) target.name = prepared.teamName;
  target.description = prepared.description;
  target.handoffs = prepared.handoffs;
  // the engine and the account it was read at: without them the synced team still reads as behind
  if (syncMoved(before, target)) target.syncedAt = Date.now();
  stampOrigin(target, characters);
  if (options.atOpenBuilds) target.accountStamp = openStampOf(ids, characters);
  const saved: string[] = [];
  const skipped: string[] = [];
  if (options.rotations) {
    for (const r of prepared.rotations) {
      // the record the account has for that kit, whichever key the team holds
      const c = characters[rileyAccountKeyOf(r.key, characters)];
      if (!c || !r.actions.length) { skipped.push(r.name); continue; }
      // a re-run must not append the same loop again: replace a rotation already saved under this name
      const existing = (c.rotations ?? []).findIndex((x: any) => x?.name === r.rotationName);
      if (existing >= 0) c.rotations[existing] = { ...toCharacterRotation(r, existing), id: c.rotations[existing].id };
      else c.rotations = [...(c.rotations ?? []), toCharacterRotation(r, (c.rotations ?? []).length)];
      saved.push(r.name);
    }
  }
  return {
    teamId: target.id,
    teamName: target.name, // a typed one stayed
    actions: prepared.actions.length,
    actionList: toImportedActions(written),
    replaced: true,
    members: prepared.members.slice().sort((a, b) => a.slot - b.slot).map((m) => m.name),
    memberDetails: prepared.members,
    enemyConfig: prepared.enemyConfig,
    enemySeen: prepared.enemySeen,
    characterRotationsSaved: saved,
    characterRotationsSkipped: skipped,
    notPorted: prepared.notPorted,
    statuses: prepared.statuses,
    duration: prepared.duration,
  };
}
