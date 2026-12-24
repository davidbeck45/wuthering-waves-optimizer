// Wuthering Tools+: saved teams that keep up by themselves (batch 36, beta "followTeams"). A team from Team rankings that
// is behind the engine or the account, and that nobody edited, is brought up to date in the background: when the browser
// is idle and the tab in view, on a page that lists teams, and five seconds after the last change of the account.
//
// Left alone: a team the player edited, undid or has open in any tab; one that came in a file or was saved before the
// stamps, until the player was asked, as is a team of another tier after an update; one that did not come out at this
// engine and account. A sync by hand goes first.
// The way back (history.ts) is stored before the first write, and a browser that is full writes neither. Where the engine
// does not start nothing is written; the notice with its button speaks of whatever is not taken care of (`takenCareOf`).
import { computed, ref, shallowRef, watch } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { isBetaOn, isBetaStillOn } from "../beta/useBeta";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import type { SyncTeamReport, TeamLike } from "../rankings/syncTeams";
import { accountMoveText } from "../syncNotice/keptNotice";
import { ENGINE_UPDATES, updateDayText } from "../syncNotice/syncNotice";
import { contentHash } from "../syncNotice/teamOrigin";
import { syncState } from "../syncNotice/syncState";
import { accountMoved, accountStampOf, keptTeams, type StampedTeam, type TeamState } from "../syncNotice/teamState";
import { holdTeams } from "./hold";
import { changedHistory, history, readHistory, refreshHistory, saveHistory, withChange, HISTORY_KEY, type FollowHistory } from "./history";
import { openTeamIds } from "./openTeams";
import type { SyncClient } from "./runSync";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** after the last change of the account: a player who sets three resonators up gets one pass, not three */
export const SETTLE_MS = 5000;

const store = (): { teams: TeamLike[] } => useTeamRotationsStore() as never;
const characters = (): Record<string, any> => useCharacterStore().characters as Record<string, any>;

/** The state a team is tried at; the same again is not worth a second try. */
export const triedAt = (team: StampedTeam, chars: Record<string, any>): string => `${WUWA_CALC_COMMIT}|${accountStampOf(team, chars)}`;

/** Not the player's account so far, or not known to be: from before the stamps, with a stamp that can't be compared, from a
 *  file, or read at another tier (a stock team, a row of the S6 table) and now behind the engine: following would turn it
 *  into the account's own. */
const needsAWord = (t: StampedTeam, state: TeamState, chars: Record<string, any>): boolean =>
  state !== "edited" && (!t.generatedAs || Boolean(t.fromFile) || (!t.accountStamp && state === "behind-engine") || accountMoved(t, chars) === "unsure");

/** The teams to bring up to date now, by themselves. */
export function followable(teams: readonly StampedTeam[], chars: Record<string, any>, rec: FollowHistory): StampedTeam[] {
  const kept = keptTeams(teams, chars);
  return kept.teams
    .filter(({ team, state }) => (state === "behind-engine" || state === "behind-account") && !needsAWord(team, state, chars) && !team.held && rec.teams[team.id]?.tried !== triedAt(team, chars))
    .map(({ team }) => team);
}

/** Answers the browser could not keep, or could not carry out: "no" holds for this visit, "later" until the next page that
 *  lists teams. Nothing more is said of these teams meanwhile: whatever is offered would fail for the same reason. */
const answered = shallowRef<ReadonlyMap<string, "no" | "later">>(new Map());
const remember = (ids: readonly string[], as: "no" | "later"): void => void (answered.value = new Map([...answered.value, ...ids.map((id) => [id, as] as const)]));

/** The teams to ask about, once: saved before the stamps, from a file, or another tier's. */
export function toAskAbout(teams: readonly StampedTeam[], chars: Record<string, any>, rec: FollowHistory): StampedTeam[] {
  const asked = new Set(rec.asked);
  return keptTeams(teams, chars).teams.filter(({ team, state }) => needsAWord(team, state, chars) && !team.held && !asked.has(team.id) && !answered.value.has(team.id)).map(({ team }) => team);
}

