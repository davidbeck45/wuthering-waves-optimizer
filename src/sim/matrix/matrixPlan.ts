// Wuthering Tools+ — the Endstate Matrix plan: out of the teams an account can field, the set whose damage adds up to
// the most while nobody's Vigor is overspent. Pure and deterministic: no Vue, no stores, no engine.
//
// The mode's rules, in the game's own words (the Endstate Matrix event page, version 3.5 patch notes):
//   - three Resonators a team; "Each time a Resonator participates in a challenge, 1 point of Vigor is consumed.
//     Resonators with 0 Vigor cannot be deployed."
//   - "one Resonator will be selected as the Emergency Agent per Phase, gaining an additional point of Vigor"
//   - Stability Accords: "A maximum of three teams can be deployed"; Singularity Expansion: "The number of deployable
//     teams is unlimited" — and "Vigor is calculated separately" for the two
//   - "The final score is calculated based on the damage dealt"
// So the plan is a packing: teams as items, each member's Vigor as a capacity, damage as the weight. Who has two
// Vigor comes from Riley's roster pages (`RosterEntry.vigor`); the four Rover forms are one Resonator, one pool.
//
// The packing itself is Riley31415's (vendor/wuwa_calc/src/solve/packing.ts `accountGains`: exact, a branch-and-bound
// on the LP relaxation), handed in as `pack` so this file loads no engine: the page imports his module, Node loads it
// from the submodule, a test may hand in a brute force. What this file adds around it: Vigor pools from app keys, the
// Emergency Agent, a team limit, teams the player pinned or ruled out, resonators left out, and the bench.
import type { EnergyFloor, MineSolve } from "../engine/rileyRun";
import { MATRIX_DAMAGE, matrixReach, scoreOfDpr, type MatrixReach } from "./matrixScore";

/** One member of a candidate team, as the solve dressed them at the account. */
export interface MatrixMember {
  /** Riley's resonator name and this app's character key */
  name: string;
  appKey: string;
  mainDps: boolean;
  sequence: number;
  weapon: string;
  refinement: number;
  /** `mine` ran a stand-in: the weapon the player wears is not on this loadout's list */
  weaponApproximated: boolean;
  /** their Matrix Buff is on in this figure */
  matrix: boolean;
  /** the figure read their own echoes (the account's build of them); false: nothing of theirs was imported, so
   *  they ran Riley's standard spread (ChemX32) — a build the player still has to farm */
  ownEchoes: boolean;
  /** their share of the team's damage, 0–1 */
  share: number;
}

/** A team the account can field: the best loadout variant of one trio. */
export interface MatrixTeam {
  /** the trio, whoever sits where: the app keys sorted and joined with "+" */
  id: string;
  /** his team key and row key at this engine commit (a link, never a thing to store by) */
  teamKey: string;
  rowKey: string;
  names: string[];
  appKeys: string[];
  /** Team Avg DPR with every Matrix Buff on: what the plan adds up */
  dpr: number;
  /** the same fight as team DPS (the 4-rotation fight's damage over its seconds, first cast to the last handoff) */
  dps: number;
  members: MatrixMember[];
  /** wuwa_calc's warning on the solved row (`MineSolve.best.warning`, his 20c7af0): the figures stand, but a member
   *  cannot fund the rotation as listed. Absent when the row has none */
  warning?: string;
  /** beside `warning`, where only the kit's own Energy Regen floor was missed (`EnergyFloor`, engine/rileyRun.ts) */
  warningFloor?: EnergyFloor;
}

/** An owned resonator of his list. */
export interface RosterEntry {
  name: string;
  appKey: string;
  /** Vigor before the Emergency Agent's extra point */
  vigor: 1 | 2;
}

export interface PlanOptions {
  /** app key of the phase's Emergency Agent (+1 Vigor), or null */
  emergency?: string | null;
  /** app keys left out of every team */
  exclude?: readonly string[];
  /** team ids that must be fielded, in the order the player pinned them */
  pinned?: readonly string[];
  /** team ids never fielded */
  banned?: readonly string[];
  /** Stability Accords: 3. Null or absent: no limit (Singularity Expansion) */
  maxTeams?: number | null;
  /** a plan asked for its total only (the re-plans behind `excludedCost` and `worthOf`): it replans nothing itself */
  bare?: boolean;
}

/** Riley's packing (solve/packing.ts): `teams` by member index with whole-number weights, `groupOf` the Vigor group
 *  of each index, `capacity` per group, `owned` who may be fielded. */
