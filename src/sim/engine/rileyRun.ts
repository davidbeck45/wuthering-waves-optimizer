// Wuthering Tools+ — the Riley run seam (Wave 0, 2026-10-26): Riley31415/wuwa_calc's team run at the player's own
// account (the fork's `mine` Team Cost), as plain serialisable data. Three batch-2 features read it — the energy
// check, the rotation view, the ToA clear check — and none of them touches his engine directly.
//
//   registerAccount(E, account)          the `mine` tier: sequences / weapons / ranks + "My build" substat spreads
//   solveMine(E, teamKeys, opts)         the best `mine` row per team key (his picks, DPS, per-member gear)
//   tracedRun(E, teamKey, picks, opts)   `runTeam(…, true)` on those picks → RunLite (rows, hits, energy needs)
//
// Pure over the engine modules handed in (`RileyEngine`): the solver worker passes its `@skittle/*` imports
// (rileyWorker.ts), Node passes the fork's sources loaded through a file URL (rileyNode.ts) — the same functions,
// so the same RunLite. `toRunLite` is the ONE place that reads his run/snapshot fields: a layout change on his
// side touches this file only. No Vue, no stores, no DOM, nothing that pulls the app's character registry into
// the worker — the release guard arrives as data (`blocked`, built on the main thread by `blockedKeysOf`).
import type { RileyAccountEntry } from "../account/accountState";
import { appKeyOf } from "../rankings/castMapper";
import { readTracedRun, type TracedTeam } from "../rankings/tracedTeam";
import { wornPicks, type GearLists, type WornGear, type WornOff } from "./wornPicks";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** The engine modules the seam calls into — `any`: vue-tsc never sees Riley's sources (skittle-modules.d.ts). */
export interface RileyEngine {
  /** solve/solver.ts */
  solver: any;
  /** solve/teamrun.ts */
  teamrun: any;
  /** engine/def/stats.ts (Stat, Scaling, CAST_NAME, Rarity, the units; engine/stats.ts before Riley's c37c7f4) */
  stats: any;
  /** page/model.ts (TEAMS, rowFromKey, detailFor) */
  model: any;
  /** echoes/substats.ts (customSubstats; shared/ before Riley's e7a10a9) */
  substats: any;
  /** the wuwa_calc commit these modules came from (engineCommit.ts in the browser, git on Node) */
  commit: string;
  /** the modules an enemy profile is built from (the ToA clear check, src/sim/endgame/effects.ts): the fork's
   *  shared/profile.ts and the gear vocabulary its floor effects are written in. Optional — only `fightCurve`
   *  under a profile needs them. */
  floor?: RileyFloorModules;
}

/** engine/def/gear.ts (Gear, Buff, Debuff), engine/hooks/context.ts (the kit hooks: currentFrame, casting, onCast,
 *  onInflict, inflicting from hooks/reads; addStat from hooks/statwrite; isHeld, applyCurrent, applyTeam from
 *  hooks/stacks), resonators/status.ts, resonators/unison.ts and the fork's shared/profile.ts. Before Riley's c37c7f4
 *  rebuild the first two were engine/gear.ts and engine/context.ts. */
export interface RileyFloorModules {
  gear: any;
  context: any;
  status: any;
  unison: any;
  profile: any;
}

/** The substat spread every row wears (his `SUBS_MODES`): ChemX32, his High Invest, or the player's equipped
 *  echoes where the app has them (ChemX32 where it doesn't). */
export type SubsMode = "standard" | "high" | "mine";
export const SUBS_MODES: readonly SubsMode[] = ["standard", "high", "mine"];
/** The seam runs the account's own state, its echoes included — pass `subs: "standard"` for Riley's spread. */
export const DEFAULT_SUBS: SubsMode = "mine";

/** The player's account as his solver takes it — plain data, built from the stores or an export by
 *  `rileyAccountOf` (rileyAccount.ts) and posted to the worker with every request. */
export interface RileyAccount {
  /** `accountKeyOf(entries)` — tells one account from the next in his row keys */
  key: string;
  /** by Riley's resonator name (`rileyAccountEntries`) */
  entries: Record<string, RileyAccountEntry>;
  /** each character's equipped substat rolls ("My build", `buildRollsOf`) */
  builds: Array<{ name: string; key: string; rolls: Array<{ kind: string; value: number }> }>;
  /** one fingerprint over every build's rolls */
  buildsKey: string;
  /** each character's worn sets, main echo and main stats (`wornGearOf`), by Riley's resonator name; a character without
   *  an entry wears no echoes. Absent on an account made by hand: the solver's own pick then stands as worn */
  gear?: Record<string, WornGear>;
  /** one fingerprint over `gear`. Not part of `buildsKey`: a solve does not read the gear, only the worn run does */
  gearKey?: string;
}

/** The account a figure "on your echoes" was worked out for: sequences and weapons, substat rolls, worn gear. What a page
 *  or a kept answer compares to know whether it still stands. */
export const wornAccountKey = (a: Pick<RileyAccount, "key" | "buildsKey" | "gearKey"> | null | undefined): string => `${a?.key || "-"}.${a?.buildsKey || "-"}.${a?.gearKey || "-"}`;

/** One member's pick as indices into their loadout (his `Pick`, every flag spelled out). */
export interface RileyPick {
  weapon: number;
  echo: number;
  mainstat: number;
  sequence: number;
  refine: number;
  matrix: boolean;
  highSubs: boolean;
  mySubs: boolean;
}

export interface RunOptions {
  account?: RileyAccount | null;
  subs?: SubsMode;
  /** app keys the app has not released (`blockedKeysOf`): a team with one is skipped / refused. Both front doors
   *  (`rileyClient`, `rileyHeadless`) always pass it; a caller of these functions directly must too. */
  blocked?: readonly string[];
  /** every Matrix Buff on: each member whose kit carries one wears it (his `filters.matrix` = `MATRIX_RESONATORS`, what
   *  his Value page solves under) — the Endstate Matrix's own state (src/sim/matrix/). A solve only: a traced run or a
   *  curve reads the flag off its picks. Off by default, and a team with no such kit solves the same either way. */
  matrix?: boolean;
}

/** One member as a solve or a run wore them. Energy in his units (×100: 12500 = a 125-energy bar). */
export interface RunMember {
  /** Riley's resonator name */
  name: string;
  /** this app's character key (`appKeyOf`) */
  appKey: string;
  mainDps: boolean;
  /** the account holds them (a 4-star or Rover form always counts); everyone else runs `s0r1` under `mine` */
  owned: boolean;
  sequence: number;
  /** weapon base name, no rank */
  weapon: string;
  refinement: number;
  /** `mine` ran a stand-in: the weapon the player wears is not on this loadout's list */
  weaponApproximated: boolean;
  matrix: boolean;
  /** his echo label: the set(s), plus the main echo where another pick shares the sonata */
  echo: string;
  sets: string[];
  mainEcho: string;
  /** main-stat layout, e.g. "43311 CD ATK Electro atk atk" */
  mainStats: string;
  /** the substat spread worn: "ChemX32 - ATK Basic", "High Invest - …", "My build" */
  spread: string;
  subs: SubsMode;
  /** ER rolls in the spread tier worn; null on the player's own spread (no tiers there) */
  erRolls: number | null;
  /** Liberation cost, ×100 (0: no energy gate) */
  maxEnergy: number;
  /** the kit's own ER floor in % (Shorekeeper 240), 0 where none */
  minEr: number;
  minCritRate: number;
  /** their `bySlot` DPS, and its share of the team's */
  dps: number;
  share: number;
  pick: RileyPick;
}

