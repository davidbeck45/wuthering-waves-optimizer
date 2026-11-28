// Wuthering Tools+ batch 8 (lane er-teams): which measured team a resonator with no Energy Regen need is suggested in.
// Pure: the Transducers tab's "Which team do you play them in?" block, and the CLI's `--play` option (coordinator).
import { memberIdOf } from "../energy/energyCheck";
import type { MemberEnergy } from "../energy/energyNeed";
import type { TeamView } from "../energy/useEnergyNeeds";

/** This resonator's member of a measured team (a Rover form as the account holds it), null when not in it. */
export const memberIn = (t: Pick<TeamView, "energy" | "characterIds">, characterId: string): MemberEnergy | null =>
  t.energy?.members.find((m) => memberIdOf(m, t.characterIds) === characterId) ?? null;

/** The measured teams with this resonator in them, strongest first: by the team's damage per second in wuwa_calc at the
 *  account (`energy.total`). One entry per composition (a team listed twice, played and checked, keeps its first). */
export function strongestTeams(teams: readonly TeamView[], characterId: string): TeamView[] {
  const seen = new Set<string>();
  const out: TeamView[] = [];
  for (const t of teams) {
    if (seen.has(t.key) || !t.energy || !t.characterIds.includes(characterId)) continue;
    if (!memberIn(t, characterId)) continue;
    seen.add(t.key);
    out.push(t);
  }
  return out.sort((a, b) => (b.energy?.total ?? 0) - (a.energy?.total ?? 0));
}

/** A member whose Energy Regen need a mark would raise: `from` is the need they have now (their floor, or for the
 *  resonator a row is about the need the row printed for them), null when none; `to` the need after the mark, from `team`. */
export interface RaisedNeed {
  id: string;
  from: number | null;
  to: number;
  team: TeamView;
}

/**
 * The members whose Energy Regen need the marks would raise. A resonator's need is the most any team they are saved or
 * played in asks of them (energyCheck.ts `characterFloors`), so marking a team for one resonator's sake also speaks for
 * its other members: on one account "Use the strongest team for all 15" raised Aemeath's need from 111.3 % (her saved
 * team) to 116.5 % through Verina + Lynae + Aemeath, marked for Verina, and Aemeath's first Transducer pick went from 30,356 to
 * 106,391 damage a Transducer, with nothing on the block saying why (batch 8 second check). Since then a mark on the
 * Transducers tab counts for its resonator only, and the sentence stands where a whole team is marked (the Energy
 * check: a mark with no `id`). `marks`: each row's
 * resonator and the team it would mark; `floorOf`: the need they have now (`useEnergyNeeds().floors`). Biggest rise first.
 */
export function needsRaisedBy(marks: ReadonlyArray<{ id?: string; team: TeamView }>, floorOf: (id: string) => number | null, same = 0.05): RaisedNeed[] {
  const worst = new Map<string, { need: number; team: TeamView }>();
  for (const { team } of marks) {
    for (const m of team.energy?.members ?? []) {
      if (m.need == null) continue;
      const id = memberIdOf(m, team.characterIds);
      const held = worst.get(id);
      if (!held || m.need > held.need) worst.set(id, { need: m.need, team });
    }
  }
  const own = new Map<string, number | null>();
  for (const { id, team } of marks) {
    // a whole-team mark (no id, the Energy check) has no row that printed a need: each member's floor is the baseline
    if (!id) continue;
    const need = memberIn(team, id)?.need ?? null;
    const held = own.get(id);
    own.set(id, held == null ? need : need == null ? held : Math.min(held, need));
  }
  const out: RaisedNeed[] = [];
  for (const [id, w] of worst) {
    const floor = floorOf(id);
    const rowNeed = own.has(id) ? own.get(id)! : null;
    const from = floor == null ? rowNeed : rowNeed == null ? floor : Math.max(floor, rowNeed);
    if (from != null && w.need <= from + same) continue;
    out.push({ id, from, to: w.need, team: w.team });
  }
  return out.sort((a, b) => b.to - (b.from ?? 0) - (a.to - (a.from ?? 0)) || a.id.localeCompare(b.id));
}