export interface PackTeam {
  members: readonly number[];
  weight: number;
}
export interface PackResult {
  total: number;
  chosen: number[];
  /** per index: owned, what the total loses without them; not owned, what it gains with them */
  gains: number[];
}
/* eslint-disable no-unused-vars -- the parameters of a function type */
export type Packer = (teams: PackTeam[], groupOf: readonly number[], capacity: readonly number[], owned: readonly boolean[]) => PackResult;
/* eslint-enable no-unused-vars */

export interface PlannedTeam extends MatrixTeam {
  pinned: boolean;
}

export interface BenchEntry {
  name: string;
  appKey: string;
  /** Vigor they have in this plan, and how much of it the plan spends */
  vigor: number;
  used: number;
  /** why Vigor is left: the player left them out, wuwa_calc lists no team of theirs the account can field (or every
   *  one is ruled out), every team of theirs needs someone the player left out, the team limit is reached, or no
   *  team of theirs fits the Vigor the plan leaves */
  reason: "excluded" | "noTeam" | "partnerOut" | "limit" | "spent";
}

/** who of the bench can give Computational Support (4.0): 5★s whose Vigor the plan leaves whole */
// eslint-disable-next-line no-unused-vars -- the parameter of a function type
export const supportReady = (bench: readonly BenchEntry[], rarityOf: (appKey: string) => number): BenchEntry[] => bench.filter((b) => b.used === 0 && rarityOf(b.appKey) === 5);

/** Why a pin is not fielded: the check has no such team (any more), the player also ruled it out, a member is left
 *  out, the team limit was reached by earlier pins, or an earlier pin spent a member's Vigor. */
export type PinDrop = "gone" | "banned" | "excluded" | "limit" | "vigor";

export interface MatrixPlan {
  /** strongest first */
  teams: PlannedTeam[];
  /** the teams' DPR added up (Riley's "Account DPR") and the Neutral Matrix Score it reaches */
  total: number;
  score: number;
  reach: MatrixReach;
  vigor: { used: number; of: number };
  /** owned resonators with Vigor left, most Vigor left first */
  bench: BenchEntry[];
  /** per app key in a team the plan chose freely: what the total loses without them, the rest replanned around the
   *  gap. Riley's own figure, exact where nobody of a pinned team is concerned; a pinned team's members are in
   *  `worthPending` (leaving one of them out also lets the pin go: `worthOf` replans for it) */
  worth: Record<string, number>;
  worthPending: string[];
  /** per app key left out: what the total changes by with them back. Negative where a pinned team of theirs comes
   *  back with them and takes the place of stronger ones. Absent: no change */
  excludedCost: Record<string, number>;
  /** pins the plan could not honour, in the order given, and why each */
  droppedPins: string[];
  droppedWhy: Record<string, PinDrop>;
  /** the team limit in force, null for none */
  maxTeams: number | null;
}

/** The Vigor pool a resonator spends from: Rover's forms are one resonator (one pool, never two in a team). */
export const vigorPool = (appKey: string): string => (/^rover/i.test(appKey) ? "Rover" : appKey);

export const teamIdOf = (appKeys: readonly string[]): string => [...appKeys].sort().join("+");

/** The candidates out of a solve of every fieldable team key: per trio its best variant by Team Avg DPR (ties: the
 *  higher DPS, then his earlier key), strongest first. A team that did not solve, one a member of which the account
 *  does not own, and one whose figure is 0 are no candidates. */
export function matrixTeamsOf(solves: readonly MineSolve[]): MatrixTeam[] {
  const best = new Map<string, MineSolve>();
  const dprOf = (s: MineSolve): number => Math.floor(Number(s.best?.dpr ?? 0));
  for (const s of solves) {
    if (s.status !== "ok" || !s.best || !s.fieldable || s.appKeys.length !== 3 || !(dprOf(s) > 0)) continue;
    // two forms of the Rover are one resonator: no team of the game holds both (none of his does today; with the
    // Emergency Agent's extra point on the Rover the Vigor alone would let one through)
    if (new Set(s.appKeys.map(vigorPool)).size !== 3) continue;
    const id = teamIdOf(s.appKeys);
    const was = best.get(id);
    if (!was || dprOf(s) > dprOf(was) || (dprOf(s) === dprOf(was) && (s.best.total > was.best!.total || (s.best.total === was.best!.total && keyOrder(s.teamKey, was.teamKey) < 0)))) best.set(id, s);
  }
  return [...best.entries()]
    .map(([id, s]) => ({
      id,
      teamKey: s.teamKey,
      rowKey: s.best!.rowKey,
      names: [...s.names],
      appKeys: [...s.appKeys],
      dpr: dprOf(s),
      dps: s.best!.total,
      members: s.best!.members.map((m) => ({
        name: m.name,
        appKey: m.appKey,
        mainDps: m.mainDps,
        sequence: m.sequence,
        weapon: m.weapon,
        refinement: m.refinement,
        weaponApproximated: m.weaponApproximated,
        matrix: m.matrix,
        ownEchoes: m.subs === "mine",
        share: m.share,
      })),
      ...(s.best!.warning ? { warning: s.best!.warning } : {}),
      ...(s.best!.warning && s.best!.warningFloor ? { warningFloor: s.best!.warningFloor } : {}),
    }))
    .sort(byStrength);
}