/** One solved row of a team: wuwa_calc's picks, what they deal and what each member wore. */
export interface SolvedRow {
  /** wuwa_calc's row key (team key + per-member combo keys) — what `model.rowFromKey` / a `#team=` link reads */
  rowKey: string;
  picks: RileyPick[];
  /** team DPS (damage per second since wuwa_calc 7bcbb24 — compare with the app's DPS only) */
  total: number;
  /** DPS per report slot: each member, plus "Tune Break" */
  bySlot: Record<string, number>;
  seconds: number;
  /** wuwa_calc's Team Avg DPR, the figure its table ranks by and its Value page packs (page/roster.ts `dprOf`): the fight's
   *  rotations' damage, averaged and floored. 0 where the score carries no rotation; absent on a solve made before
   *  the seam kept it (2026-12-02) */
  dpr?: number;
  members: RunMember[];
  /** wuwa_calc's `RowScore.warning` on this row (`RunLite.warning`): the figures stand, the rotation cannot be played as
   *  listed. Absent when the row has none */
  warning?: string;
  /** where `warning` is wuwa_calc's Energy one but the bar fills and only the kit's own floor is missed (`EnergyFloor`) */
  warningFloor?: EnergyFloor;
}

/** A team run on the worn gear (`wornPicks.ts`). `off`: per member, what they wear that the engine has no entry for. */
export interface WornRow extends SolvedRow {
  off: WornOff[][];
}

/** What `solveMine` hands back per team key. */
export interface MineSolve {
  teamKey: string;
  /** Riley's names and the app's keys, slot order */
  names: string[];
  appKeys: string[];
  status: "ok" | "skipped";
  /** why a team was skipped: a member the app has not released, no build at the account's state (a rotation
   *  that needs a higher sequence), a key his team list no longer has, or the solver refusing it */
  reason?: "notInApp" | "noBuild" | "unknownTeam" | "error";
  message?: string;
  /** the unreleased members, app keys */
  notInApp?: string[];
  /** every member owned by the account */
  fieldable: boolean;
  /** the best row at the account: the player's substat rolls on the set, main echo and main stats the solver chose */
  best: SolvedRow | null;
  /** the same team on the gear the player wears (`rileyClient().wornOf`): the figure "on your echoes". Asked for apart, so
   *  a ranking of hundreds of teams does not pay for it */
  worn?: WornRow;
}

/** His Energy warning, read: the member it names is held to their kit's own Energy Regen floor (`Loadout.minEr`,
 *  Shorekeeper's 240 %) above what their Energy bar needs (`bar`, his `erNeedFor`), and their build shows less than the
 *  floor. Then his sentence ("cannot fill their Energy bar using 5 ER rolls") is not what happened: the bar fills, every
 *  Liberation is on time, and the 5 rolls are the standard spread's (a "My build" spread adds none). On the 9-16 account
 *  every Shorekeeper team: 235.04 % shown, 240 % floor, bar 190.6 % (batch 26 check-engine). */
export interface EnergyFloor {
  member: string;
  minEr: number;
  bar: number;
}

/** A held buff on a row: index into `RunLite.buffs`, frames it had left (0: no duration). */
export type HeldRef = [buff: number, left: number];

/** One report line of the traced run (his `ChainGroup`, read off `.snap`; field-summary lines dropped). */
export interface RunRow {
  /** member index into `RunLite.members`, -1 for none */
  member: number;
  /** report slot index into `RunLite.slots` where it is not the member's own (a Tune Break row reports
   *  under "Tune Break"): read `row.slot ?? row.member` */
  slot?: number;
  /** the cast's own name (`snap.action.name`) */
  action: string;
  /** the line's label where it differs — a group's name, "Name x3" for a folded repeat */
  label?: string;
  /** his cast kind (`CAST_NAME`: Basic, Heavy, Skill, Liberation, Intro, Outro, Echo, Tune Break, …); null for a status tick */
  cast: string | null;
  /** the press's cancel tag ("swap cancel", "jump cancel", "off field" …) where it has one */
  tag?: string;
  /** rotation index: 0 the opener, 1–3 the loops */
  section: number;
  /** fight clock at the cast, in frames (60 per second), and frames the press charged the clock */
  frame: number;
  frames: number;
  /** its owner was the resonator on field */
  active: boolean;
  /** queued by something else / a follow-up that fired during a group / the Outro that closes a loop */
  triggered?: true;
  spill?: true;
  endsLoop?: true; // never set since Riley's c37c7f4 (his snapshot no longer carries it)
  /** the owner's energy and concerto once the press is in, as his Energy column shows them (×100) */
  energy: number;
  concerto: number;
  /** the line's damage (its folded casts summed) */
  avg: number;
  /** crit as the damage formula read it (a dot / tune hit reads only Negative-Status-scoped crit), %,
   *  damage-weighted over the line's folded casts; absent where nothing on the line can crit */
  critRate?: number;
  critDmg?: number;
  /** the part of `avg` dealt at a Crit Rate of 100 % or more — what a crit-overcap share sums */
  critOver?: number;
  /** buffs held once the press resolved: the owner's own, team-wide, and debuffs on the enemy */
  held: { local: HeldRef[]; global: HeldRef[]; enemy: HeldRef[] };
}

/** One member's energy as his Energy Regen label reads it (`detailFor(run).needs`, page/model.ts), verbatim:
 *  `bar` the constant ER their spends ask for (null where none asks), the kit's `minEr`, the `constant` ER
 *  the build wears, and what they banked into the spend that asked most (×100). Need = max(bar ?? 0, minEr). */
export interface EnergyNeedLite {
  bar: number | null;
  minEr: number;
  constant: number;
  gen: { hit: number; flat: number; spend: number; shared: Array<[string, number]> } | null;
}

export const RUN_LITE_VERSION = 1;

/** A traced team run as plain data — JSON round-trippable, deterministic for one engine commit + account + picks. */
export interface RunLite {
  v: typeof RUN_LITE_VERSION;
  teamKey: string;
  rowKey: string;
  engine: { commit: string; cost: "mine"; account: string; builds: string; subs: SubsMode };
  units: { energy: number; concerto: number; fps: number };
  /** team DPS (the fight's damage over its seconds: since Riley's 87afee7 a fight is 4 rotations, the opener and loops
   *  1 to 3, ending on the last one's handoff), DPS per report slot */
  total: number;
  bySlot: Record<string, number>;
  /** the fight: first cast to loop 3's handoff since his 87afee7, about 70 to 110 s (2 minutes from his c37c7f4 to his
   *  f63d70a). Nothing lands after it: a kill time past it is an extrapolation */
  seconds: number;
  sectionSeconds: number[];
  /** damage per rotation */
  sectionTotals: number[];
  members: RunMember[];
  /** report slots: the members in order, then anything else that dealt damage ("Tune Break") */
  slots: string[];
  /** the held-buff table rows index into: [name (with "xN" where it stacks), whose kit it came from] */
  buffs: Array<[name: string, source: string]>;
  rows: RunRow[];
  /** every hit that counted, in landing order: [frame, slot index, member index, damage] — a cumulative damage
   *  curve and a kill time read these; Σ damage × fps / frames = `total` */
  hits: Array<[at: number, slot: number, member: number, avg: number]>;
  /** each hit's crit as the damage formula read it, index-aligned with `hits`: [Crit Rate %, Crit DMG %], null where
   *  the hit cannot crit — what a run's crit-luck range is made of (src/sim/critLuck/). Optional: hand-made runs in
   *  tests leave it out */
  hitCrit?: Array<[critRate: number, critDmg: number] | null>;
  /** per member name */
  needs: Record<string, EnergyNeedLite>;
  /** his `TeamRun.warning` (since his 20c7af0), passed through untouched: a member who cannot fill their Energy bar
   *  with the ER rolls a spread carries, or who shows under their kit's Crit Rate floor, on these picks. The figures
   *  stand, but the rotation cannot be played as listed: a page that shows them shows this beside them. Absent when
   *  the run has none */
  warning?: string;
  /** see `EnergyFloor`: present only beside a `warning` the kit's floor alone set off */
  warningFloor?: EnergyFloor;
}

/** Why `tracedRun` refused: same vocabulary as `MineSolve.reason`. */
export type RunError = Error & { reason: NonNullable<MineSolve["reason"]> | "stalePicks"; notInApp?: string[] };
/** Why a team with an unreleased member is skipped, with no name in it: his list names resonators the game has not
 *  released (Anna and Lucielle since his c37c7f4), and no page or tool may name them. `notInApp` keeps the keys. */
