// Wuthering Tools+ "Sync my teams", from any page (batch 36; before, it lived in the rankings bar and needed that page):
// the question, the run (followTeams/runSync.ts), its Undo (syncUndo.ts, /build-team's pattern) and the loop times it
// fills in on the members' own rotations (rotationDurations.ts). The state is in syncNotice/syncState.ts, so the bar on
// /rankings and the notice on /teams and /account show the same sync.
import { useConfirm } from "../../composables/useConfirm";
import { useToast } from "../../composables/useToast";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { spreadLabel } from "../display/numberBasis";
import { isBetaOn } from "../beta/useBeta";
import { holdTeams, liftHolds } from "../followTeams/hold";
import { commitStaged, oneAtATime, stageTeams, type SyncClient } from "../followTeams/runSync";
import { parsePresetName } from "../presets/presetName";
import { markHandledNow, markPutBack } from "../syncNotice/keptNotice";
import { plural, syncState, type SyncChoice, type SyncSubs } from "../syncNotice/syncState";
import { teamStateOf } from "../syncNotice/teamState";
import { planRotationDurations, readDurationUndo, revertRotationDurations, rotationsWithDurations, saveDurationUndo, type DurationFill, type DurationPlan } from "./rotationDurations";
import { isWuwaCalcTeam, type SyncReport, type TeamLike } from "./syncTeams";
import { applySyncUndo, fillsToUndo, readSyncUndo, saveSyncUndo, settleSyncUndo, syncWithUndo, type SyncUndoRecord } from "./syncUndo";

/* eslint-disable @typescript-eslint/no-explicit-any */
const S = syncState;
const teamStore = (): { teams: TeamLike[]; $patch: (fn: (s: { teams: TeamLike[] }) => void) => void } => useTeamRotationsStore() as never;
const characters = (): Record<string, any> => useCharacterStore().characters as Record<string, any>;
const teamsNow = (): TeamLike[] => JSON.parse(JSON.stringify(teamStore().teams ?? []));
const titleOf = (name: string): string => parsePresetName(name).title || name;
const emptyReport = (at = new Date().toISOString()): SyncReport => ({ at, cost: "mine", teams: [], updated: 0, unchanged: 0, skipped: 0, failed: 0 });

/** The last sync's Undo. One still pending was cut short (the tab closed part-way): settled here from what it left. */
export function readStoredUndo(): void {
  if (S.syncing.value || S.report.value) return;
  const rec = readSyncUndo();
  if (!rec?.pending) return void (S.undoRecord.value = rec);
  const settled = settleSyncUndo(rec, teamStore().teams ?? []);
  saveSyncUndo(settled);
  S.undoRecord.value = settled;
}

/** Which teams? Those the player edited stand unticked. Null: not now. */
function askWhich(ours: TeamLike[], own: number, subs: SyncSubs): Promise<string[] | null> {
  const teams = ours.map((t): SyncChoice => {
    const state = teamStateOf(t, characters());
    return { id: t.id, title: titleOf(t.name), edited: state === "edited", unknown: !t.generatedAs };
  });
  S.question.value?.answer(null);
  return new Promise((resolve) => {
    S.question.value = {
      teams,
      own,
      spread: spreadLabel(subs),
      answer: (ids) => {
        S.question.value = null;
        resolve(ids);
      },
    };
  });
}

export interface SyncOptions {
  /** the solver to ask; a test hands in its own */
  client?: SyncClient;
}

/** Asks, then brings the ticked teams up to date in place. True when a sync ran to its end. */
export async function syncMyTeams(subs: SyncSubs = "mine", options: SyncOptions = {}): Promise<boolean> {
  if (S.syncing.value) return false;
  const { showToast } = useToast();
  const list = teamStore().teams ?? [];
  const ours = list.filter(isWuwaCalcTeam);
  if (!ours.length) {
    showToast("No wuwa_calc team to sync yet: import one from a team's rotation page, or add a wuwa_calc preset under Teams.", "info", 7000);
    return false;
  }
  const ids = await askWhich(ours, list.length - ours.length, subs);
  if (!ids?.length || S.syncing.value) return false;
  S.syncing.value = true;
  S.stopFollowing.value?.();
  S.progress.value = { done: 0, total: ids.length };
  S.syncError.value = null;
  S.undone.value = null;
  S.undoRecord.value = null; // an Undo of the last sync while this one writes would put back the wrong teams
  try {
    await oneAtATime(async () => {
      const staged = await stageTeams({ ids, subs, client: options.client, onProgress: (done, total) => (S.progress.value = { done, total }) });
      // the teams as they are now, not as the question found them: the Undo would put their old members back
      const run = await syncWithUndo(teamsNow(), () => commitStaged(staged), teamsNow);
      liftHolds(ids);
      leftAlone(run.report, list, ids);
      S.report.value = run.report;
      let rec = run.undo;
      let kept = !rec || run.stored;
      // a sync that rewrote no team keeps the last one's Undo, with the times that one filled (a cut one's are not known)
      const filled = fillLoopTimes(run.after, run.carried && !rec?.cut ? undoFills(rec!) : []);
      S.durations.value = filled.plan;
      if (filled.plan.fills.length && (!rec || rec.cut)) {
        // the question promises an Undo: a sync that rewrote no team but filled loop times gets one too, with no team in
        // it (or the carried one, which now knows its times)
        rec = rec ? { ...rec, cut: undefined } : { v: 1, at: new Date().toISOString(), before: [], after: {} };
        kept = saveSyncUndo(rec);
      }
      S.undoRecord.value = rec;
      memoryFills = rec ? { at: rec.at, fills: filled.fills } : null;
      markHandledNow(teamStore().teams as any[], characters());
      if (rec && (!kept || !filled.stored)) showToast("Synced. Undo sync lasts this visit only: this browser's storage is full and refused to keep it. Delete some versions in Build history to make room.", "warning", 9000);
    }, 20000);
    return true;
  } catch (err) {
    S.undoRecord.value = readSyncUndo();
    S.syncError.value = err instanceof Error ? err.message : String(err);
    S.report.value ??= emptyReport();
    showToast(S.syncError.value, "error", 8000);
    return false;
  } finally {
    S.syncing.value = false;
    S.progress.value = null;
  }
}