/** Teams this visit could not bring up to date, as "id@state": no room in the browser, or no engine. The next page that
 *  lists teams tries again; meanwhile the notice speaks of them, with its button and the reason. */
const couldNot = shallowRef<ReadonlySet<string>>(new Set());
const stateKey = (t: StampedTeam, chars: Record<string, any>): string => `${t.id}@${triedAt(t, chars)}`;

/** The teams the notice has nothing to say about while the switch is on: they follow by themselves, are asked about, or
 *  were undone. One that could not be brought up to date is not among them. */
export function takenCareOf(teams: readonly StampedTeam[], chars: Record<string, any>, rec: FollowHistory): Set<string> {
  const follows = followable(teams, chars, rec).filter((t) => !couldNot.value.has(stateKey(t, chars)));
  return new Set([...follows, ...toAskAbout(teams, chars, rec)].map((t) => t.id).concat([...answered.value.keys()], teams.filter((t) => t.held === "undone").map((t) => t.id)));
}

/** What the last pass did, said once on the next page that lists teams: which teams, why each, and those that did not come
 *  out, each with its reason. */
export const followed = shallowRef<{ ids: string[]; causes: string[]; left: LeftOut[] } | null>(null);
export const following = ref(false);
export interface LeftOut {
  id: string;
  why: string;
  /** it will not come out at this engine and account; without it, it only did not work out this time */
  final?: true;
}
/** the teams the last pass was given and did not bring up to date */
let left: LeftOut[] = [];

/** "3 actions changed, rotation 24.5 s to 26.1 s, enemy settings changed" */
export function movedText(row: SyncTeamReport): string {
  const parts = [
    row.deltas.length ? `${row.deltas.length} ${row.deltas.length === 1 ? "action" : "actions"} changed` : "",
    row.durationDelta ? row.durationDelta.from == null ? `rotation time set to ${row.durationDelta.to} s` : `rotation ${row.durationDelta.from} s to ${row.durationDelta.to} s` : "",
    row.enemyDeltas.length ? "enemy settings changed" : "",
  ].filter(Boolean);
  return parts.join(", ") || "read again, the rotation is the same";
}

const causeOf = (team: StampedTeam, state: TeamState, chars: Record<string, any>): string => {
  if (state === "behind-account") return accountMoveText([team], chars);
  if (state !== "behind-engine") return "you let it follow your account";
  const day = ENGINE_UPDATES[WUWA_CALC_COMMIT];
  return `Team rankings' update${day ? ` of ${updateDayText(day)}` : ""}`;
};

const OPEN = "open in another tab of this browser";

/** Why a pass wrote nothing at all: no room for the way back, wuwa_calc did not start, or another sync was at it, in another
 *  tab or by hand. */
type Stuck = "full" | "engine" | "busy";
export const stuck = ref<Stuck | null>(null);

const existing = (): Set<string> => new Set(store().teams.map((t) => t.id));

/** the last pass left a team out because it was open somewhere: it has its turn once it is closed */
let leftOpen = false;