export const UNRELEASED_MESSAGE = "This team has a resonator the game has not released yet";

const runError = (reason: RunError["reason"], message: string, extra: Partial<RunError> = {}): RunError =>
  Object.assign(new Error(message), { reason }, extra) as RunError;

/** What a player reads when his engine stops a team's run. */
export const ENGINE_REFUSED = "wuwa_calc could not run this team at this account's state";

/** His `runTeam`, with a throw of his turned into a `RunError` (reason "error") that names the team. Since his f63d70a
 *  a press cast where its own condition reads false stops the run (`checkPress`: "<member>: <press> is cast where it
 *  isn't valid — it needs …"; until then it read red and warned). His solves never hit one at his states, but the app
 *  runs his rotations at the player's own sequences, builds and enemy profiles: such a run costs that one team, worded,
 *  never a bare engine error or the caller's whole list. A `RunError` of the seam's own passes through untouched. */
function runOrRefuse(E: RileyEngine, teamKey: string, members: any[], combos: any[], traced: boolean): any {
  return runTeamOrRefuse(E.teamrun, teamKey, members, combos, traced);
}

/** His `warning` on a run or a solved row (`withShort`, since his 20c7af0) as an optional field: present only when
 *  he set one, so a run without one is byte for byte what it was. */
export const warningOf = (from: { warning?: unknown } | null | undefined): { warning?: string } =>
  (typeof from?.warning === "string" && from.warning ? { warning: from.warning } : {});

const floorField = (f: EnergyFloor | undefined): { warningFloor?: EnergyFloor } => (f ? { warningFloor: f } : {});

/** `EnergyFloor` of a run or row his `withShort` warned about: his `shortOf` names the member, and the floor is what
 *  binds only where their bar asks for less than the kit's `minEr`. Undefined for every other warning (the bar itself
 *  short, a Crit Rate floor) and where his modules cannot say. */
export function energyFloorOf(R: any, teamKey: string, members: any[], combos: any[], warning: string | undefined): EnergyFloor | undefined {
  if (!warning) return undefined;
  try {
    const short: Array<string | null> = R.shortOf(teamKey, members, combos);
    const i = short.findIndex((x) => x !== null);
    if (i < 0 || short[i] !== "er") return undefined;
    const minEr = Number(members[i]?.loadout?.minEr ?? 0);
    const bar = Number((R.erNeedFor(teamKey, members, combos) as number[])[i] ?? 0);
    if (!(minEr > 0) || !Number.isFinite(bar) || bar >= minEr) return undefined;
    return { member: String(members[i].name), minEr, bar: Math.round(bar * 10) / 10 };
  } catch {
    return undefined;
  }
}

/** His warning as the one plain line a page shows beside the figure (Build a team, the Tower check, the Matrix plan,
 *  the CLI). Where only the kit's floor was missed (`EnergyFloor`), the line says that instead of his sentence, whose
 *  "cannot fill their Energy bar" the app's own Energy page would contradict. */
export const warningLine = (warning: string, floor?: EnergyFloor | null): string =>
  floor
    ? `wuwa_calc's rule: ${floor.member} should show ${floor.minEr}% Energy Regen, and this build shows less. Their Energy bar itself needs ${floor.bar}%, so every Liberation is still on time; the DPS stands.`
    : `wuwa_calc warns: ${warning.trim().replace(/\.?$/, ".")} Its DPS assumes every Liberation is cast on time anyway.`;

/** A throw of his, worded for a player: a `RunError` (reason "error") naming the team's three. A `RunError` of the
 *  seam's own passes through untouched. */
export function refusedRun(e: unknown, members: Array<{ name: unknown }>): RunError {
  if ((e as RunError)?.reason) return e as RunError;
  const names = members.map((m) => String(m.name)).join(" · ");
  return runError("error", `${ENGINE_REFUSED} (${names}): ${e instanceof Error ? e.message : String(e)}`);
}

/** `runOrRefuse` for a caller that holds his `teamrun` module itself (the Rankings importer, the headless Sync). */
export function runTeamOrRefuse(R: { runTeam: (...a: any[]) => any }, teamKey: string, members: any[], combos: any[], traced: boolean): any {
  try {
    return R.runTeam(teamKey, members, combos, traced);
  } catch (e) {
    throw refusedRun(e, members);
  }
}

/** One team of his list as plain data — what the client keeps to map a saved team onto his keys. */
export interface RileyTeamInfo {
  key: string;
  /** `free`: a 4-star or Rover form (his `Tier.Free`) — owned by every account under `mine` (solver.ts `accountOf`);
   *  added for the rotation view (src/sim/rotation/): `hue` the kit's own colour (his `resonator.color`, what
   *  `RESONATOR_HUE` maps), `loadout` his `LoadoutDef.id` (what a /rankings team code names — rotation/teamCode.ts);
   *  added for the Matrix plan (src/sim/matrix/): `matrix` their kit carries a Matrix Buff, `vigor` 2 for the
   *  resonators his roster pages give two Vigor (absent: one) */
  members: Array<{ name: string; appKey: string; mainDps: boolean; free?: boolean; hue?: string; loadout?: number; matrix?: true; vigor?: 2 }>;
}

/* -------------------------------------------------------------------------------------------- helpers */

const r2 = (x: number): number => Math.round(x * 100) / 100;
const r4 = (x: number): number => Math.round(x * 10000) / 10000;
const FPS = 60;

export const normPick = (p: any): RileyPick => ({
  weapon: Number(p.weapon),
  echo: Number(p.echo),
  mainstat: Number(p.mainstat),
  sequence: Number(p.sequence),
  refine: Number(p.refine),
  matrix: !!p.matrix,
  highSubs: !!p.highSubs,
  mySubs: !!p.mySubs,
});

const pickId = (p: RileyPick): string =>
  `${p.weapon}.${p.echo}.${p.mainstat}.s${p.sequence}.r${p.refine}${p.matrix ? "m" : ""}${p.highSubs ? "h" : ""}${p.mySubs ? "u" : ""}`;

/** The memo key of a solve (`op: "solve"`, one team's best row) or a traced run (`op: "trace"`, `picks` null =
 *  on the best row): engine commit + account (+ its builds) + spread + team key + picks. Team keys are slots in
 *  his list, so a new commit must never read an old entry. Also what a consumer's own persisted cache keys on. */
export function memoKey(parts: { op: "solve" | "trace"; commit: string; account?: RileyAccount | null; subs?: SubsMode; teamKey: string; picks?: RileyPick[] | null; matrix?: boolean }): string {
  const a = parts.account;
  // a solve under every Matrix Buff is another solve ("mx"); a run's picks carry the flag themselves
  const picks = parts.op === "solve" ? (parts.matrix ? "mx" : "") : parts.picks ? parts.picks.map(pickId).join(",") : "best";
  return [parts.op, parts.commit, a?.key ?? "-", a?.buildsKey ?? "-", parts.subs ?? DEFAULT_SUBS, parts.teamKey, picks].join("|");
}

/** The solver's filters for `mine` in one spread: his defaults, nothing compared. */
export const mineFilters = (E: RileyEngine, subs: SubsMode, matrix = false): any => ({
  ...E.solver.defaultFilters(),
  cost: "mine",
  subs,
  // every Matrix Buff on, as his Value page asks for it (page/value.ts `valueFilters`)
  ...(matrix ? { matrix: [...((E.model.MATRIX_RESONATORS as Iterable<string> | undefined) ?? [])] } : {}),
});

/** His Team Avg DPR off a score's rotations (page/roster.ts `dprOf`): their damage averaged, floored. */
export const teamDprOf = (sectionTotals: readonly number[] | undefined): number => {
  const sections = sectionTotals ?? [];
  return Math.floor(sections.reduce((a, b) => a + Number(b), 0) / Math.max(1, sections.length));
};

/* ------------------------------------------------------------------------------------------- account */

/** What each engine instance was last told (his account / My-build registries are module state). */
const REGISTERED = new WeakMap<object, { sig: string; names: Set<string> }>();

