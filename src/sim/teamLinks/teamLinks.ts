// Wuthering Tools+ — the plus team tools one team can open, as one link set every team page shares (batch 21, seam S5):
// its wuwa_calc cue card and fight timeline (/rotation, the composition at the account), the energy check, Build my
// team, the buffs its first member can receive (/buffs?for=) and the Tower check. A saved team carries its id, so Energy
// and Build my team open on that team; an unsaved one is named by its three members. The page a strip sits on leaves
// its own link out (`omit`). Pure: the links and the words, so TeamPlusLinks.vue and the pages that show a strip stay
// thin views.
//
// Also the two ways onto a row of Riley's table that /matrix links to: its rotation (`rotationLinkOf`) and its own page
// on Team rankings (`rankingsLinkOf`), the same logic MatrixTeamCard builds inline.
import { rankingsMineHash } from "../account/accountState";
import { characterShortName } from "../display/names";
import { rotationPath, type RotationTarget } from "../rotation/hash";

export type TeamLinkId = "cue" | "build" | "energy" | "rankings" | "timeline" | "buffs" | "endgame";

export interface TeamPlusLink {
  id: TeamLinkId;
  label: string;
  to: string;
  /** what the page does, for the title and screen readers */
  title: string;
}

export interface TeamLinkOptions {
  /** the saved team's id (the Teams page's), when the three are one: Energy and Build my team open on that team */
  savedTeamId?: string | null;
  /** re-gear this one member, teammates keeping their echoes (Build my team's `only=`) */
  only?: string | null;
  /** the page the strip sits on, left out (one id or several) */
  omit?: TeamLinkId | ReadonlyArray<TeamLinkId> | null;
  /** the exact /rotation target when the page has one (one of Riley's rows); else the composition */
  rotationTarget?: RotationTarget | null;
  /** whose received buffs the Buff finder link lists; default the first member */
  buffsFor?: string | null;
}

/** The order every strip shows them in: the four a player goes to most, then the rest, drawn quieter. */
export const TEAM_LINK_IDS: readonly TeamLinkId[] = ["cue", "build", "energy", "rankings", "timeline", "buffs", "endgame"];

/** Drawn as buttons; the others are quiet links after them. */
export const TEAM_LINKS_FIRST: readonly TeamLinkId[] = ["cue", "build", "energy", "rankings"];

/** The three app character keys of a full team, else null (wuwa_calc teams are always three). */
export function teamCharsOf(characterIds: ReadonlyArray<string | null | undefined>): string[] | null {
  const ids = characterIds.filter((id): id is string => Boolean(id));
  return ids.length === 3 ? ids : null;
}

const q = (params: Record<string, string | null | undefined>): string => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const text = s.toString().replace(/%2C/g, ",");
  return text ? `?${text}` : "";
};

/** /energy on this team: its card first when the team is saved (EnergyView reads `team=`), else the whole check. */
export const energyLinkOf = (savedTeamId?: string | null): string => `/energy${q({ team: savedTeamId })}`;

/** /build-team on this team: the saved team (`team=`) or the three (`members=`), one member alone with `only=`. */
export const buildTeamLinkOf = (chars: ReadonlyArray<string>, opts: { savedTeamId?: string | null; only?: string | null } = {}): string =>
  `/build-team${q(opts.savedTeamId ? { team: opts.savedTeamId, only: opts.only } : { members: chars.join(","), only: opts.only })}`;

/** /buffs listing what one resonator can receive (the Buff finder reads an app key, a slug or the shown name). */
export const buffsLinkOf = (appKey: string): string => `/buffs${q({ for: appKey })}`;