/** One pass over these teams (default: every team that follows). Resolves to the ids it rewrote. */
export async function followNow(options: { ids?: readonly string[]; client?: SyncClient; signal?: AbortSignal } = {}): Promise<string[]> {
  if (!isBetaStillOn("followTeams")) return [];
  if (following.value || syncState.syncing.value || syncState.question.value) {
    stuck.value = "busy";
    return [];
  }
  following.value = true;
  leftOpen = false;
  const stop = new AbortController();
  syncState.stopFollowing.value = () => stop.abort();
  const signal = options.signal ? AbortSignal.any([options.signal, stop.signal]) : stop.signal;
  let trying: string[] = [];
  left = [];
  const gaveUp = (why: Stuck): void => {
    stuck.value = why;
    couldNot.value = new Set([...couldNot.value, ...trying]);
  };
  try {
    // the teams that are open are looked up before the work, and again right before the write
    const shut = await openTeamIds();
    const chars = characters();
    const asked = options.ids ? new Set(options.ids) : null;
    const list = keptTeams(store().teams as StampedTeam[], chars).teams.filter(({ team }) => !shut.has(team.id));
    const due = new Set(followable(store().teams as StampedTeam[], chars, readHistory()).map((t) => t.id));
    leftOpen = [...due].some((id) => shut.has(id));
    const doing = list.filter(({ team, state }) => (asked ? asked.has(team.id) && state !== "edited" : due.has(team.id)));
    left = (options.ids ?? []).filter((id) => shut.has(id)).map((id) => ({ id, why: OPEN }));
    if (!doing.length) return [];
    const causes = new Map(doing.map(({ team, state }) => [team.id, causeOf(team, state, chars)]));
    const tried = new Map(doing.map(({ team }) => [team.id, triedAt(team, chars)]));
    trying = doing.map(({ team }) => stateKey(team, chars));
    const { commitStaged, oneAtATime, stageTeams } = await import("./runSync");
    return await oneAtATime(async () => {
      const staged = await stageTeams({ ids: [...causes.keys()], subs: "mine", signal, client: options.client });
      const openNow = await openTeamIds();
      if (signal.aborted) stuck.value = "busy";
      if (signal.aborted || !isBetaStillOn("followTeams")) return [];
      // a team opened meanwhile is left for the next pass
      leftOpen ||= staged.report.teams.some((r) => openNow.has(r.id));
      left.push(...staged.report.teams.filter((r) => openNow.has(r.id)).map((r) => ({ id: r.id, why: OPEN })));
      staged.report.teams = staged.report.teams.filter((r) => !openNow.has(r.id));
      const at = Date.now();
      const was = new Map(staged.before.map((t) => [t.id, t as any]));
      for (const t of staged.after as any[]) if (t.syncedAt && t.syncedAt !== was.get(t.id)?.syncedAt) t.followedAt = t.syncedAt;
      const raw = readHistory();
      let changed: string[] = [];
      let report = staged.report;
      try {
        report = await commitStaged(staged, (writing) => {
          const moved = writing.filter((w) => (w.after as any).followedAt && (w.after as any).followedAt !== (w.before as any).followedAt);
          changed = moved.map((w) => w.after.id);
          if (!moved.length) return;
          const rows = new Map(staged.report.teams.map((r) => [r.id, r]));
          const next = changedHistory(raw, existing(), (teams) => {
            for (const w of moved) teams[w.after.id] = withChange(teams[w.after.id], { at, cause: causes.get(w.after.id)!, moved: movedText(rows.get(w.after.id)!) }, w.before, contentHash(w.after));
          });
          // no room for the way back: nothing is written
          if (!saveHistory(next)) throw new Error("no room");
        });
      } catch {
        if (changed.length) saveHistory(raw);
        gaveUp("full");
        return [];
      }
      // a team that did not come out is not tried again at this engine and account: the notice says it is behind
      // ("skipped": the engine has no team of these three any more)
      const failed = staged.report.teams.filter((r) => r.status === "failed" || r.status === "skipped");
      if (failed.length) saveHistory(changedHistory(readHistory(), existing(), (teams) => {
        for (const r of failed) teams[r.id] = { ...(teams[r.id] ?? { changes: [] }), tried: tried.get(r.id)! };
      }));
      const never = new Set(failed.map((r) => r.id));
      left.push(...report.teams.filter((r) => r.status === "failed" || r.status === "skipped").map((r) => ({ id: r.id, why: r.reason ?? "it could not be read", ...(never.has(r.id) ? { final: true as const } : {}) })));
      stuck.value = null;
      couldNot.value = new Set([...couldNot.value].filter((k) => !trying.includes(k)));
      if (changed.length) followed.value = { ids: changed, causes: changed.map((id) => causes.get(id)!), left };
      return changed;
    });
  } catch (err) {
    // no engine, another tab at it, or a sync by hand: the teams stay as they were
    if (signal.aborted || (err as Error)?.name === "SyncBusy") stuck.value = "busy";
    else gaveUp("engine");
    return [];
  } finally {
    following.value = false;
    syncState.stopFollowing.value = null;
  }
}