/** Register the player's account on these engine modules: `setAccountState` (the `mine` cost) and every
 *  "My build" spread (`setMySubstat` + `customSubstats`), clearing builds that went away. Idempotent per
 *  account key + builds key. Null clears everything (`mine` then runs everyone at `s0r1`). */
export function registerAccount(E: RileyEngine, account: RileyAccount | null): void {
  const sig = account ? `${account.key}|${account.buildsKey}` : "";
  const held = REGISTERED.get(E.solver);
  if (held && held.sig === sig) return;
  E.solver.setAccountState(account?.entries ?? null, account?.key ?? "");
  const next = new Set((account?.builds ?? []).filter((b) => b.rolls.length).map((b) => b.name));
  for (const name of held?.names ?? []) if (!next.has(name)) E.solver.setMySubstat(name, null);
  for (const b of account?.builds ?? []) {
    if (b.rolls.length) E.solver.setMySubstat(b.name, E.substats.customSubstats("My build", b.rolls), b.key);
  }
  REGISTERED.set(E.solver, { sig, names: next });
}

/* --------------------------------------------------------------------------------------------- teams */

/** His team list as plain data (the client's map from a saved team to his keys). */
export function listTeams(E: RileyEngine): RileyTeamInfo[] {
  // the 4★s and Rover forms his account rule owns at S6 (solver.ts accountOf): `Rarity.FreeS6` since his e7a10a9
  // (`Tier.Free` = 2 before it; 2 is `FreeS2`, Jianxin, now). A const enum: the runtime object where the build kept it.
  const FREE = E.stats.Rarity?.FreeS6 ?? 1;
  return Object.entries(E.model.TEAMS as Record<string, any[]>).map(([key, members]) => ({
    key,
    members: members.map((m) => ({
      name: String(m.name),
      appKey: appKeyOf(m.name),
      mainDps: !!m.mainDps,
      ...(m.loadout?.resonator?.tier === FREE ? { free: true } : {}),
      // their kit carries a Matrix Buff (the Endstate Matrix's "Enhanced Resonators"): a solve with `matrix` differs
      ...(m.loadout?.resonator?.matrix ? { matrix: true as const } : {}),
      // the Endstate Matrix's 2-Vigor resonators as his roster pages count them (page/model.ts `TWO_VIGOR`)
      ...(E.model.TWO_VIGOR?.has?.(m.name) ? { vigor: 2 as const } : {}),
      hue: String(m.loadout?.resonator?.color ?? ""),
      loadout: Number(m.loadout?.id ?? 0),
    })),
  }));
}

/** The app keys among his resonators that the app has not released — `notInApp` is importFromRankings.ts's
 *  guard, handed in so this module never imports the app's character registry (that would drag every kit
 *  into the worker). Lily from 7bcbb24 until the app shipped her with 3.8 (2026-11-16); empty today. */
export function blockedKeysOf(teams: RileyTeamInfo[], notInApp: (keys: string[]) => string[]): string[] {
  return notInApp([...new Set(teams.flatMap((t) => t.members.map((m) => m.appKey)))]).sort();
}

/** The best of several solves (a composition's loadout variants): the highest DPS among the solved ones. */
export function bestOf(solves: MineSolve[]): MineSolve | null {
  let best: MineSolve | null = null;
  for (const s of solves) if (s.best && (!best || s.best.total > best.best!.total)) best = s;
  return best;
}

/** A composition on the player's echoes: which of its loadout variants the player plays, by their `worn` rows. The one
 *  whose lists hold every worn set comes first (another variant would count a set nobody wears), then the highest DPS.
 *  THE figure of every page that says "your echoes": Energy check, Rotation, Teams, Build my team, Tower of Adversity. */
export function wornBestOf(solves: readonly MineSolve[]): (MineSolve & { worn: WornRow }) | null {
  const setsOff = (w: WornRow): number => w.off.filter((o) => o.some((x) => x.what === "set")).length;
  let best: (MineSolve & { worn: WornRow }) | null = null;
  for (const s of solves) {
    if (!s.worn) continue;
    const d = best ? setsOff(s.worn) - setsOff(best.worn) || best.worn.total - s.worn.total : -1;
    if (d < 0) best = s as MineSolve & { worn: WornRow };
  }
  return best;
}

/* ---------------------------------------------------------------------------------------- the reading */

/** One member as a combo dresses them — the gear fields of `RunMember`. */
function memberOf(E: RileyEngine, members: any[], combos: any[], picks: RileyPick[], erRolls: number[], i: number, bySlot: Map<string, number>, total: number): RunMember {
  const S = E.solver;
  const m = members[i];
  const c = combos[i];
  const l = m.loadout;
  const mySubs = !!c.mySubs;
  const tiers: Array<{ rolls: number }> = (c.highSubs ? l.highSubstat : l.substat).tiers;
  const worn = mySubs ? null : c.highSubs && !l.resonator.maxEnergy ? 0 : (tiers.find((t) => t.rolls >= erRolls[i]!) ?? tiers[tiers.length - 1]!).rolls;
  const dps = bySlot.get(m.name) ?? 0;
  return {
    name: String(m.name),
    appKey: appKeyOf(m.name),
    mainDps: !!m.mainDps,
    owned: !!S.accountOf(m)?.owned,
    sequence: Number(c.sequence),
    weapon: String(S.weaponBase(c.weapon)),
    refinement: Number(c.weapon.refinement),
    weaponApproximated: !!S.weaponApproximated(m),
    matrix: c.matrix != null,
    echo: String(S.echoLabel(l, c.echo)),
    sets: (c.echo.sets as any[]).map((g) => String(g.name)),
    mainEcho: String(c.echo.mainslot.name),
    mainStats: String(c.mainstat.name),
    spread: mySubs ? "My build" : String(l.spread(c.highSubs, erRolls[i], false).name),
    subs: mySubs ? "mine" : c.highSubs ? "high" : "standard",
    erRolls: worn,
    maxEnergy: Number(l.resonator.maxEnergy ?? 0),
    minEr: Number(l.minEr ?? 0),
    minCritRate: Number(l.minCritRate ?? 0),
    dps: r2(dps),
    share: total > 0 ? r4(dps / total) : 0,
    pick: picks[i]!,
  };
}

/** Crit Rate / Crit DMG (%) as damage.ts's `damageFactors` reads them off one snapshot; null where the hit
 *  cannot crit (a marker or a Fixed hit). A dot or tune hit reads only its Negative-Status-scoped crit — the
 *  plain `stats[CritRate]` already holds that scoped part (engine/hooks/statwrite.ts `writeSplits`), so the two never add. */
function critOf(St: any, snap: any): [number, number] | null {
  const sc = snap.action?.scaling;
  if (sc == null || sc === St.Scaling.Fixed) return null;
  if (sc === St.Scaling.Dot || sc === St.Scaling.Tune) return [snap.subtypeCritRate ?? 0, snap.subtypeCritDmg ? snap.subtypeCritDmg : 100];
  return [snap.stats[St.Stat.CritRate] ?? 0, snap.stats[St.Stat.CritDmg] ?? 0];
}

/** A split press's hit as its log keeps it (`hitLog`: the hit's own non-crit, crit and average, floored): Crit Rate /
 *  Crit DMG (%) read off those three where the hit is big enough for the floors not to blur them (a buff can come or
 *  go between one press's hits), else the row's own `crit`. */
function loggedCrit(e: { avg: number; crit: number; noCrit: number }, crit: [number, number] | null): [number, number] | null {
  const n = Number(e.noCrit) || 0, c = Number(e.crit) || 0, a = Number(e.avg) || 0;
  if (n < 1000) return crit;
  if (!(c > n)) return null;
  const rate = Math.min(100, Math.max(0, ((a - n) / (c - n)) * 100));
  const dmg = (c / n) * 100;
  // inside the floors' blur (a point on each figure) it is the row's crit — exact, and the same whatever the hit's size
  if (crit && Math.abs(rate - Math.min(100, crit[0])) <= 200 / (c - n) + 0.01 && Math.abs(dmg - crit[1]) <= (100 * (1 + c / n)) / n + 0.01) return crit;
  return [rate, dmg];
}