/** The teams this sync did not touch, in its report: the player's own, and those not ticked. */
function leftAlone(report: SyncReport, list: readonly TeamLike[], ids: readonly string[]): void {
  const done = new Set([...ids, ...report.teams.map((t) => t.id)]);
  for (const t of list) {
    if (done.has(t.id)) continue;
    const reason = !isWuwaCalcTeam(t) ? "your own team: only teams from Team rankings are synced" : teamStateOf(t, characters()) === "edited" ? "edited by you and not ticked: left as it is" : "not ticked: left as it is";
    report.teams.push({ id: t.id, name: t.name, newName: null, status: "skipped", reason, rileyKey: null, total: null, deltas: [], enemyDeltas: [], durationDelta: null, enemy: {}, members: [] });
    report.skipped += 1;
  }
}

/** Asks first, as /build-team's Undo does: the record outlives a reload, so the press can come long after the sync. */
export async function undoLastSync(): Promise<void> {
  const rec = S.undoRecord.value;
  if (!rec) return;
  const { confirm } = useConfirm();
  const n = rec.before.length;
  const fills = undoFills(rec);
  const loops = fills.length;
  const loopTimes = plural(loops, "rotation time");
  const ok = await confirm(
    n
      ? `Put ${plural(n, "team")} back as ${n === 1 ? "it was" : "they were"} before the last sync? A team you edited since the sync stays as it is.${loops ? ` The ${loopTimes} it added to your member loops ${loops === 1 ? "comes" : "come"} back out too.` : ""}`
      : `Take the ${loopTimes} the last sync added back out of your member loops? It rewrote no team, and a time you changed since stays as it is.`,
    {
      title: "Undo the last sync",
      items: rec.before.slice(0, 8).map((t) => titleOf(t.name)).concat(n > 8 ? [`+${n - 8} more`] : []),
      confirmLabel: !n ? "Take out" : n === 1 ? "Put it back" : `Put ${n} back`,
    },
  );
  if (!ok || S.undoRecord.value !== rec) return;
  const out = applySyncUndo(teamStore().teams ?? [], rec);
  const byId = new Map(out.teams.map((t) => [t.id, t]));
  teamStore().$patch((state) => {
    for (const id of out.restored) {
      const i = state.teams.findIndex((t) => t.id === id);
      if (i >= 0) state.teams.splice(i, 1, byId.get(id)!);
    }
  });
  S.undoRecord.value = null;
  saveSyncUndo(null);
  S.undone.value = { restored: out.restored.length, kept: out.kept, loops: unfillLoopTimes(fillsToUndo(fills, rec, out)) };
  S.report.value ??= emptyReport(rec.at);
  // behind again by the player's own choice: the notice does not say so, and with the beta on they do not follow by themselves
  if (isBetaOn("followTeams")) await holdTeams(out.restored, "undone");
  markPutBack((teamStore().teams as any[]).filter((t) => out.restored.includes(t.id)), characters());
}

export function closeSyncReport(): void {
  S.report.value = null;
  S.undone.value = null;
  S.durations.value = null;
  S.syncError.value = null;
}

// member loops saved from a wuwa_calc team before loops carried a rotation time (rotationDurations.ts): the sync gives
// them the synced team's seconds, and its Undo takes them back out
/** this visit's filled times, for the record they belong to: what the browser refused to store is still here */
let memoryFills: { at: string; fills: DurationFill[] } | null = null;
/** The times an Undo takes out: none for a record cut short (it never reached them). */
const undoFills = (rec: SyncUndoRecord): DurationFill[] => (rec.cut ? [] : memoryFills?.at === rec.at ? memoryFills.fills : readDurationUndo());

/** Fills the times; `carry`: the last sync's, still this Undo's. `stored`: the Undo of the times reached the browser. */
function fillLoopTimes(after: TeamLike[], carry: readonly DurationFill[] = []): { plan: DurationPlan; fills: DurationFill[]; stored: boolean } {
  const store = useCharacterStore();
  const chars = characters();
  const plan = planRotationDurations(chars, after);
  for (const id of new Set(plan.fills.map((f) => f.characterId))) {
    store.setCharacterRotations(id, rotationsWithDurations(chars[id]?.rotations ?? [], plan.fills.filter((f) => f.characterId === id)));
  }
  const fills = [...carry.filter((c) => !plan.fills.some((f) => f.characterId === c.characterId && f.rotationId === c.rotationId)), ...plan.fills];
  return { plan, fills, stored: saveDurationUndo(fills) };
}

/** Takes these filled times back out; how many it took (a time the player changed since stays). */
function unfillLoopTimes(fills: readonly DurationFill[]): number {
  const store = useCharacterStore();
  const chars = characters();
  let taken = 0;
  for (const id of new Set(fills.map((f) => f.characterId))) {
    if (!chars[id]) continue;
    const rotations: any[] = chars[id].rotations ?? [];
    const next = revertRotationDurations(rotations, fills.filter((f) => f.characterId === id));
    taken += next.filter((r, i) => r !== rotations[i]).length;
    store.setCharacterRotations(id, next);
  }
  saveDurationUndo(null);
  memoryFills = null;
  return taken;
}
