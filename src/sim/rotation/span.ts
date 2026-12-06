// Wuthering Tools+ — a stretch of the fight, measured (batch 14, 2026-12-03): the damage that landed between two
// moments, its DPS and who dealt it. The timeline shows it for whatever range is on screen: the whole fight, the
// opener, a loop, or the span the player dragged across the lanes ("what is this burst window worth?").
//
// Read off the run's hits, the same list the fight's DPS and the damage curve are made of, so the whole fight's span
// is the header's DPS to the unit. "The whole fight" is his run's own length (`fightFramesOf`): since his 87afee7 that
// is where the lanes end too (loop 3's handoff); from his c37c7f4 to his f63d70a it was 2 minutes, past the lanes, with
// a rotation the fight's end cut short still landing its hits. A hit belongs to
// the span it lands in, whoever pressed it and whenever: a Liberation cast just before the span whose hits land
// inside it counts, as it does on the curve.
import type { RotationModel } from "./extract";

export interface SpanPart {
  /** the report slot: a member's name, or "Tune Break" */
  name: string;
  /** member index, -1 for a slot that is no member */
  member: number;
  damage: number;
  /** of the span's damage, 0 to 1 */
  share: number;
}

export interface SpanSummary {
  /** frames on the fight clock, [from, to) */
  from: number;
  to: number;
  seconds: number;
  damage: number;
  /** damage over the span's own seconds */
  dps: number;
  /** the span's DPS against the whole fight's, 1 = the same (null for an empty fight) */
  vsFight: number | null;
  /** of the fight's damage, 0 to 1 */
  shareOfFight: number;
  hits: number;
  /** slots that dealt damage in the span, most first */
  parts: SpanPart[];
}

/** The fight's real length in frames: his run's `seconds`. `RotationModel.frames` is where the last full loop ends: the
 *  same frame since his 87afee7 (4 rotations, ending on loop 3's handoff); earlier on an engine whose fight's end cut a
 *  rotation short (extract.ts), whose hits were still the fight's. */
export const fightFramesOf = (model: Pick<RotationModel, "run" | "fps">): number => Math.round(model.run.seconds * model.fps);

export function spanOf(model: Pick<RotationModel, "run" | "fps" | "fightTotal">, from: number, to: number): SpanSummary {
  const end = fightFramesOf(model);
  const lo = Math.max(0, Math.min(from, to, end));
  const hi = Math.max(lo, Math.min(end, Math.max(from, to)));
  const run = model.run;
  const bySlot = new Map<number, number>();
  let damage = 0;
  let hits = 0;
  for (const [at, slot, , avg] of run.hits) {
    // the fight's last frame belongs to the last span, or the whole fight would drop a hit landing exactly on it
    if (at < lo || at > hi || (at === hi && hi < end)) continue;
    damage += avg;
    hits++;
    bySlot.set(slot, (bySlot.get(slot) ?? 0) + avg);
  }
  const seconds = (hi - lo) / model.fps;
  const dps = seconds > 0 ? damage / seconds : 0;
  const fightSeconds = end / model.fps;
  const fightDps = fightSeconds > 0 ? model.fightTotal / fightSeconds : 0;
  const parts: SpanPart[] = [...bySlot]
    .filter(([, d]) => d > 0)
    .map(([slot, d]) => {
      const name = run.slots[slot] ?? "Other";
      return { name, member: run.members.findIndex((m) => m.name === name), damage: d, share: damage > 0 ? d / damage : 0 };
    })
    .sort((a, b) => b.damage - a.damage);
  return {
    from: lo,
    to: hi,
    seconds,
    damage,
    dps,
    vsFight: fightDps > 0 ? dps / fightDps : null,
    shareOfFight: model.fightTotal > 0 ? damage / model.fightTotal : 0,
    hits,
    parts,
  };
}

/** "12 % above the fight's DPS" / "8 % below" / "the fight's DPS" — whole percents; under half a percent is "the same". */
export function vsFightText(s: Pick<SpanSummary, "vsFight">): string | null {
  if (s.vsFight == null) return null;
  const pct = Math.round((s.vsFight - 1) * 100);
  if (pct === 0) return "the fight's own DPS";
  // a no-break space before the percent sign: on a narrow phone the line broke between "(6" and "% above"
  return `${Math.abs(pct)}% ${pct > 0 ? "above" : "below"} the fight's DPS`;
}
