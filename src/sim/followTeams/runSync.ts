// Wuthering Tools+: bring saved teams up to date from any page (batch 36). Sync my teams used to need /rankings: its rows,
// its worker pool and its filters. Here the same loop (rankings/syncTeams.ts `runSync`) runs on the shared solver
// (engine/rileyClient.ts): solve each team's three at the account, one traced run, the same mapper. The result equals the
// page's own sync field for field (measured 2026-12-24 on the seven generated teams of an export: actions, enemy, time,
// names, handoffs, descriptions; 0.15 to 0.6 s a team, a message of 10 to 48 KB).
//
// The work and the write are apart. `stageTeams` works on copies and writes nothing, so a closed tab, an engine that does
// not start or an abort leaves every team as it was. `commitStaged` then looks at the store and at what the browser holds
// again, leaves out a team that was deleted, edited or whose resonators changed while it was worked out, writes the rest
// in one go, and takes it all back if the browser refused to store it.
import { nextTick } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { rileyAccountForTeam, rileyAccountOf } from "../engine/rileyAccount";
import { rileyClient, type RileyClient } from "../engine/rileyClient";
import type { RileyAccount, RileyPick, SubsMode } from "../engine/rileyRun";
import { prepareTracedTeam } from "../rankings/importFromRankings";
import { runSync, type SolvedBest, type SyncReport, type SyncTeamReport, type TeamLike } from "../rankings/syncTeams";
import { SyncRefused, teamFingerprint } from "../rankings/syncUndo";
import { writePreparedTeam } from "../rankings/writePrepared";
import { accountStoresRefused } from "../storage/persistGuard";
import { accountStampOf } from "../syncNotice/teamState";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type SyncClient = Pick<RileyClient, "teams" | "solveMine" | "importRun">;

export interface StageOptions {
  /** the team ids to bring up to date; every other generated team is left alone and says so in the report */
  ids: readonly string[];
  subs?: SubsMode;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  client?: SyncClient;
}

export interface Staged {
  report: SyncReport;
  /** the teams as they were when the work began, and as a sync leaves them; same order */
  before: TeamLike[];
  after: TeamLike[];
  /** per team id, its members' state in the account when the work began */
  stamps: Record<string, string>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Works the teams out at the account as it is now. Reads the stores once, writes nothing. */
export async function stageTeams(options: StageOptions): Promise<Staged> {
  const client = options.client ?? rileyClient();
  const subs = options.subs ?? "mine";
  const wanted = new Set(options.ids);
  const characters = clone(useCharacterStore().characters) as Record<string, any>;
  const inventory = useInventoryStore() as unknown as { echoes: unknown[]; equipped: Record<string, unknown> };
  const teams = clone(useTeamRotationsStore().teams) as unknown as TeamLike[];
  const worn = { echoes: clone(inventory.echoes ?? []), equipped: clone(inventory.equipped ?? {}) };
  const base = rileyAccountOf(characters, worn, teams as any[]);

  const rileyTeams: Record<string, Array<{ name: string }>> = Object.fromEntries((await client.teams(options.signal)).map((t: any) => [t.key, t.members]));
  const chosen = teams.filter((t) => wanted.has(t.id));
  const after = clone(chosen);
  let done = 0;
  // each team at the builds it plays (`rileyAccountForTeam`), as its figures on every page: the open ones for most, and
  // those teams are solved together
  const groups = new Map<string, { account: RileyAccount; teams: TeamLike[] }>();
  for (const team of chosen) {
    const account = rileyAccountForTeam(team, characters, worn, teams as any[], { auto: autoTeamBuffs.value, base });
    const key = `${account.key}|${account.buildsKey}|${account.gearKey}`;
    const group = groups.get(key) ?? { account, teams: [] };
    group.teams.push(team);
    groups.set(key, group);
  }
  const syncAt = (account: RileyAccount, list: TeamLike[]): Promise<SyncReport> => {
    const run = { account, subs, signal: options.signal };
    return runSync({
      teams: list,
      rileyTeams,
      solveBest: async (keys) => {
        const solved = await client.solveMine(keys, run);
        // a composition the engine stopped: that saved team fails with its words, unless another variant of the three runs
        return new Map(
          solved.map((s): [string, SolvedBest | null] => [
            s.teamKey,
            s.best ? { total: s.best.total, dpr: s.best.dpr ?? null, ref: { teamKey: s.teamKey, picks: s.best.picks } } : s.reason === "error" && s.message ? { total: 0, ref: new Error(s.message) } : null,
          ]),
        );
      },
      importInto: async (team, best) => {
        options.signal?.throwIfAborted();
        options.onProgress?.(done, chosen.length);
        if (best.ref instanceof Error) throw best.ref;
        const { teamKey, picks } = best.ref as { teamKey: string; picks: RileyPick[] };
        const prepared = await prepareTracedTeam(await client.importRun(teamKey, picks, run), subs);
        done += 1;
        return writePreparedTeam(after, characters, team.id, prepared);
      },
    });
  };
  const reports: SyncReport[] = [];
  for (const g of groups.size ? groups.values() : [{ account: base, teams: [] }]) reports.push(await syncAt(g.account, g.teams));
  options.signal?.throwIfAborted();
  const report = inOrder(reports, chosen);
  report.subs = subs;
  return { report, before: chosen, after, stamps: Object.fromEntries(chosen.map((t) => [t.id, accountStampOf(t, characters)])) };
}

/** One report of the groups' reports, its rows as the teams stand in the list. */
function inOrder(reports: readonly SyncReport[], teams: readonly TeamLike[]): SyncReport {
  const place = new Map(teams.map((t, i) => [t.id, i]));
  const rows = reports.flatMap((r) => r.teams).sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0));
  const sum = (key: "updated" | "unchanged" | "skipped" | "failed"): number => reports.reduce((n, r) => n + r[key], 0);
  return { ...reports[0]!, teams: rows, updated: sum("updated"), unchanged: sum("unchanged"), skipped: sum("skipped"), failed: sum("failed") };
}

