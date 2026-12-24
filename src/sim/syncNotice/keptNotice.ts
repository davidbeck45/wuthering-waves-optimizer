// Wuthering Tools+: the one sentence about saved teams that are behind (batch 36), for /teams and /account, and when it
// stays away. It counts the teams behind the engine and those behind the account; a team the player edited is never
// counted. Handled (a sync ran, or Hide was pressed) means: these causes were seen. A newer engine, or another change of
// the account under a team, says it again.
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { cyrb53 } from "../persist/hash";
import { ENGINE_UPDATES, markHandled, noticeHeadline, runsOf, updateDayText } from "./syncNotice";
import { accountMovesOf, accountStampOf, keptTeams, type KeptTeams, type StampedTeam } from "./teamState";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Characters = Record<string, any> | null | undefined;

/** The account part of the handled mark: which teams stand behind it, at which state of their members. */
const accountMark = (teams: readonly StampedTeam[], characters: Characters): string =>
  teams.length ? cyrb53(teams.map((t) => `${t.id}=${accountStampOf(t.characterIds, characters)}`).sort().join(";")) : "";

/** What "handled" is stored as: the engine, and after a "|" the account's part when a team is still behind it. */
const markOf = (kept: KeptTeams<StampedTeam>, characters: Characters, current: string): string => {
  const account = accountMark(kept.account, characters);
  return account ? `${current}|${account}` : current;
};

/** After a sync, or Hide: what is behind now has been said. */
export function markHandledNow(teams: readonly StampedTeam[], characters: Characters, current: string = WUWA_CALC_COMMIT): string {
  const mark = markOf(keptTeams(teams, characters, current), characters, current);
  markHandled(mark);
  return mark;
}

export interface KeptNotice {
  headline: string;
  /** the teams it speaks of */
  teams: StampedTeam[];
}

const list = (parts: string[]): string => (parts.length > 2 ? `${parts.slice(0, 2).join(", ")} and ${parts.length - 2} more` : parts.join(" and "));

/** "Aemeath is S5 now", two at most by name. */
export const accountMoveText = (teams: readonly StampedTeam[], characters: Characters): string => list(accountMovesOf(teams, characters).map((m) => `${m.name} ${m.text}`));

/** The notice for these teams, null when nothing is behind or it was handled. */
export function keptNotice(teams: readonly StampedTeam[] | null | undefined, characters: Characters, handled: string | null, now = Date.now(), current: string = WUWA_CALC_COMMIT): KeptNotice | null {
  const kept = keptTeams(teams, characters, current);
  const [engineSeen, accountSeen] = (handled ?? "").split("|");
  const engine = runsOf(engineSeen) === runsOf(current) ? [] : kept.engine;
  const account = accountSeen && accountSeen === accountMark(kept.account, characters) ? [] : kept.account;
  if (!engine.length && !account.length) return null;
  const updatedOn = ENGINE_UPDATES[current] ?? null;
  const all = [...engine, ...account];
  if (!account.length) return { teams: all, headline: noticeHeadline({ teams: engine, generated: kept.teams.length, current, updatedOn }, now) };
  const n = all.length;
  const many = n === kept.teams.length;
  const who = many ? (n === 1 ? "Your saved team from Team rankings is" : n === 2 ? "Both of your saved teams from Team rankings are" : `All ${n} of your saved teams from Team rankings are`) : `${n} of your saved teams from Team rankings ${n === 1 ? "is" : "are"}`;
  const why = accountMoveText(account, characters);
  if (!engine.length) return { teams: all, headline: `${who} behind your account: ${why}.` };
  return { teams: all, headline: `${who} behind: ${engine.length} read before ${updatedOn ? `its update of ${updateDayText(updatedOn, now)}` : "its latest update"}, ${account.length} behind your account (${why}).` };
}