/** Whose own Matrix Buff Riley's engine models, among the resonators of the candidate teams: a member's `matrix` is
 *  on in every Matrix solve where the kit carries a Matrix piece, so a resonator never seen with it has none in the
 *  engine (since his 87afee7: Cartethyia, Ciaccona, Lupa, Phrolova and Zani, whose pieces he commented out). App keys,
 *  each list sorted; Rover's forms stay apart (each form is its own kit). */
export function matrixBuffsOf(teams: readonly MatrixTeam[]): { modelled: string[]; none: string[] } {
  const seen = new Map<string, boolean>();
  for (const t of teams) for (const m of t.members) seen.set(m.appKey, (seen.get(m.appKey) ?? false) || m.matrix);
  const keys = [...seen.keys()].sort();
  return { modelled: keys.filter((k) => seen.get(k)), none: keys.filter((k) => !seen.get(k)) };
}

/** his keys are "t" + a number: by that number, so "t9" comes before "t10" */
const keyOrder = (a: string, b: string): number => {
  const na = Number(a.replace(/^\D+/, ""));
  const nb = Number(b.replace(/^\D+/, ""));
  return Number.isFinite(na) && Number.isFinite(nb) && na !== nb ? na - nb : a < b ? -1 : a > b ? 1 : 0;
};

const byStrength = (a: MatrixTeam, b: MatrixTeam): number => b.dpr - a.dpr || b.dps - a.dps || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Vigor per pool: 1, 2 for the roster's two-Vigor resonators, +1 for the Emergency Agent's pool. A resonator the
 *  roster does not list (a team member the account read without them) has 1. */
export function vigorOf(roster: readonly RosterEntry[], emergency: string | null | undefined): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of roster) out.set(vigorPool(r.appKey), Math.max(out.get(vigorPool(r.appKey)) ?? 0, r.vigor));
  if (emergency) out.set(vigorPool(emergency), (out.get(vigorPool(emergency)) ?? 1) + 1);
  return out;
}

/** What a team spends per pool. */
function spendOf(team: MatrixTeam): Map<string, number> {
  const out = new Map<string, number>();
  for (const k of team.appKeys) out.set(vigorPool(k), (out.get(vigorPool(k)) ?? 0) + 1);
  return out;
}