/** A press's cancel tag. Riley's c37c7f4 dropped the written tag (`snap.tag`, "jump cancel", "instant swap" …): his page
 *  now reads it off where the press was cut and the next press's input (page/display.ts `tagOf`), as "<word> @ <n>f"
 *  with the word dash / jump / swap / break / cancel — the same reading here, so the seam needs no page module. The
 *  written tag is kept where an engine still has one. Since his 4745416 an Outro carries no tag ("an Outro is never
 *  cut: it hands the field on as cast"). `next` is the input his report words the cut by (`nextInputs`), where it
 *  differs from the press's own `nextInput`. */
export function pressTag(St: any, s: any, next: unknown = s.nextInput): string | null {
  if (s.tag != null && typeof s.tag === "string") return s.tag;
  const press = s.action;
  const cut = Number(s.cutAt);
  if (!press || !Number.isFinite(cut)) return null;
  const I = St.Input ?? {};
  const pressed = cut - (Number(s.inputDelay) || 0);
  if (cut < 0 || press.input === I.Background || castName(St, press) === "Outro" || cut === press.animFrames || pressed >= press.animFrames) return null;
  const word = next === I.Dash || next === I.SuccessfulDodge ? "dash" : next === I.Jump ? "jump" : next === I.SwapOut ? "swap" : next === I.TuneBreak ? "break" : "cancel";
  return `${word} @ ${cut}f`;
}
/** his `Cast` is a const enum: the name is what the seam can read at run time */
const castName = (St: any, action: any): string | undefined => St.CAST_NAME?.[action?.cast];

/** The inputs his report (page/report.ts `buildReport`) words some presses' cuts by, in place of their `nextInput`,
 *  over one run's lines in his order: a press whose next press shown is a Tune Break reads BREAK (`cutIntoBreak`: the
 *  break can come out between two presses of a group since his 4745416, and no rotation writes one), and a press whose
 *  own next press is an Outro with an animation (Lynae's, Sigrika's) reads CANCEL, not SWAP (`cutIntoAnimatedOutro`:
 *  that Outro cuts it as any press does). Every other press keeps its own `nextInput`. */
export function nextInputs(St: any, lines: any[]): Map<any, unknown> {
  const I = St.Input ?? {};
  const snaps: any[] = lines.filter((line) => !line.aggregate).flatMap((line) => (line.isChain ? line.parts.map((p: any) => p.snap) : [line.snap]));
  const out = new Map<any, unknown>();
  // into an animated Outro: past other members' rows, triggered hits and waits (no input, no cast) to the next own press
  for (let i = 0; i < snaps.length; i++) {
    const s = snaps[i];
    if (s.triggered || castName(St, s.action) === "Outro") continue;
    const passed = (n: any): boolean =>
      n.member !== s.member || (castName(St, n.action) !== "Outro" && (n.triggered || (n.action.input === I.Background && castName(St, n.action) === "None")));
    let k = i + 1;
    while (k < snaps.length && passed(snaps[k])) k++;
    let outro = snaps[k]?.action;
    if (!outro || castName(St, outro) !== "Outro") continue;
    while (outro.formOf) outro = outro.formOf;
    if (outro.animFrames > 0) out.set(s, I.Intro);
  }
  // into a break (his order: BREAK ahead of CANCEL); a triggered hit between them aside, the break itself triggered
  const pressed = snaps.filter((s) => !s.triggered || castName(St, s.action) === "Tune Break");
  for (let i = 0; i + 1 < pressed.length; i++) if (castName(St, pressed[i + 1].action) === "Tune Break") out.set(pressed[i], I.TuneBreak);
  return out;
}

/** The hits runTeam counted, in landing order: none past the fight's last frame, and since his 211d7d0 no Outro hit ON
 *  that frame either (its handoff would open a rotation the fight doesn't have; teamrun.ts `runTeamInner`). His run
 *  drops each hit's `res` once it is filed, so which hits on the last frame were an Outro's is read back from the run's
 *  own `fightTotal` (the whole numbers of every counted hit): the last frame's hits that make it up are the ones kept.
 *  An engine without `fightTotal`, or a last frame whose hits no subset of adds up, keeps them all (the rule before). */
export function countedHits(run: any): any[] {
  const frames = Math.round(Number(run.seconds) * FPS);
  const all = (run.state.hits as any[]).filter((h) => !(h.at > frames));
  const last = all.filter((h) => h.at === frames);
  if (!last.length) return all;
  const avg = (h: any): number => Number(h.avg) || 0;
  const dropped = new Set<any>();
  // the subset of `on` (one group's last-frame hits) that makes up `want`: the rest were an Outro's
  const settle = (on: any[], want: number): void => {
    if (!on.length || !Number.isFinite(want) || on.length > 16) return;
    // the largest subset first: an Outro is the exception on that frame, a closing handoff's own hits the rule
    const masks = Array.from({ length: 1 << on.length }, (_, m) => m).sort((a, b) => popcount(b) - popcount(a) || a - b);
    const keep = masks.find((m) => Math.abs(on.reduce((sum, h, i) => (m & (1 << i) ? sum + avg(h) : sum), 0) - want) < 0.5);
    if (keep !== undefined) on.forEach((h, i) => !(keep & (1 << i)) && dropped.add(h));
  };
  // his per-slot fight sums say whose hit he dropped — equal hits of two members on that frame, or a frame of many
  // hits, read right only slot by slot; a run without them is read off the whole fight's total
  const bySlot: Map<string, number> | null =
    run.fightBySlot instanceof Map ? run.fightBySlot : Array.isArray(run.fightBySlot) ? new Map(run.fightBySlot) : null;
  if (bySlot) {
    for (const slot of new Set(last.map((h) => String(h.slot)))) {
      const before = all.reduce((sum, h) => (String(h.slot) === slot && h.at !== frames ? sum + avg(h) : sum), 0);
      settle(last.filter((h) => String(h.slot) === slot), Number(bySlot.get(slot) ?? 0) - before);
    }
  } else {
    const before = all.reduce((sum, h) => (h.at === frames ? sum : sum + avg(h)), 0);
    settle(last, Number(run.fightTotal) - before);
  }
  return dropped.size ? all.filter((h) => !dropped.has(h)) : all;
}
const popcount = (m: number): number => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};

/** Each hit `run.state.hits` counted (the same end-of-fight cut as `toRunLite`), with its crit as the damage formula
 *  read it: [Crit Rate %, Crit DMG %], null where it cannot crit. A traced run only — an untraced one keeps no
 *  snapshot, and teamrun.ts drops each hit's `res` once the fight is over — so the hits are matched back to the
 *  snapshots that dealt them: a plain cast by member, frame and damage, a split press's landed hits (its `hitLog`)
 *  by member and damage. A hit no snapshot claims takes its member's damage-weighted crit (none on the fixture or on
 *  David's teams: every hit matched, the matched damage equal to the hits' to the point). */
