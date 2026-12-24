// Wuthering Tools+: a traced run of Riley's engine as an import reads it, in plain data (batch 36). `prepareTeamImport`
// (importFromRankings.ts) needs the engine's own objects for one thing only, the casts of the fight; what it makes of them
// needs this app's characters, which the solver worker never loads. So the reading stands here, in the worker or on the
// main thread, and the mapping stays there: a sync can run from any page (followTeams/runSync.ts), and both ways
// read one run through one function. Every distinct cast stands once and the loop names them by their place, which keeps
// the message small: 10 to 48 KB as JSON for the seven teams it was measured on.
import { enemyStacksOf, type Cast } from "./castMapper";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface TracedMember {
  /** Riley's resonator name */
  name: string;
  mainDps: boolean;
  sequence: number;
  refinement: number;
  weapon: string;
  /** the engine's labels of the echoes and the main stats run */
  echo: string;
  mainStats: string;
  /** `loopChangesAt` of the loadout */
  loopChangesAt: number[];
}

export interface TracedTeam {
  /** Riley's team DPS for the run */
  total: number;
  /** the loop's length in seconds (`loopSecondsOf`) */
  duration: number | null;
  members: TracedMember[];
  /** every distinct cast of the whole run, all complete rotations */
  casts: Cast[];
  /** the last complete rotation, hit by hit in landing order: who, into which slot, and the cast's place in `casts` */
  loop: Array<{ member: string; enemy: boolean; cast: number }>;
  /** per member, the casts of the whole run that are their own (the kit multipliers are pooled over them) */
  own: Record<string, number[]>;
}

/** the steady-state loop a Rotation presses, as the sequence of cast names (groups unfolded) */
const loopSequence = (rotation: any): string => {
  const out: string[] = [];
  const add = (a: any): void => { if (a?.actions?.length) a.actions.forEach(add); else out.push(String(a?.name ?? "")); };
  for (const a of rotation?.intro?.body ?? rotation?.opener?.body ?? []) add(a);
  return out.join("|");
};

/** The sequence levels at which a loadout's steady-state loop changes (Riley's `Loadout.rotationAt`): a level whose
 *  loop presses a different sequence of casts than the one below it. A level that only changes an opener or
 *  start-of-combat chain (Aemeath S1, Xuanling S1, Hiyuki S2) is not a loop change — the breakpoints table lists
 *  those separately. A loadout with one loop at every level gives []. */
export function loopChangesAt(loadout: any): number[] {
  const out: number[] = [];
  let prev: any = null;
  for (let n = 0; n <= 6; n++) {
    let r: any = null;
    try {
      r = loadout?.rotationAt?.(n) ?? null;
    } catch {
      r = null;
    }
    if (n > 0 && prev !== null && r !== null && r !== prev && loopSequence(r) !== loopSequence(prev)) out.push(n);
    prev = r;
  }
  return out;
}

/** A traced run's complete rotations (the opener first). Since Riley's 87afee7 a fight is 4 rotations that ends on the
 *  last one's handoff, so all 4 are complete and this keeps them all; from c37c7f4 to f63d70a `rotationLines` ran on
 *  to a rotation cut at 2:00 that `sectionSeconds` did not count, and this dropped it. The loop is the last of these
 *  (loop 3), never the opener. A run without section times (an engine before the frame-accurate one) keeps every
 *  section. */
export function completeRotations<L>(run: { rotationLines?: L[] | null; sectionSeconds?: number[] | null }): L[] {
  const lines = run.rotationLines ?? [];
  const n = run.sectionSeconds?.length ?? 0;
  return n > 0 && n <= lines.length ? lines.slice(0, n) : lines;
}

/** A press Riley's run cut before all its hits landed (since c37c7f4 there is no cancelled form, `cancelOf`: the cut
 *  drops the bullets not committed by its frame as the fight plays): the motion value that landed, in the engine's
 *  units, or null when nothing was cut. Read off the press's own record: `cutAt` (frames from its cast to the next
 *  press), `nextInput` (a swap cuts nothing), each bullet's `commitFrame`; an Outro and a triggered row are never cut.
 *  The same reading as wuwa-tools' rotation-port/export_rotations.mjs `cutOf()`. */
export function cutOfHit(h: any, castName: Record<number, string>, inputName: Record<number, string>): { landed: number } | null {
  const a = h?.action;
  if (!a || a.cancelOf || h.triggered || castName[a.cast] === "Outro" || !a.bullets?.length || a.half) return null;
  if (!(h.cutAt >= 0) || h.cutAt >= a.cutFrame) return null;
  const next = inputName[h.nextInput];
  if (next === "Outro" || next === "Swap In") return null; // INPUT_NAME of SwapOut and SwapIn
  const landed = (a.bullets as any[]).reduce((n, b) => n + (b.commitFrame <= h.cutAt ? b.mv : 0), 0);
  return landed < a.mv ? { landed } : null;
}