/** The plan. `teams` are the candidates (`matrixTeamsOf`), `roster` everyone the account owns. */
export function planMatrix(teams: readonly MatrixTeam[], roster: readonly RosterEntry[], pack: Packer, options: PlanOptions = {}): MatrixPlan {
  const excluded = new Set(options.exclude ?? []);
  const banned = new Set(options.banned ?? []);
  const limit = options.maxTeams != null && options.maxTeams > 0 ? Math.floor(options.maxTeams) : null;
  const capacity = vigorOf(roster, options.emergency ?? null);
  const capOf = (pool: string): number => capacity.get(pool) ?? 1;
  const byId = new Map(teams.map((t) => [t.id, t]));

  // 1. the pins, in the player's order: each kept while it is allowed and there is Vigor (and room) for it
  const left = new Map<string, number>();
  const leftOf = (pool: string): number => left.get(pool) ?? capOf(pool);
  const fits = (t: MatrixTeam): boolean => [...spendOf(t)].every(([pool, n]) => leftOf(pool) >= n);
  const pinned: MatrixTeam[] = [];
  const droppedPins: string[] = [];
  const droppedWhy: Record<string, PinDrop> = {};
  for (const id of [...new Set(options.pinned ?? [])]) {
    const t = byId.get(id);
    const why: PinDrop | null = !t ? "gone" : banned.has(id) ? "banned" : t.appKeys.some((k) => excluded.has(k)) ? "excluded" : limit !== null && pinned.length >= limit ? "limit" : !fits(t) ? "vigor" : null;
    if (why || !t) {
      droppedPins.push(id);
      droppedWhy[id] = why ?? "gone";
      continue;
    }
    for (const [pool, n] of spendOf(t)) left.set(pool, leftOf(pool) - n);
    pinned.push(t);
  }
  const pinnedIds = new Set(pinned.map((t) => t.id));
  const room = limit === null ? null : limit - pinned.length;

  // 2. everything else through the packing, on the Vigor the pins leave. A left-out resonator stays in as "not
  //    owned", so the packing also says what having them back would add.
  const open = teams.filter((t) => !pinnedIds.has(t.id) && !banned.has(t.id) && [...spendOf(t)].every(([pool, n]) => leftOf(pool) >= n));
  const keys = [...new Set(open.flatMap((t) => t.appKeys))].sort();
  const index = new Map(keys.map((k, i) => [k, i]));
  const firstOfPool = new Map<string, number>();
  keys.forEach((k, i) => {
    if (!firstOfPool.has(vigorPool(k))) firstOfPool.set(vigorPool(k), i);
  });
  const groupOf = keys.map((k) => firstOfPool.get(vigorPool(k))!);
  const caps = keys.map((k) => leftOf(vigorPool(k)));
  const owned = keys.map((k) => !excluded.has(k));
  let packTeams: PackTeam[] = open.map((t) => ({ members: t.appKeys.map((k) => index.get(k)!), weight: Math.floor(t.dpr) }));
  if (room !== null) {
    // a team limit is one more pool every team draws on
    const slot = keys.length;
    groupOf.push(slot);
    caps.push(room);
    owned.push(true);
    packTeams = packTeams.map((t) => ({ members: [...t.members, slot], weight: t.weight }));
  }
  const packed: PackResult = room !== null && room <= 0 ? { total: 0, chosen: [], gains: keys.map(() => 0) } : open.length ? pack(packTeams, groupOf, caps, owned) : { total: 0, chosen: [], gains: [] };
  const chosen = packed.chosen.map((i) => open[i]!).filter(Boolean);

  // 3. the plan
  const planned: PlannedTeam[] = [...pinned.map((t) => ({ ...t, pinned: true })), ...chosen.map((t) => ({ ...t, pinned: false }))].sort(byStrength);
  const total = planned.reduce((sum, t) => sum + Math.floor(t.dpr), 0);
  const used = new Map<string, number>();
  for (const t of planned) for (const [pool, n] of spendOf(t)) used.set(pool, (used.get(pool) ?? 0) + n);

  // What each resonator is worth. His gains hold the pins as they are, which is the whole truth for everyone no pin
  // concerns. Someone in a pinned team is not that simple: without them the pin goes too, and with a left-out member
  // back a pin of theirs returns (and may take the place of stronger teams), so those are replanned, one plan each:
  // the left-out ones here (few, and their chips are always on screen), the fielded ones on demand (`worthOf`).
  const inKeptPin = new Set(pinned.flatMap((t) => t.appKeys));
  const inAnyPin = new Set((options.pinned ?? []).flatMap((id) => byId.get(id)?.appKeys ?? []));
  const worth: Record<string, number> = {};
  const excludedCost: Record<string, number> = {};
  keys.forEach((k, i) => {
    const gain = Math.max(0, Math.round(packed.gains[i] ?? 0));
    if (excluded.has(k)) {
      if (gain > 0 && !inAnyPin.has(k)) excludedCost[k] = gain;
    } else if (!inKeptPin.has(k) && chosen.some((t) => t.appKeys.includes(k))) worth[k] = gain;
  });
  const worthPending = [...inKeptPin].sort();
  if (!options.bare) {
    for (const k of excluded) {
      if (!inAnyPin.has(k)) continue;
      const back = planMatrix(teams, roster, pack, { ...options, exclude: [...excluded].filter((x) => x !== k), bare: true }).total - total;
      if (back !== 0) excludedCost[k] = back;
    }
  }

  // 4. the bench: every owned resonator with Vigor left, one row per pool (the Rover as the form the roster lists first)
  const inAnyTeam = new Set(teams.filter((t) => !banned.has(t.id)).flatMap((t) => t.appKeys.map(vigorPool)));
  const inOpenTeam = new Set(teams.filter((t) => !banned.has(t.id) && !t.appKeys.some((k) => excluded.has(k))).flatMap((t) => t.appKeys.map(vigorPool)));
  const atLimit = limit !== null && planned.length >= limit;
  const seen = new Set<string>();
  const bench: BenchEntry[] = [];
  let vigorTotal = 0;
  for (const r of roster) {
    const pool = vigorPool(r.appKey);
    if (seen.has(pool)) continue;
    seen.add(pool);
    const has = capOf(pool);
    vigorTotal += has;
    const spent = used.get(pool) ?? 0;
    if (spent >= has) continue;
    // the pool's entry is whichever form the plan fields, else the roster's first
    const fielded = planned.flatMap((t) => t.members).find((m) => vigorPool(m.appKey) === pool);
    const isOut = roster.filter((x) => vigorPool(x.appKey) === pool).every((x) => excluded.has(x.appKey));
    bench.push({
      name: fielded?.name ?? r.name,
      appKey: fielded?.appKey ?? r.appKey,
      vigor: has,
      used: spent,
      reason: isOut ? "excluded" : !inAnyTeam.has(pool) ? "noTeam" : !inOpenTeam.has(pool) ? "partnerOut" : atLimit ? "limit" : "spent",
    });
  }
  bench.sort((a, b) => b.vigor - b.used - (a.vigor - a.used) || a.name.localeCompare(b.name));

  return {
    teams: planned,
    total,
    score: scoreOfDpr(total),
    reach: matrixReach(total * MATRIX_DAMAGE),
    vigor: { used: [...used.values()].reduce((a, b) => a + b, 0), of: vigorTotal },
    bench,
    worth,
    worthPending,
    excludedCost,
    droppedPins,
    droppedWhy,
    maxTeams: limit,
  };
}