export function hitCritsOf(E: RileyEngine, run: any): Array<[number, number] | null> {
  const { teamrun: R, stats: St } = E;
  if (!run?.rotationLines || !run.state) throw new Error("hitCritsOf: the run is not traced (runTeam(…, true))");
  type Crit = [number, number] | null;
  const framed = new Map<string, Crit[]>();
  const loose = new Map<string, Crit[]>();
  const weighted = new Map<string, [w: number, cr: number, cd: number]>();
  const push = (m: Map<string, Crit[]>, k: string, v: Crit): void => {
    const a = m.get(k);
    if (a) a.push(v);
    else m.set(k, [v]);
  };
  const weigh = (who: string, crit: Crit, avg: number): void => {
    if (!crit || !(avg > 0)) return;
    const w = weighted.get(who) ?? [0, 0, 0];
    weighted.set(who, [w[0] + avg, w[1] + crit[0] * avg, w[2] + crit[1] * avg]);
  };
  for (const line of (run.rotationLines as any[][]).flat()) {
    if (line.aggregate) continue;
    for (const part of R.hitsOf(line) as any[]) {
      const crit = critOf(St, part);
      const who = `${part.slot ?? part.member}|${part.member}`;
      if (part.hitLog?.length) {
        for (const e of part.hitLog as Array<{ avg: number; crit: number; noCrit: number }>) {
          const c = loggedCrit(e, crit);
          push(loose, `${who}|${e.avg}`, c);
          weigh(who, c, Number(e.avg));
        }
      } else if (part.avg) {
        push(framed, `${who}|${part.starts}|${part.avg}`, crit);
        weigh(who, crit, Number(part.avg));
      }
    }
  }
  const out: Crit[] = [];
  for (const h of countedHits(run)) {
    const who = `${h.slot ?? h.member}|${h.member}`;
    const a = framed.get(`${who}|${h.at}|${h.avg}`);
    if (a?.length) {
      out.push(a.shift()!);
      continue;
    }
    const b = loose.get(`${who}|${h.avg}`);
    if (b?.length) {
      out.push(b.shift()!);
      continue;
    }
    const w = weighted.get(who);
    out.push(w && w[0] > 0 ? [w[1] / w[0], w[2] / w[0]] : null);
  }
  return out;
}

const critCell = (c: [number, number] | null): [number, number] | null => (c ? [r2(c[0]), r2(c[1])] : null);

/** The live traced `TeamRun` as a RunLite. The only function that reads his run, line and snapshot fields. */
export function toRunLite(E: RileyEngine, run: any, meta: { picks: RileyPick[]; account: RileyAccount | null; subs: SubsMode }): RunLite {
  const { teamrun: R, stats: St, model: M } = E;
  if (!run?.rotationLines || !run.state) throw new Error("toRunLite: the run is not traced (runTeam(…, true))");
  const members: any[] = run.members;
  const combos: any[] = run.combo;
  const names: string[] = members.map((m) => String(m.name));
  const bySlot: Map<string, number> = run.bySlot;
  const total = Number(run.total);
  const erRolls: number[] = R.erRollsFor(run.teamKey, members, combos);
  const detail = M.detailFor(run);

  const slots = [...names];
  const slotOf = (name: string): number => {
    let i = slots.indexOf(name);
    if (i < 0) i = slots.push(name) - 1;
    return i;
  };
  for (const name of bySlot.keys()) slotOf(name);

  const buffs: Array<[string, string]> = [];
  const buffIndex = new Map<string, number>();
  const refs = (held: Array<{ name: string; source: string; left: number }> | undefined): HeldRef[] =>
    (held ?? []).map((h) => {
      const id = `${h.name}\u0000${h.source}`;
      let i = buffIndex.get(id);
      if (i === undefined) {
        i = buffs.push([String(h.name), String(h.source)]) - 1;
        buffIndex.set(id, i);
      }
      return [i, Math.round(Number(h.left) || 0)];
    });

  const rows: RunRow[] = [];
  const allLines = (run.rotationLines as any[][]).flat();
  // his report's words for the cuts it reads off the press after (a break, an animated Outro): model.ts reports the
  // whole run's lines at once
  const nextOf = nextInputs(St, allLines);
  for (const line of allLines) {
    // a field window's summary line stands for hits that are lines of their own: display-only, never counted
    if (line.aggregate) continue;
    const s = line.snap;
    let weight = 0, crw = 0, cdw = 0, over = 0;
    let first: [number, number] | null = null;
    for (const part of R.hitsOf(line) as any[]) {
      const crit = critOf(St, part);
      if (!crit) continue;
      first ??= crit;
      const a = Number(part.avg) || 0;
      weight += a;
      crw += crit[0] * a;
      cdw += crit[1] * a;
      if (crit[0] >= 100) over += a;
    }
    const row: RunRow = {
      member: names.indexOf(s.member),
      action: String(s.action.name),
      cast: St.CAST_NAME[s.action.cast] ?? null,
      section: Number(s.section ?? 0),
      frame: Number(s.frame),
      frames: Number(s.frames),
      active: !!s.active,
      energy: Math.round(s.shownAfter?.[0] ?? s.energy ?? 0),
      concerto: Math.round(s.shownAfter?.[1] ?? s.concerto ?? 0),
      avg: Math.round(Number(line.avg) || 0),
      held: { local: refs(s.heldLocal), global: refs(s.heldGlobal), enemy: refs(s.heldEnemy) },
    };
    const slot = slotOf(String(s.slot ?? s.member));
    if (slot !== row.member) row.slot = slot;
    if (line.id !== s.action.name) row.label = String(line.id);
    const tag = pressTag(St, s, nextOf.has(s) ? nextOf.get(s) : s.nextInput);
    if (tag) row.tag = tag;
    if (s.triggered) row.triggered = true;
    if (line.spill) row.spill = true;
    if (s.endsLoop) row.endsLoop = true;
    if (first) {
      // a line that dealt nothing reads its first critable cast's crit
      row.critRate = r2(weight > 0 ? crw / weight : first[0]);
      row.critDmg = r2(weight > 0 ? cdw / weight : first[1]);
      row.critOver = Math.round(over);
    }
    rows.push(row);
  }

  // every hit runTeam counted: it files hits by rotation and drops what lands after the fight's last frame
  const hits: RunLite["hits"] = [];
  for (const h of countedHits(run)) {
    hits.push([Number(h.at), slotOf(String(h.slot)), names.indexOf(h.member), Math.round(Number(h.avg) || 0)]);
  }

  const needs: Record<string, EnergyNeedLite> = {};
  for (const [name, n] of detail.needs as Map<string, any>) {
    needs[name] = {
      bar: n.bar ?? null,
      minEr: Number(n.minEr ?? 0),
      constant: Number(n.constant ?? 0),
      gen: n.gen ? { hit: n.gen.hit, flat: n.gen.flat, spend: n.gen.spend, shared: (n.gen.shared as Array<[string, number]>).map(([who, v]) => [who, v]) } : null,
    };
  }

  return {
    v: RUN_LITE_VERSION,
    teamKey: String(run.teamKey),
    rowKey: `${run.teamKey}-${combos.map((c) => c.key).join("-")}`,
    engine: { commit: E.commit, cost: "mine", account: meta.account?.key ?? "", builds: meta.account?.buildsKey ?? "", subs: meta.subs },
    units: { energy: Number(St.ENERGY_UNIT ?? 100), concerto: Number(St.CONCERTO_UNIT ?? 100), fps: FPS },
    total: r2(total),
    bySlot: Object.fromEntries([...bySlot].map(([k, v]) => [k, r2(v)])),
    seconds: r4(Number(run.seconds)),
    sectionSeconds: (run.sectionSeconds as number[]).map(r4),
    sectionTotals: (run.sectionTotals as number[]).map((x) => Math.round(x)),
    members: members.map((_, i) => memberOf(E, members, combos, meta.picks, erRolls, i, bySlot, total)),
    slots,
    buffs,
    rows,
    hits,
    hitCrit: hitCritsOf(E, run).map(critCell),
    needs,
    ...warningOf(run),
    ...floorField(energyFloorOf(R, String(run.teamKey), members, combos, run.warning)),
  };
}

/** A run's cumulative damage over the fight — what a kill time reads (the ToA clear check). Small where a RunLite
 *  is 55–230 KB: no rows, no buffs, one point per frame a hit landed on. */
export interface FightCurve {
  teamKey: string;
  rowKey: string;
  commit: string;
  /** team DPS over the fight (opener + 3 loops) */
  total: number;
  /** the fight's length; nothing lands after it — a kill past it is an extrapolation */
  seconds: number;
  sectionSeconds: number[];
  sectionTotals: number[];
  /** [frame (60 per second), damage dealt up to and including that frame], frames ascending */
  points: Array<[frame: number, cumulative: number]>;
  /** every hit counted, in landing order, with its crit — only when the curve was asked for its spread (`fightCurve`'s
   *  `spread`): [frame, member index, damage (its average), Crit Rate %, Crit DMG %], 0 / 100 where it cannot crit */
  critHits?: Array<[frame: number, member: number, avg: number, critRate: number, critDmg: number]>;
}

