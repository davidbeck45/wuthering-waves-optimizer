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
