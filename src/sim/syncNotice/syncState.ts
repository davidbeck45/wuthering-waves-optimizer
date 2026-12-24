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

/** The team changed since it was read, or may have: a sync replaces what the player did. */
const mayReplace = (t: SyncChoice): boolean => t.edited || t.unknown;

export function questionText(q: Pick<SyncQuestionAsked, "teams" | "own" | "spread">, ticked: ReadonlySet<string>): string {
  const on = q.teams.filter((t) => ticked.has(t.id));
  const n = on.length;
  if (!n) return "No team is ticked.";
  const theirs = on.filter(mayReplace).length;
  const replaced = !theirs ? "" : ` Changes you made to ${n === 1 ? "its" : theirs === n ? "their" : theirs === 1 ? "one team's" : `${theirs} teams'`} actions, rotation time or enemy settings are replaced.`;
  const own = q.own ? ` ${plural(q.own, "team")} you built or renamed ${q.own === 1 ? "is" : "are"} left alone.` : "";
  return `Bring ${plural(n, "team")} up to date with your account, on ${q.spread}?${replaced}${own} You can undo it afterwards.`;
}