/** A finished run (traced or not) as its damage curve. Reads the same fields `toRunLite` does — the hits
 *  runTeam counted, dropped past the fight's last frame — and nothing else. */
export function toFightCurve(E: RileyEngine, run: any): FightCurve {
  if (!run?.state) throw new Error("toFightCurve: the run kept no fight state");
  const byFrame = new Map<number, number>();
  for (const h of countedHits(run)) {
    const at = Number(h.at);
    byFrame.set(at, (byFrame.get(at) ?? 0) + (Number(h.avg) || 0));
  }
  const points: Array<[number, number]> = [];
  let sum = 0;
  for (const at of [...byFrame.keys()].sort((a, b) => a - b)) {
    sum += byFrame.get(at)!;
    points.push([at, Math.round(sum)]);
  }
  const combos: any[] = run.combo;
  return {
    teamKey: String(run.teamKey),
    rowKey: `${run.teamKey}-${combos.map((c) => c.key).join("-")}`,
    commit: E.commit,
    total: r2(Number(run.total)),
    seconds: r4(Number(run.seconds)),
    sectionSeconds: (run.sectionSeconds as number[]).map(r4),
    sectionTotals: (run.sectionTotals as number[]).map((x) => Math.round(x)),
    points,
  };
}

/** A RunRow's held buffs in the documented `{ name, source, left }` shape. */
export function heldOf(run: Pick<RunLite, "buffs">, row: RunRow, kind: keyof RunRow["held"]): Array<{ name: string; source: string; left: number }> {
  return row.held[kind].map(([i, left]) => ({ name: run.buffs[i]![0], source: run.buffs[i]![1], left }));
}

/* --------------------------------------------------------------------------------------- solve, trace */

function teamOf(E: RileyEngine, teamKey: string): any[] | null {
  const members = (E.model.TEAMS as Record<string, any[]>)[teamKey];
  return Array.isArray(members) ? members : null;
}

/** The members `blocked` names, app keys. */
const hiddenOf = (appKeys: string[], blocked: readonly string[] | undefined): string[] => (blocked?.length ? [...new Set(appKeys.filter((k) => blocked.includes(k)))] : []);

/** Picks → his combos, checked the way a `#team=` row key is (`model.rowFromKey`): every index on the
 *  loadout's lists, the echo pick legal in this team, a "My build" pick only while that build is registered. */
function combosOf(E: RileyEngine, teamKey: string, members: any[], picks: RileyPick[]): any[] {
  const stale = (): RunError => runError("stalePicks", `${teamKey}: these picks no longer fit the team at wuwa_calc ${E.commit} — solve it again`);
  if (picks.length !== members.length) throw stale();
  const combos = picks.map((p, i) => {
    const l = members[i].loadout;
    if (!l.refinements[p.weapon]?.[p.refine] || !l.echoLoadouts[p.echo] || !l.mainstats[p.mainstat]) throw stale();
    return E.solver.comboOf(l, p);
  });
  const row = E.model.rowFromKey(`${teamKey}-${combos.map((c) => c.key).join("-")}`);
  if (!row) throw stale();
  return row.combo;
}

/** The best `mine` row per team key, in the order asked. Teams with a member the app has not released, with
 *  no build at the account's state, or that his list no longer has are reported as skipped, never thrown.
 *  `onProgress(done, total)` after each team. */
export function solveMine(E: RileyEngine, teamKeys: string[], opts: RunOptions & { onProgress?: (done: number, total: number) => void; isCancelled?: () => boolean } = {}): MineSolve[] {
  registerAccount(E, opts.account ?? null);
  const out: MineSolve[] = [];
  for (const key of teamKeys) {
    if (opts.isCancelled?.()) break;
    out.push(solveOne(E, key, opts));
    opts.onProgress?.(out.length, teamKeys.length);
  }
  return out;
}

/** One team's solve — the unit `solveMine` and the worker's cancellable loop walk. */
export function solveOne(E: RileyEngine, teamKey: string, opts: RunOptions = {}): MineSolve {
  const S = E.solver;
  const R = E.teamrun;
  registerAccount(E, opts.account ?? null);
  const members = teamOf(E, teamKey);
  if (!members) return { teamKey, names: [], appKeys: [], status: "skipped", reason: "unknownTeam", message: `wuwa_calc ${E.commit} has no team ${teamKey}`, fieldable: false, best: null };
  const names = members.map((m) => String(m.name));
  const appKeys = names.map(appKeyOf);
  const fieldable = members.every((m) => !!S.accountOf(m)?.owned);
  const base = { teamKey, names, appKeys, fieldable };
  const hidden = hiddenOf(appKeys, opts.blocked);
  if (hidden.length) {
    return { ...base, status: "skipped", reason: "notInApp", notInApp: hidden, message: UNRELEASED_MESSAGE, best: null };
  }
  const subs = opts.subs ?? DEFAULT_SUBS;
  const filters = mineFilters(E, subs, !!opts.matrix);
  if (!members.every((m) => S.hasBuild(m, filters))) {
    return { ...base, status: "skipped", reason: "noBuild", message: "no build at this account's state (a member's rotation needs a higher sequence)", best: null };
  }
  let solved: any;
  try {
    solved = S.solveTeam(teamKey, members, filters, null);
  } catch (e) {
    // optimizeTeam refuses a team a member can't fill their bar / reach their crit floor in
    return { ...base, status: "skipped", reason: "error", message: e instanceof Error ? e.message : String(e), best: null };
  }
  // since Riley's c37c7f4 solveTeam no longer throws: a team optimizeTeam finds no build for comes back with no picks
  // and no rows, and one whose solve threw keeps one row on an error score (`RowScore.error`, every figure 0)
  if (!solved.picks?.length && !solved.rows?.length) {
    return { ...base, status: "skipped", reason: "noBuild", message: "no build at this account's state (his optimizer found none)", best: null };
  }
  if (solved.scores?.[0]?.error) {
    // his solveTeam caught the throw of its own run (since his f63d70a: a press not valid at this state): worded as
    // every other run of his that stops, with the team's names
    return { ...base, status: "skipped", reason: "error", message: refusedRun(new Error(String(solved.scores[0].error)), members).message, best: null };
  }
  // the table's row, not the bare best picks: the spread mode settles its main stats (syncTeamsHeadless does the same)
  const fromRows = !!solved.rows?.[0];
  const raw: any[] = fromRows ? solved.rows[0] : solved.picks;
  const picks = raw.map(normPick);
  const combos = raw.map((p, j) => S.comboOf(members[j].loadout, p));
  let score: any;
  let erRolls: number[];
  try {
    score = fromRows && solved.scores?.[0] ? solved.scores[0] : R.scoreOf(runOrRefuse(E, teamKey, members, combos, false));
    erRolls = R.erRollsFor(teamKey, members, combos);
  } catch (e) {
    // a run of his that stops (a press not valid at this state, `runOrRefuse`) costs this team only
    const message = refusedRun(e, members).message;
    return { ...base, status: "skipped", reason: "error", message, best: null };
  }
  return { ...base, status: "ok", best: rowOf(E, teamKey, members, combos, picks, score, erRolls) };
}

/** A scored row as plain data. */
function rowOf(E: RileyEngine, teamKey: string, members: any[], combos: any[], picks: RileyPick[], score: any, erRolls: number[]): SolvedRow {
  const bySlot = new Map<string, number>(score.bySlot);
  const total = Number(score.total);
  return {
    rowKey: `${teamKey}-${combos.map((c) => c.key).join("-")}`,
    picks,
    total: r2(total),
    bySlot: Object.fromEntries([...bySlot].map(([k, v]) => [k, r2(v)])),
    seconds: r4(Number(score.seconds)),
    dpr: teamDprOf(score.sectionTotals),
    members: members.map((_, i) => memberOf(E, members, combos, picks, erRolls, i, bySlot, total)),
    ...warningOf(score),
    ...floorField(energyFloorOf(E.teamrun, teamKey, members, combos, typeof score.warning === "string" ? score.warning : undefined)),
  };
}