/** A traced run's loop length in seconds, rounded to the hundredth: its last section, the loop Riley's table times
 *  ("25.1s") and the one this import presses. Null where the run carries no section times. */
export function loopSecondsOf(run: { sectionSeconds?: number[] | null } | null | undefined): number | null {
  const s = run?.sectionSeconds;
  const v = Array.isArray(s) && s.length ? Number(s[s.length - 1]) : NaN;
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
}

/** What an import needs of a traced run (`runTeam(..., true)`). */
export function readTracedRun(mods: { teamrun: any; solver: any; stats: any }, traced: any): TracedTeam {
  // CAST_NAME holds wuwa_calc's display names ("Tune Break", "Dodge Counter"); the mappers read the enum's own spelling, as
  // rotation-port/export_rotations.mjs does ("TuneBreak", "DodgeCounter"): without the spaces they are the same words.
  // Since c37c7f4 a Tune Rupture / Hack / Concord response is cast TuneBreak too: castMapper.ts skips the break by its name
  // ("Tune Break (Auto Generated)", `isBreakItself`) and maps a response like any cast
  const CAST: Record<number, string> = Object.fromEntries(Object.entries(mods.stats.CAST_NAME as Record<number, string>).map(([k, v]) => [k, v.replace(/ /g, "")]));
  const NODE: Record<number, string> = mods.stats.NODE_NAME;
  // since Riley's frame-accurate engine (2026-10-02) a motion value is stored in hundredths of a percent (3178 = 31.78%)
  const MV_UNIT: number = mods.stats.MV_UNIT ?? 1;
  const INPUT: Record<number, string> = mods.stats.INPUT_NAME ?? {};
  const toCast = (h: any): Cast => {
    const cut = cutOfHit(h, CAST, INPUT);
    return {
    name: h.action.name,
    // the kit's own motion value, not the run's (see castMapper.ts `Cast.mv`); for a press cut before all its hits
    // land, the share that landed, with the whole press in `mvFull` (rotation-port/export_rotations.mjs `cutOf()`)
    mv: (cut ? cut.landed : h.action.mv) / MV_UNIT,
    mvRun: h.mv / MV_UNIT,
    mvFull: cut ? h.action.mv / MV_UNIT : h.action.cancelOf && h.action.cancelOf.mv !== h.action.mv ? h.action.cancelOf.mv / MV_UNIT : null,
    count: 1,
    // c37c7f4 added Cast.None (a field's hit, a queued follow-up, a tick) where the cast was unset: null, as before
    cast: CAST[h.action.cast] === "None" ? null : CAST[h.action.cast] ?? null,
    node: NODE[h.action.node] ?? null,
    queued: !!h.queued,
    triggered: !!h.triggered,
    // what queued the cast: `source` (a HeldBuff) since the frame-accurate engine, `triggeredBy` before
    by: (h.triggeredBy ?? h.source)?.name ?? null,
    held: enemyStacksOf(h.heldEnemy),
    };
  };
  const casts: Cast[] = [];
  const at = new Map<string, number>();
  const placeOf = (cast: Cast): number => {
    const key = JSON.stringify(cast);
    const known = at.get(key);
    if (known !== undefined) return known;
    at.set(key, casts.length);
    return casts.push(cast) - 1;
  };
  // since Riley's 87afee7 a run is 4 complete rotations (the opener and loops 1 to 3): the loop is the last one, loop 3
  const sections: TracedTeam["loop"][] = completeRotations<any[]>(traced).map((lines) =>
    lines.flatMap((line) => mods.teamrun.hitsOf(line) as any[]).map((h) => ({ member: h.member, enemy: h.slot !== h.member, cast: placeOf(toCast(h)) })),
  );
  const own: Record<string, number[]> = {};
  for (const h of sections.flat()) if (!h.enemy) (own[h.member] ??= []).push(h.cast);
  return {
    total: Number(traced.total ?? 0),
    duration: loopSecondsOf(traced),
    members: (traced.members as any[]).map((m, i) => {
      const combo = traced.combo[i];
      return {
        name: m.name,
        mainDps: !!m.mainDps,
        sequence: Number(combo.sequence ?? 0),
        refinement: Number(combo.weapon?.refinement ?? 1),
        weapon: String(combo.weapon?.name ?? ""),
        echo: String(mods.solver.echoLabel(m.loadout, combo.echo) ?? ""),
        mainStats: String(combo.mainstat?.name ?? ""),
        loopChangesAt: loopChangesAt(m.loadout),
      };
    }),
    casts,
    loop: sections[sections.length - 1] ?? [],
    own: Object.fromEntries(Object.entries(own).map(([name, list]) => [name, [...new Set(list)]])),
  };
}