/** What every fielded resonator is worth to `plan` (made with these very arguments): `plan.worth`, and for each
 *  member of a pinned team the plan without them — their pin goes, the rest is replanned — so the figure is negative
 *  where the pin costs more than they add. One plan per such member (some tens of milliseconds each on a full
 *  account), which is why the page asks only when the list is open. */
export function worthOf(teams: readonly MatrixTeam[], roster: readonly RosterEntry[], pack: Packer, options: PlanOptions, plan: Pick<MatrixPlan, "total" | "worth" | "worthPending">): Record<string, number> {
  const out: Record<string, number> = { ...plan.worth };
  for (const k of plan.worthPending) out[k] = plan.total - planMatrix(teams, roster, pack, { ...options, exclude: [...(options.exclude ?? []), k], bare: true }).total;
  return out;
}

/** How far the player's choices put the plan under the best one (the same Emergency Agent and team limit, nothing
 *  pinned, ruled out or left out): the DPR given up and its share, 0 when the choices cost nothing. */
export function costOfChoices(best: Pick<MatrixPlan, "total">, plan: Pick<MatrixPlan, "total">): { dpr: number; share: number } {
  const dpr = Math.max(0, best.total - plan.total);
  return { dpr, share: best.total > 0 ? dpr / best.total : 0 };
}

/** Whether any option that is a choice (not a fact of the phase) is set. */
export const hasChoices = (o: PlanOptions): boolean => !!(o.exclude?.length || o.pinned?.length || o.banned?.length);

/** A brute-force packing for tests and tiny inputs: every subset by depth-first search, exact. Gains by re-solving. */
export const brutePack: Packer = (teams, groupOf, capacity, owned) => {
  const solve = (alive: readonly boolean[]): { total: number; chosen: number[] } => {
    const usable = teams.map((t, i) => ({ t, i })).filter(({ t }) => t.members.every((v) => alive[v]));
    const used = new Array<number>(capacity.length).fill(0);
    let best = { total: 0, chosen: [] as number[] };
    const picked: number[] = [];
    const walk = (at: number, sum: number): void => {
      if (sum > best.total) best = { total: sum, chosen: [...picked] };
      for (let k = at; k < usable.length; k++) {
        const { t, i } = usable[k]!;
        const need = new Map<number, number>();
        for (const v of t.members) need.set(groupOf[v]!, (need.get(groupOf[v]!) ?? 0) + 1);
        if ([...need].some(([g, n]) => used[g]! + n > capacity[g]!)) continue;
        for (const [g, n] of need) used[g] = used[g]! + n;
        picked.push(i);
        walk(k + 1, sum + t.weight);
        picked.pop();
        for (const [g, n] of need) used[g] = used[g]! - n;
      }
    };
    walk(0, 0);
    return best;
  };
  const root = solve(owned);
  const gains = owned.map((o, v) => {
    const alive = [...owned];
    alive[v] = !o;
    const other = solve(alive).total;
    return o ? root.total - other : other - root.total;
  });
  return { total: root.total, chosen: root.chosen, gains };
};
