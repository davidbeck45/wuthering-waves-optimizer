// Wuthering Tools+ — "Who instead": for each of the three slots of a team on a brief, who else wuwa_calc's table has
// played beside the other two at the same Team Cost, with that team's DPS against this one's. Pure: only teams the
// table holds (every brief's rows and their sustain alternates, `teamsWith`), so nobody it did not solve is named.
import { mainOf, teamsWith, type InApp, type KitMember, type KitsFile, type KitTeam } from "./kits";

export interface Instead {
  member: KitMember;
  /** the team with them; its DPS is wuwa_calc's on its standard builds */
  team: KitTeam;
  /** that team's DPS against the shown one's, as a fraction */
  vs: number;
  owned: boolean;
}
export interface InsteadSlot {
  out: KitMember;
  rows: Instead[];
  /** how many more the table holds for the slot */
  more: number;
}

/** Up to `keep` names a slot: the ones the account has first, then by DPS. One row a resonator, their best build. */
export function whoInstead(file: Pick<KitsFile, "builds" | "kits">, cost: string, team: KitTeam, inApp: InApp, isOwned: (member: KitMember) => boolean, keep = 3): InsteadSlot[] {
  return team.members.map((out) => {
    const others = team.members.filter((m) => m !== out);
    const stay = others.map((m) => m.name);
    // a Team Cost that raises one resonator raises another one in another team: a row where the two who stay are not at
    // the same sequence and weapon rank would compare the investment, not the newcomer
    const same = (t: KitTeam): boolean => others.every((o) => t.members.some((m) => m.name === o.name && m.sequence === o.sequence && m.rank === o.rank));
    const best = new Map<string, Instead>();
    for (const t of teamsWith(file, cost, stay[0]!, inApp)) {
      const member = t.members.find((m) => !stay.includes(m.name));
      if (!member || member.name === out.name || best.has(member.name) || !same(t)) continue;
      best.set(member.name, { member, team: t, vs: t.dps / team.dps - 1, owned: isOwned(member) });
    }
    const rows = [...best.values()].sort((a, b) => Number(b.owned) - Number(a.owned) || b.team.dps - a.team.dps);
    return { out, rows: rows.slice(0, keep), more: Math.max(0, rows.length - keep) };
  });
}

/** Who a newcomer's buffs are for: the main DPS of the new team, null when that is the newcomer. */
export function helpedBy(row: Pick<Instead, "member" | "team">): KitMember | null {
  const main = mainOf(row.team);
  return main && main.name !== row.member.name ? main : null;
}