/** What became of an answer. "full": the browser would not keep it. */
export type AskAnswer = { done: string[]; left: LeftOut[]; stuck: Stuck | null };

/** The player's answer about teams from before the stamps or from a file. */
export async function answerAsk(ids: readonly string[], yes: boolean, client?: SyncClient): Promise<AskAnswer> {
  if (!isBetaStillOn("followTeams")) return { done: [], left: [], stuck: null };
  if (!yes) {
    if (await holdTeams(ids, "no")) return { done: [], left: [], stuck: null };
    remember(ids, "no");
    return { done: [], left: [], stuck: "full" };
  }
  // a pass by itself may be at it: the answer has its turn after that
  if (following.value) await new Promise<void>((resolve) => watch(following, (now) => !now && resolve(), { once: true, flush: "sync" }));
  stuck.value = null;
  const done = await followNow({ ids, client });
  // those that did not come out are not asked about again; what only did not work out this time is, on the next page
  const failed = left.filter((l) => l.final).map((l) => l.id);
  if (failed.length) {
    const rec = readHistory();
    saveHistory({ ...changedHistory(rec, existing(), () => {}), asked: [...new Set([...rec.asked, ...failed])] });
  }
  const isWritten = (id: string): boolean => Boolean((store().teams as StampedTeam[]).find((t) => t.id === id)?.generatedAs);
  remember(ids.filter((id) => !done.includes(id) && !failed.includes(id) && !isWritten(id)), "later");
  return { done, left, stuck: stuck.value };
}

export type UndoAnswer = "undone" | "gone" | "edited" | "full";

/** Puts a team back as it was before its newest change; it then stays so until a sync by hand. */
export async function undoFollow(id: string): Promise<UndoAnswer> {
  const { putTeamBack } = await import("./undoFollow");
  return putTeamBack(id);
}

/** Watches the account and the teams while a page that lists teams is open; returns the way to stop. The work starts when
 *  the browser is idle and the tab in view. */
export function keepFollowing(client?: SyncClient): () => void {
  refreshHistory();
  if ([...answered.value.values()].includes("later")) answered.value = new Map([...answered.value].filter(([, as]) => as === "no"));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let idle: number | undefined;
  let stopped = false;
  const clear = (): void => {
    clearTimeout(timer);
    if (idle !== undefined) globalThis.cancelIdleCallback?.(idle);
    idle = undefined;
  };
  const run = (): void => {
    if (stopped || document.visibilityState !== "visible") return; // back in view: `onVisible` asks again
    // a pass, a sync by hand or its question is at it: what became due meanwhile has its turn after that
    if (following.value || syncState.syncing.value || syncState.question.value) return soon(SETTLE_MS);
    void followNow({ client }).then(() => {
      if (!stopped && leftOpen) soon(SETTLE_MS);
    });
  };
  const whenIdle = (): void => {
    if (typeof requestIdleCallback === "function") idle = requestIdleCallback(run, { timeout: 4000 });
    else timer = setTimeout(run, 500);
  };
  const soon = (ms: number): void => {
    clear();
    timer = setTimeout(whenIdle, ms);
  };
  // what is due, by name and state: an echo swap or a rename starts nothing
  const due = computed(() => (isBetaOn("followTeams") ? followable(store().teams as StampedTeam[], characters(), history.value).map((t) => `${t.id}@${triedAt(t, characters())}`).join(";") : ""));
  const unwatch = watch(due, (now) => (now ? soon(SETTLE_MS) : clear()));
  const onVisible = (): void => {
    if (document.visibilityState === "visible" && due.value) soon(0);
  };
  const onStorage = (e: StorageEvent): void => {
    if (e.key === HISTORY_KEY || e.key === null) refreshHistory();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("storage", onStorage);
  if (due.value) soon(0);
  return () => {
    stopped = true;
    clear();
    unwatch();
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("storage", onStorage);
  };
}
