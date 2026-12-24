// Wuthering Tools+: the sync's state, shared by the pages that can start one (/rankings, /teams, /account). Refs and
// types only: the work itself (rankings/syncMyTeams.ts) is loaded when it is asked for.
import { ref, shallowRef } from "vue";
import type { DurationPlan } from "../rankings/rotationDurations";
import type { SyncReport } from "../rankings/syncTeams";
import type { SyncUndoOutcome, SyncUndoRecord } from "../rankings/syncUndo";
import type { SpreadMode } from "../display/numberBasis";

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export interface SyncChoice {
  id: string;
  title: string;
  /** the player changed it since it was read: not ticked, and named so */
  edited: boolean;
  /** saved before edits could be told apart */
  unknown: boolean;
}

export interface SyncQuestionAsked {
  teams: SyncChoice[];
  /** teams the player built */
  own: number;
  /** the substats the sync runs on, as the site names them */
  spread: string;
  /** asked for teams that will keep up by themselves from now on (followTeams/) */
  follow?: boolean;
  /** the ids to bring up to date; null: not now */
  answer: (ids: string[] | null) => void;
}

export const syncState = {
  syncing: ref(false),
  /** how far a running sync is */
  progress: ref<{ done: number; total: number } | null>(null),
  report: shallowRef<SyncReport | null>(null),
  syncError: ref<string | null>(null),
  /** the last sync's Undo */
  undoRecord: shallowRef<SyncUndoRecord | null>(null),
  undone: shallowRef<{ restored: number; kept: SyncUndoOutcome["kept"]; loops: number } | null>(null),
  durations: shallowRef<DurationPlan | null>(null),
  question: shallowRef<SyncQuestionAsked | null>(null),
  /** stops the teams that keep up by themselves, while they are at it: a sync by hand goes first (followTeams/) */
  stopFollowing: shallowRef<(() => void) | null>(null),
};
export type SyncSubs = SpreadMode;

const REPLACED = "actions, rotation time or enemy settings";

/** What a sync would replace is said in two ways: a change the site knows of (the player ticked that team), and the teams
 *  saved before it kept track of changes. Those stand ticked, so the sentence asks to untick the changed ones. */
export function questionText(q: Pick<SyncQuestionAsked, "teams" | "own" | "spread" | "follow">, ticked: ReadonlySet<string>): string {
  const on = q.teams.filter((t) => ticked.has(t.id));
  const n = on.length;
  if (!n) return "No team is ticked.";
  const edited = on.filter((t) => t.edited).length;
  const older = on.filter((t) => t.unknown && !t.edited).length;
  const replaced = !edited ? "" : ` Changes you made to ${n === 1 ? "its" : edited === n ? "their" : edited === 1 ? "one team's" : `${edited} teams'`} ${REPLACED} are replaced.`;
  const untold = !older ? "" : ` ${older === n ? (n === 1 ? "It was" : "They were") : older === 1 ? "One was" : `${older} were`} saved before the site kept track of your changes: if you changed ${n === 1 ? "its" : "a team's"} ${REPLACED}, untick it.`;
  const own = q.own ? ` ${plural(q.own, "team")} you built or renamed ${q.own === 1 ? "is" : "are"} left alone.` : "";
  if (q.follow) return `Bring ${plural(n, "team")} up to date with your account now, and by ${n === 1 ? "itself" : "themselves"} from then on?${replaced}${untold} A team without a tick stays as it is. You can undo each one on its card.`;
  return `Bring ${plural(n, "team")} up to date with your account, on ${q.spread}?${replaced}${untold}${own} You can undo it afterwards.`;
}