/** What a sync writes of a team; its pins, its status and its place in the list stay the player's. */
const FIELDS = ["characterIds", "actions", "enemyConfig", "duration", "name", "description", "handoffs", "syncedAt", "followedAt", "wuwaCalcCommit", "generatedAs", "accountStamp", "fromFile", "held"] as const;

export function writeFields(target: Record<string, any>, from: Record<string, any>): void {
  for (const key of FIELDS) {
    if (from[key] === undefined) delete target[key];
    else target[key] = clone(from[key]);
  }
}

/** The teams the browser holds, by id: another tab may have written one this tab has not heard of yet. */
function storedTeams(): Map<string, TeamLike> | null {
  try {
    const raw = localStorage.getItem("teamRotations");
    return raw ? new Map((JSON.parse(raw).teams as TeamLike[]).map((t) => [t.id, t])) : null;
  } catch {
    return null;
  }
}

/** Why a team worked out a moment ago is not written after all; null when it still is as it was. */
export function whyLeft(staged: Staged, id: string, now: { teams: readonly TeamLike[]; stored: Map<string, TeamLike> | null; characters: Record<string, any> }): string | null {
  const before = staged.before.find((t) => t.id === id)!;
  const team = now.teams.find((t) => t.id === id);
  if (!team || (now.stored && !now.stored.has(id))) return "deleted while it was brought up to date";
  const same = (t: TeamLike): boolean => teamFingerprint(clone(t)) === teamFingerprint(before);
  if (!same(team) || (now.stored && !same(now.stored.get(id)!))) return "changed while it was brought up to date, so it stays as you left it";
  if (accountStampOf(team, now.characters) !== staged.stamps[id]) return "its resonators changed in your account meanwhile: sync once more";
  return null;
}

/** Writes the staged teams. `first` runs between the last look and the first write, with the teams about to be written:
 *  the place to store a way back (it throws to refuse). Teams left out are "failed" in the report, with why. */
export async function commitStaged(staged: Staged, first?: (writing: Array<{ before: TeamLike; after: TeamLike }>) => void): Promise<SyncReport> {
  const store = useTeamRotationsStore() as unknown as { teams: TeamLike[]; $patch: (fn: (s: { teams: TeamLike[] }) => void) => void };
  const now = { teams: store.teams, stored: storedTeams(), characters: useCharacterStore().characters as Record<string, any> };
  const rows = staged.report.teams.map((row): SyncTeamReport => {
    if (row.status === "skipped" || row.status === "failed") return row;
    const why = whyLeft(staged, row.id, now);
    return why ? { ...row, status: "failed", reason: why, newName: null, deltas: [], enemyDeltas: [], durationDelta: null } : row;
  });
  const count = (s: string): number => rows.filter((r) => r.status === s).length;
  const report: SyncReport = { ...staged.report, teams: rows, updated: count("updated"), unchanged: count("unchanged"), skipped: count("skipped"), failed: count("failed") };
  const writing = rows
    .filter((r) => r.status === "updated" || r.status === "unchanged")
    .map((r) => ({ before: staged.before.find((t) => t.id === r.id)!, after: staged.after.find((t) => t.id === r.id)! }));
  if (!writing.length) return report;
  first?.(writing);
  const put = (side: "before" | "after"): void =>
    store.$patch((state) => {
      for (const w of writing) {
        const team = state.teams.find((t) => t.id === w.before.id);
        if (team) writeFields(team, w[side]);
      }
    });
  put("after");
  await nextTick();
  if (accountStoresRefused()) {
    put("before");
    await nextTick();
    throw new SyncRefused();
  }
  return report;
}

/** Another tab, or this one, is at it already. */
export class SyncBusy extends Error {
  constructor() {
    super("Your teams are being brought up to date in another tab of this browser. Try again in a moment.");
    this.name = "SyncBusy";
  }
}

const LOCK = "wt-teams-sync";
let busyHere = false;

/** One sync at a time over every tab. `waitMs` 0: give up at once when one is running. */
export async function oneAtATime<T>(run: () => Promise<T>, waitMs = 0): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (locks) {
    const got = Symbol();
    let started = false;
    try {
      const out = await locks.request(LOCK, waitMs ? { signal: AbortSignal.timeout(waitMs) } : { ifAvailable: true }, async (lock) => {
        if (!lock) return got;
        started = true;
        return run();
      });
      if (out === got) throw new SyncBusy();
      return out as T;
    } catch (e) {
      // the wait ran out: this tab never had its turn
      if (!started && !(e instanceof SyncBusy)) throw new SyncBusy();
      throw e;
    }
  }
  if (busyHere) throw new SyncBusy();
  busyHere = true;
  try {
    return await run();
  } finally {
    busyHere = false;
  }
}