/** What each member may wear in this team, by the engine's names: a set only where the team meets what it asks. */
export function gearListsOf(E: RileyEngine, members: any[]): GearLists[] {
  return members.map((m) => ({
    echoes: (E.solver.echoPicks(m, members) as number[]).map((at) => {
      const e = m.loadout.echoLoadouts[at];
      return { at, sets: (e.sets as any[]).map((g) => String(g.name)), mainEcho: String(e.mainslot.name) };
    }),
    mainStats: (m.loadout.mainstats as any[]).map((x) => String(x.name)),
  }));
}

/** One team on the gear the player wears: `base` (the solve's picks: weapon, sequence, spread) with the worn sets, main
 *  echoes and main stats in place of the solver's, run once untraced. 9 to 16 ms in the browser. Throws a `RunError`
 *  where the engine refuses the team, as every other run of it. */
export function runWorn(E: RileyEngine, teamKey: string, base: RileyPick[], opts: RunOptions = {}): WornRow {
  registerAccount(E, opts.account ?? null);
  const members = teamOf(E, teamKey);
  if (!members) throw runError("unknownTeam", `wuwa_calc ${E.commit} has no team ${teamKey}`);
  const hidden = hiddenOf(members.map((m) => appKeyOf(m.name)), opts.blocked);
  if (hidden.length) throw runError("notInApp", UNRELEASED_MESSAGE, { notInApp: hidden });
  const gear = opts.account?.gear;
  const { picks, off } = gear
    ? wornPicks(gearListsOf(E, members), members.map((m) => gear[String(m.name)] ?? null), base.map(normPick))
    : { picks: base.map(normPick), off: base.map(() => []) };
  const combos = combosOf(E, teamKey, members, picks);
  const score = E.teamrun.scoreOf(runOrRefuse(E, teamKey, members, combos, false));
  return { ...rowOf(E, teamKey, members, combos, picks, score, E.teamrun.erRollsFor(teamKey, members, combos)), off };
}

/** A solve with its `worn` row. A team the engine cannot run on the worn gear comes back skipped, like one it cannot
 *  solve: no figure "on your echoes" is ever the solver's own pick unsaid. */
export function withWorn(solve: MineSolve, worn: WornRow | { error: string }): MineSolve {
  return "error" in worn ? { ...solve, status: "skipped", reason: "error", message: worn.error, best: null } : { ...solve, worn };
}

/** `runWorn` for every solved team of a list; the skipped ones pass through. */
export function wornOf(E: RileyEngine, solves: readonly MineSolve[], opts: RunOptions = {}): MineSolve[] {
  return solves.map((s) => (s.best ? withWorn(s, wornOrError(E, s.teamKey, s.best.picks, opts)) : s));
}

/** `runWorn`, with a refusal as words: one team's stop never costs the list. */
export function wornOrError(E: RileyEngine, teamKey: string, base: RileyPick[], opts: RunOptions = {}): WornRow | { error: string } {
  try {
    return runWorn(E, teamKey, base, opts);
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** The live traced run (`runTeam(key, members, combos, true)`) on these picks — `picks` null solves first.
 *  For a caller that needs his objects (an import); everything else wants `tracedRun`. */
export function traceLive(E: RileyEngine, teamKey: string, picks: RileyPick[] | null, opts: RunOptions = {}): { run: any; picks: RileyPick[] } {
  registerAccount(E, opts.account ?? null);
  const members = teamOf(E, teamKey);
  if (!members) throw runError("unknownTeam", `wuwa_calc ${E.commit} has no team ${teamKey}`);
  const hidden = hiddenOf(members.map((m) => appKeyOf(m.name)), opts.blocked);
  if (hidden.length) throw runError("notInApp", UNRELEASED_MESSAGE, { notInApp: hidden });
  let chosen = picks?.map(normPick) ?? null;
  if (!chosen) {
    const solved = solveOne(E, teamKey, opts);
    if (!solved.best) throw runError(solved.reason ?? "error", solved.message ?? `${teamKey} has no build`);
    chosen = solved.best.picks;
  }
  const combos = combosOf(E, teamKey, members, chosen);
  return { run: runOrRefuse(E, teamKey, members, combos, true), picks: chosen };
}

/** An untraced `runTeam` on fixed picks as its damage curve — under whatever enemy profile the caller set around
 *  it (src/sim/endgame/effects.ts `withFloorProfile`). Picks are required: a solve never runs profiled (the
 *  solver's caches don't key on the profile), so the best row comes from an unprofiled `solveMine` first. */
export function fightCurve(E: RileyEngine, teamKey: string, picks: RileyPick[], opts: RunOptions = {}, spread: CurveSpread = null): FightCurve {
  registerAccount(E, opts.account ?? null);
  const members = teamOf(E, teamKey);
  if (!members) throw runError("unknownTeam", `wuwa_calc ${E.commit} has no team ${teamKey}`);
  const hidden = hiddenOf(members.map((m) => appKeyOf(m.name)), opts.blocked);
  if (hidden.length) throw runError("notInApp", UNRELEASED_MESSAGE, { notInApp: hidden });
  const combos = combosOf(E, teamKey, members, picks.map(normPick));
  if (!spread) return toFightCurve(E, runOrRefuse(E, teamKey, members, combos, false));
  if (spread !== "trace") {
    // borrow the crits of a traced run of the same picks: the same hits, frame for frame and member for member
    const run = runOrRefuse(E, teamKey, members, combos, false);
    const kept = countedHits(run);
    const ref = spread.critHits ?? [];
    const names: string[] = run.members.map((m: any) => String(m.name));
    if (kept.length === ref.length && kept.every((h, i) => Number(h.at) === ref[i]![0] && names.indexOf(h.member) === ref[i]![1])) {
      return { ...toFightCurve(E, run), critHits: kept.map((h, i) => [ref[i]![0], ref[i]![1], Math.round(Number(h.avg) || 0), ref[i]![3], ref[i]![4]]) };
    }
    // the hits moved (they never have on David's account): trace this one too
  }
  const run = runOrRefuse(E, teamKey, members, combos, true);
  const names: string[] = run.members.map((m: any) => String(m.name));
  const crits = hitCritsOf(E, run);
  return {
    ...toFightCurve(E, run),
    critHits: countedHits(run).map((h, i) => [Number(h.at), names.indexOf(h.member), Math.round(Number(h.avg) || 0), crits[i] ? r2(crits[i]![0]) : 0, crits[i] ? r2(crits[i]![1]) : 100]),
  };
}

/** How `fightCurve` gets each hit's crit: not at all (null, the fast untraced curve), from a traced run of its own
 *  ("trace", ~5× the cost), or borrowed from a curve that has them — a traced run of the same picks under an enemy
 *  that leaves crit alone (RES, level, DMG Bonus and DMG-taken change a hit's size, never its Crit Rate / Crit DMG). */
export type CurveSpread = null | "trace" | Pick<FightCurve, "critHits">;

/** `runTeam(…, true)` on these picks (null: the best `mine` row) as a RunLite. Throws a `RunError` for a team
 *  with an unreleased member (released content only), a stale key or stale picks. */
export function tracedRun(E: RileyEngine, teamKey: string, picks: RileyPick[] | null, opts: RunOptions = {}): RunLite {
  const { run, picks: used } = traceLive(E, teamKey, picks, opts);
  return toRunLite(E, run, { picks: used, account: opts.account ?? null, subs: opts.subs ?? DEFAULT_SUBS });
}

/** The same traced run as an import reads it (rankings/tracedTeam.ts): the loop's casts as the engine pressed them, which
 *  `RunLite` folds into rows. For a saved team brought up to date away from /rankings (followTeams/runSync.ts). */
export function importRun(E: RileyEngine, teamKey: string, picks: RileyPick[] | null, opts: RunOptions = {}): TracedTeam {
  return readTracedRun(E, traceLive(E, teamKey, picks, opts).run);
}
