// Wuthering Tools+ — the plus team tools one team can open, as one link set every team page shares (batch 21, seam S5):
// its wuwa_calc cue card and fight timeline (/rotation, the composition at the account), the energy check, Build my
// team, the buffs its first member can receive (/buffs?for=) and the Tower check. A saved team carries its id, so Energy
// and Build my team open on that team; an unsaved one is named by its three members. The page a strip sits on leaves
// its own link out (`omit`). Pure: the links and the words, so TeamPlusLinks.vue and the pages that show a strip stay
// thin views.
//
// Also the two ways onto a row of Riley's table that /matrix links to: its rotation (`rotationLinkOf`) and its own page
// on Team rankings (`rankingsLinkOf`), the same logic MatrixTeamCard builds inline.
import { rankingsMineHash, rileyCompactName } from "../account/accountState";
import { characterShortName } from "../display/names";
import { rileyNameOf } from "../rankings/rileyNames";
import { savedTeamFor } from "./teamRef";
import { rotationPath, type RotationTarget } from "../rotation/hash";

export type TeamLinkId = "cue" | "build" | "energy" | "rankings" | "timeline" | "buffs" | "endgame" | "damage";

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

/** The order a strip shows them in (a list of teams; an open team has the bar, TeamBar.vue): the four a player goes to
 *  most, then the rest, drawn quieter. */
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

/** /energy on this team alone: the saved team (`team=`) or the three (`members=`); the whole check without either. */
export const energyLinkOf = (savedTeamId?: string | null, chars: ReadonlyArray<string> = []): string => `/energy${q(savedTeamId ? { team: savedTeamId } : { members: chars.length === 3 ? chars.join(",") : null })}`;

/** /rankings at the account: the teams this main DPS leads with `other` in them and without `instead`: who could stand
 *  in. The main DPS goes under `m=`: Riley's filter takes any one of the names in `r=`, so the two under it listed
 *  every team with either. That is also why nobody asks it for a stand-in for the main DPS. */
export const rankingsInsteadHash = (instead: string, main: string, other: string): string => {
  const [out, lead, beside] = [instead, main, other].map((k) => encodeURIComponent(rileyCompactName(rileyNameOf(k))));
  return `#tc=mine&m=${lead}&r=${beside}&xm=${out}&xr=${out}`;
};

/** /build-team on this team: the saved team (`team=`) or the three (`members=`), one member alone with `only=`. `key`:
 *  the row of Riley's table the team was open as, so the page plans for that rotation (it passes over a key that is not
 *  one of these three's any more). */
export const buildTeamLinkOf = (chars: ReadonlyArray<string>, opts: { savedTeamId?: string | null; only?: string | null; key?: string | null } = {}): string =>
  `/build-team${q(opts.savedTeamId ? { team: opts.savedTeamId, only: opts.only } : { members: chars.join(","), only: opts.only, key: opts.key })}`;

/** "Re-gear" on one line of the energy check: that member of the saved team. Where the line is of a Rover's other form
 *  than the team names (`ownId`, energyCheck.ts), the three with that form instead: a new build for the form the saved
 *  team names would leave the line as it is. */
export const regearLinkOf = (chars: ReadonlyArray<string>, savedTeamId: string | null | undefined, c: { characterId: string; ownId?: string }): string => {
  const { characterId, ownId } = c;
  return ownId ? buildTeamLinkOf(chars.map((id) => (id === characterId ? ownId : id)), { only: ownId }) : buildTeamLinkOf(chars, { savedTeamId, only: characterId });
};

/** /buffs listing what one resonator can receive (the Buff finder reads an app key, a slug or the shown name). */
export const buffsLinkOf = (appKey: string): string => `/buffs${q({ for: appKey })}`;

/** Every place one team can go, "Damage" among them: the team on Teams when it is saved, else its three on Team rankings. */
export function teamPlaces(chars: ReadonlyArray<string>, opts: TeamLinkOptions = {}): TeamPlusLink[] {
  const target: RotationTarget = opts.rotationTarget ?? { kind: "chars", chars: [...chars] };
  const buffsFor = opts.buffsFor && chars.includes(opts.buffsFor) ? opts.buffsFor : chars[0];
  const onlyName = opts.only ? characterShortName(opts.only) : "";
  return [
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
      to: energyLinkOf(opts.savedTeamId, chars),
      title: "How much Energy Regen each member needs in this team's rotation, against their build",
    },
    {
      id: "build",
      label: onlyName ? `Re-gear ${onlyName}` : "Build my team",
      to: buildTeamLinkOf(chars, { ...opts, key: target.kind === "team" ? target.teamKey : null }),
      title: onlyName
        ? `New echoes for ${onlyName} from your inventory, for this team, the teammates keeping theirs`
        : "Echoes for all three from your inventory, planned for this team together",
    },
    ...(buffsFor
      ? [{ id: "buffs" as const, label: "Buff finder", to: buffsLinkOf(buffsFor), title: `Every buff ${characterShortName(buffsFor)} can receive, and who in the game gives it` }]
      : []),
    { id: "endgame", label: "Tower check", to: "/endgame", title: "This season's Tower of Adversity floors against the teams you can field" },
    opts.savedTeamId
      ? { id: "damage", label: "Damage", to: `/teams${q({ team: opts.savedTeamId })}`, title: "This team's action list and its damage on Teams" }
      : { id: "damage", label: "Damage", to: `/rankings${rankingsMineHash([...chars])}`, title: "What these three deal on Team rankings, at your sequences and weapons" },
  ];
}

export function teamPlusLinks(chars: ReadonlyArray<string>, opts: TeamLinkOptions = {}): TeamPlusLink[] {
  const omit = new Set<TeamLinkId>(opts.omit == null ? [] : typeof opts.omit === "string" ? [opts.omit] : opts.omit);
  const all = teamPlaces(chars, opts);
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
export function savedTeamIdFor(chars: ReadonlyArray<string>, id: string | null | undefined, teams: ReadonlyArray<{ id: string; characterIds: ReadonlyArray<string | null> }>): string | null {
  return id && savedTeamFor(teams, chars, { id })?.id === id ? id : null;
}

/** One saved team's rotation: its three, and its id where the three alone would open another saved team (one trio saved
 *  twice, each with builds of its own). */
export const savedRotationOf = (chars: ReadonlyArray<string>, id: string | null | undefined, teams: ReadonlyArray<{ id: string; characterIds: ReadonlyArray<string | null> }>): RotationTarget => ({
  kind: "chars",
  chars: [...chars],
  ...(id && savedTeamFor(teams, chars)?.id !== id && savedTeamFor(teams, chars, { id })?.id === id ? { saved: id } : {}),
});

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