export function teamPlusLinks(chars: ReadonlyArray<string>, opts: TeamLinkOptions = {}): TeamPlusLink[] {
  const target: RotationTarget = opts.rotationTarget ?? { kind: "chars", chars: [...chars] };
  const omit = new Set<TeamLinkId>(opts.omit == null ? [] : typeof opts.omit === "string" ? [opts.omit] : opts.omit);
  const buffsFor = opts.buffsFor && chars.includes(opts.buffsFor) ? opts.buffsFor : chars[0];
  const onlyName = opts.only ? characterShortName(opts.only) : "";
  const all: TeamPlusLink[] = [
    { id: "cue", label: "Cue card", to: rotationPath(target), title: "wuwa_calc's rotation for this team, one line per swap, with a play-along timer" },
    {
      id: "rankings",
      label: "Team rankings",
      to: `/rankings${rankingsMineHash([...chars])}`,
      title: "wuwa_calc's teams with these three, ranked at your sequences and weapons",
    },
    { id: "timeline", label: "Fight timeline", to: rotationPath(target, { tab: "timeline" }), title: "Who is on field when, buff uptime and kill times, on wuwa_calc's frame clock" },
    {
      id: "energy",
      label: "Energy check",
      to: energyLinkOf(opts.savedTeamId),
      title: opts.savedTeamId
        ? "How much Energy Regen each member needs in this team's rotation, against their build"
        : "How much Energy Regen each member of your saved teams needs in their team's rotation, against their build",
    },
    {
      id: "build",
      label: onlyName ? `Re-gear ${onlyName}` : "Build my team",
      to: buildTeamLinkOf(chars, opts),
      title: onlyName
        ? `New echoes for ${onlyName} from your inventory, for this team, the teammates keeping theirs`
        : "Echoes for all three from your inventory, planned for this team together",
    },
    ...(buffsFor
      ? [{ id: "buffs" as const, label: "Buff finder", to: buffsLinkOf(buffsFor), title: `Every buff ${characterShortName(buffsFor)} can receive, and who in the game gives it` }]
      : []),
    { id: "endgame", label: "Tower check", to: "/endgame", title: "This season's Tower of Adversity floors against the teams you can field" },
  ];
  return TEAM_LINK_IDS.flatMap((id) => all.filter((l) => l.id === id && !omit.has(id)));
}

/** A row of Riley's table (the /matrix plan's team), as /rotation names it: the row itself (its key spells the picks)
 *  with the three members beside it as the guard; a bare team key when the row key has no picks. */
export function rotationLinkOf(row: { teamKey: string; rowKey: string; appKeys: ReadonlyArray<string> }, opts: { tab?: "cue" | "timeline" } = {}): string {
  return rotationPath({ kind: "team", teamKey: row.teamKey, rowKey: row.rowKey.includes("-") ? row.rowKey : null, picks: null, members: [...row.appKeys] }, opts);
}

/** The same row's own page on Riley's table (his `t=` address, at My account on the player's builds, every Matrix on):
 *  a filter by three names would not do, since a name in his `r=` filter is one build of that resonator and a team that
 *  fields another build of theirs is not listed (2026-12-02: Xuanling · Suisui + Chisa read "0 teams"). */
export const rankingsLinkOf = (rowKey: string): { path: string; hash: string } => ({ path: "/rankings", hash: `#mx=true&tc=mine&sb=m&t=${rowKey}` });

/** The saved team these three are, when the id given names a team with exactly these members (any order): an id read
 *  from elsewhere (the Teams page's open team in sessionStorage) is used only when it still names this team. */
export function savedTeamIdFor(
  chars: ReadonlyArray<string>,
  id: string | null | undefined,
  teams: ReadonlyArray<{ id: string; characterIds: ReadonlyArray<string | null> }>,
): string | null {
  if (!id) return null;
  const team = teams.find((t) => t.id === id);
  const ids = team ? teamCharsOf(team.characterIds) : null;
  if (!ids) return null;
  const a = [...ids].sort().join("+");
  const b = [...chars].sort().join("+");
  return a === b ? id : null;
}

/** The one saved team that is these three (any order), for a page that names a team by its members (/rotation): null
 *  when none is, or when two saved teams are (nothing tells which). */
export function savedTeamOf(chars: ReadonlyArray<string>, teams: ReadonlyArray<{ id: string; characterIds: ReadonlyArray<string | null> }>): string | null {
  const want = [...chars].sort().join("+");
  const hits = teams.filter((t) => {
    const ids = teamCharsOf(t.characterIds);
    return ids != null && [...ids].sort().join("+") === want;
  });
  return hits.length === 1 ? hits[0]!.id : null;
}

/** The members wuwa_calc ran without the account's build (not set up in the calculator), said the way /rotation says
 *  it — "Mornye and Lynae are not set up in the calculator, so wuwa_calc runs them at S0 R1." — or "" when every
 *  member is the player's own. Without it the panel's "at your account" DPS reads as the player's. */
export function notSetUpText(members: ReadonlyArray<{ appKey: string; owned: boolean; sequence: number; refinement: number }>): string {
  const list = members.filter((m) => !m.owned);
  if (!list.length) return "";
  const and = (items: string[]): string => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0] ?? "");
  const same = list.every((m) => m.sequence === list[0]!.sequence && m.refinement === list[0]!.refinement);
  const worn = same
    ? `${list.length > 1 ? "them" : characterShortName(list[0]!.appKey)} at S${list[0]!.sequence} R${list[0]!.refinement}`
    : and(list.map((m) => `${characterShortName(m.appKey)} at S${m.sequence} R${m.refinement}`));
  return `${and(list.map((m) => characterShortName(m.appKey)))} ${list.length > 1 ? "are" : "is"} not set up in the calculator, so wuwa_calc runs ${worn}.`;
}
