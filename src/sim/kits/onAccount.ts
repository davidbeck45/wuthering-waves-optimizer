// Wuthering Tools+ — the "On your account" block of a resonator brief (/kit/<name>): the brief read against the
// player's own account. Pure: the page hands in what the Account State says about the character, who the account
// owns, and the roster ranking when this browser has one cached (it is never scored here).
//
// Two engines, never mixed in one figure (display/numberBasis.ts): the team named from Riley's table carries Riley's
// figure on Riley's standard builds; the team from the roster ranking carries this app's figure on the account's builds.
import { accountKeyOf, appKeyOf, rileyNameOf } from "../rankings/rileyNames";
import { changeScope, costLabel, fieldableTeams, loopChanges, mainOf, nearestCost, teamsWith, type InApp, type Kit, type KitIndexEntry, type KitMember, type KitsFile, type KitTeam, type LoopChange } from "./kits";
import { characterLinks, type CharacterLinkId } from "../account/characterLinks";

/** What the Account State holds for one character (account/accountState.ts `AccountCharacter`). */
export interface AccountSide {
  owned: boolean;
  sequence: number;
  weapon: string | null;
  refinement: number;
}

/** A team row of the roster ranking (myRankings/rankRoster.ts `TeamRank`), as far as this block reads it. */
export interface RankedTeam {
  id: string;
  name: string;
  source: string;
  characterIds: string[];
  avgDamage: number;
  dps: number | null;
}

export interface KitLink {
  id: CharacterLinkId | "echo-plan" | "rank";
  label: string;
  /** one line on what the page does */
  why: string;
  to: string;
}

export interface OnAccount {
  /** the app key the account plays them under (the male Rover where that is the form it holds) */
  key: string;
  owned: boolean;
  /** Riley fields them at S6 whatever the account says (a 4★ or a Rover form) */
  free: boolean;
  sequence: number;
  weapon: string | null;
  refinement: number;
  /** Riley's Team Cost nearest to the account's own state (kits.ts `nearestCost`); Riley's default view when not owned */
  nearest: string;
  /** the best team with them that the account can field, among the top teams of every resonator on Riley's table, at
   *  `cost` (`nearest` where it has such a team, else Riley's default view, else the first on Riley's menu that has one); Riley's
   *  figure on Riley's standard builds */
  team: null | { cost: string; costLabel: string; team: KitTeam; keys: string[]; main: string | null };
  /** Riley's best team at Riley's default view when the account cannot field one of the listed teams: who is missing */
  wanted: null | { cost: string; costLabel: string; team: KitTeam; keys: string[]; main: string | null; missing: KitMember[] };
  /** not owned (and not a 4★ or Rover form): the best team with them whose teammates the account already has, the
   *  team a pull would open. A pull gives S0 with whatever weapon they have, so only a team Riley lists with them at S0
   *  R1 counts, beside teammates at no more than the account's own sequences; null when none, or when it is `wanted` itself */
  ifPulled: null | { cost: string; costLabel: string; team: KitTeam; keys: string[]; main: string | null };
  /** their best team in the cached roster ranking: this app's figure on the account's builds; null without a cache or a team */
  ranked: RankedTeam | null;
  /** whether a roster ranking was handed in at all */
  hasRanking: boolean;
  /** the team the links act on: the ranking's (the one the account really plays) when there is one, else `team` */
  play: null | { keys: string[]; main: string | null; source: "ranking" | "riley" };
  /** the next sequence above the account's that changes how they are played */
  next: LoopChange | null;
  /** changes at or below the account's sequence: already in play */
  passed: LoopChange[];
  /** the lowest sequence at which any build of theirs has a loop in Riley's engine: 0 for most, Aalto 1 and Havoc Rover
   *  6 since Riley's 87afee7 (a kit's `rotation: { 6: … }`) */
  firstLoop: number;
  links: KitLink[];
  /** the account can field them: set up, or a 4★ or Rover form Riley counts as everyone's */
  // eslint-disable-next-line no-unused-vars -- the parameter of a function type
  has: (m: Pick<KitMember, "name">) => boolean;
}

export interface OnAccountInput {
  file: KitsFile;
  kit: Kit;
  /** who has a brief, with their rarity tier (a 4★ or Rover teammate counts as owned, as on /rankings' "Teams I can field") */
  index: readonly KitIndexEntry[];
  inApp: InApp;
  /** the character store's records by app key */
  characters: Record<string, any>;
  /** the Account State's reading of one key */
  // eslint-disable-next-line no-unused-vars -- the parameter of a function type
  side: (appKey: string) => AccountSide | null;
  /** the cached roster ranking's teams, or null when none is cached */
  rankedTeams: readonly RankedTeam[] | null;
}

const COST_ORDER_FIRST = "s0r1";

export function onAccountOf(input: OnAccountInput): OnAccount {
  const { file, kit, index, inApp, characters, side, rankedTeams } = input;
  const key = accountKeyOf(kit.appKey, characters);
  const mine = side(key);
  const owned = Boolean(mine?.owned);
  const free = kit.tier === "Free";
  const sequence = owned ? mine!.sequence : 0;

  // a teammate the account can field: set up, or one Riley's `mine` tier counts as owned (4★ and Rover forms)
  const tierOf = new Map(index.map((k) => [k.name, k.tier]));
  const accountKey = (m: Pick<KitMember, "name">): string => accountKeyOf(appKeyOf(m.name), characters);
  const has = (m: Pick<KitMember, "name">): boolean => Boolean(side(accountKey(m))?.owned) || tierOf.get(m.name) === "Free";
  // Riley's Team Cost nearest to the account's own sequence first, then Riley's default view, then the rest of Riley's menu
  const near = owned ? nearestCost(kit, sequence, mine!.refinement) : COST_ORDER_FIRST;
  const costs = [...new Set([near, COST_ORDER_FIRST, ...file._meta.costs.map((c) => c.key)])].filter((c) => kit.best[c]);
  const shape = (cost: string, team: KitTeam) => ({ cost, costLabel: costLabel(cost), team, keys: team.members.map(accountKey), main: mainOf(team, kit.name) ? accountKey(mainOf(team, kit.name)!) : null });

  let team: OnAccount["team"] = null;
  // the search went on to Riley's S6R5 rows for someone who owns no Aemeath: "if you pull" said 154K, an S6's figure (b36)
  const asPulled = (m: KitMember): boolean => (m.name === kit.name ? m.sequence === 0 && m.rank <= 1 : tierOf.get(m.name) === "Free" || m.sequence <= (side(accountKey(m))?.sequence ?? 0));
  const fieldableWith = (pull = false): OnAccount["team"] => {
    for (const cost of costs) {
      const fits = teamsWith(file, cost, kit.name, inApp).filter((t) => t.members.every((m) => (m.name === kit.name || has(m)) && (!pull || asPulled(m))));
      // the Team Cost picked for one main DPS at the account's sequence is read through a team the resonator leads at
      // it: on Riley's c37c7f4 the first S6R1 DPS row a Phrolova at S6R1 can field is a Xuanling team with Phrolova at
      // S0, which the card called the Team Cost nearest to an S6 account (2026-11-30)
      const leads = owned && cost === near && cost !== COST_ORDER_FIRST ? fits.find((t) => mainOf(t, kit.name)?.name === kit.name) : undefined;
      const hit = leads ?? fits[0];
      if (hit) return shape(cost, hit);
    }
    return null;
  };
  if (owned || free) team = fieldableWith();
  let wanted: OnAccount["wanted"] = null;
  if (!team) {
    const cost = costs[0];
    const best = cost ? fieldableTeams(file, kit.best[cost], inApp)[0] : undefined;
    if (cost && best) wanted = { ...shape(cost, best), missing: best.members.filter((m) => (m.name === kit.name ? !(owned || free) : !has(m))) };
  }
  const pulled = !owned && !free ? fieldableWith(true) : null;
  const sameTeam = (a: { cost: string; keys: string[] }, b: { cost: string; keys: string[] }) => a.cost === b.cost && [...a.keys].sort().join() === [...b.keys].sort().join();
  const ifPulled = pulled && !(wanted && sameTeam(pulled, wanted)) ? pulled : null;

  const twin = key !== kit.appKey ? kit.appKey : null;
  const ranked =
    [...(rankedTeams ?? [])]
      .filter((t) => t.characterIds.includes(key) || (twin !== null && t.characterIds.includes(twin)))
      .sort((a, b) => b.avgDamage - a.avgDamage)[0] ?? null;

  const changes = loopChanges(kit);
  const next = changes.find((c) => c.level > sequence) ?? null;
  const passed = owned ? changes.filter((c) => c.level <= sequence) : [];

  const links: KitLink[] = [];
  const rankedKeys = ranked && ranked.characterIds.length === 3 && ranked.characterIds.every(Boolean) ? ranked.characterIds : null;
  const play: OnAccount["play"] = rankedKeys ? { keys: rankedKeys, main: null, source: "ranking" } : team ? { keys: team.keys, main: team.main, source: "riley" } : null;
  // the tools that take this one character (account/characterLinks.ts, shared with the /account drawer); Team buffs
  // has its own line in the role section, against their damage mix
  links.push(...characterLinks(key, owned, { team: play?.keys, omit: ["buffs"] }));
  links.push({ id: "echo-plan", label: "Echo plan", why: "Which echoes to lock and discard for your roster", to: "/echo-plan" });
  // no ranking saved for the account as it is now: the page that scores one. With a ranking that simply has no team of
  // theirs, scoring again would change nothing, so the link is not offered as the way to get a figure
  if (rankedTeams === null) links.push({ id: "rank", label: "Rank my teams", why: "Scores every team you can field on your own builds", to: "/my-rankings" });

  return { key, owned, free, sequence, weapon: owned ? mine!.weapon : null, refinement: owned ? mine!.refinement : 1, nearest: near, team, wanted, ifPulled, ranked, hasRanking: rankedTeams !== null, play, next, passed, firstLoop: kit.loadouts.length ? Math.min(...kit.loadouts.map((l) => l.minSequence)) : 0, links, has };
}

/** The build the team on top of the block fields them in, or null when no team is shown. The ranking's team carries no
 *  build, so it is read through Riley's row of the same three; where Riley's top teams have none, the next team shown counts. */
export function leadLoadout(input: Pick<OnAccountInput, "file" | "kit" | "inApp">, a: Pick<OnAccount, "ranked" | "team" | "wanted" | "nearest">): string | null {
  const { file, kit, inApp } = input;
  const names = (a.ranked?.characterIds ?? []).map(rileyNameOf).sort().join();
  const costs = [...new Set([a.nearest, COST_ORDER_FIRST, ...file._meta.costs.map((c) => c.key)])];
  const sameThree = (cost: string) => teamsWith(file, cost, kit.name, inApp).find((t) => t.members.map((m) => m.name).sort().join() === names);
  let row: KitTeam | undefined;
  if (names) for (const cost of costs) if ((row = sameThree(cost))) break;
  const member = (row ?? a.team?.team ?? a.wanted?.team)?.members.find((m) => m.name === kit.name);
  if (!member) return null;
  // two builds can share a label (Anna's two Rupture ones): the one Riley fields in this role
  const named = kit.loadouts.filter((l) => l.label === member.label);
  return (named.find((l) => (member.main ? l.main : l.support) > 0) ?? named[0])?.id ?? null;
}

/** "You have Aemeath at S2 with Everbright Polestar at R1." */
export function ownedText(a: Pick<OnAccount, "owned" | "free" | "sequence" | "refinement">, name: string, weaponName: string): string {
  if (a.owned) return `You have ${name} at S${a.sequence}${weaponName ? ` with ${weaponName} at R${a.refinement}` : ""}.`;
  if (a.free) return `${name} is not set up in this app. Riley's table counts a 4★ or a Rover form as owned at S6, so their teams still show under "Teams I can field".`;
  return `${name} is not on your account in this app: their weapon slot is empty.`;
}

/** The line on the next sequence that changes how they are played. */
export function nextText(a: Pick<OnAccount, "owned" | "sequence" | "next" | "passed" | "firstLoop">, name: string): string {
  const at = a.owned ? `You are at S${a.sequence}. ` : "";
  if (a.next) return `${at}The next sequence that changes how ${name} is played: ${a.next.text}${changeScope(a.next) ? ` (${changeScope(a.next)})` : ""}.`;
  if (a.passed.length) return `${at}No later sequence changes how ${name} is played: you already have ${[...new Set(a.passed.map((c) => `S${c.level}`))].join(" and ")}, the last that does.`;
  // a kit Riley plays only from some sequence up (Aalto from S1, Havoc Rover from S6) has no loop below it: "one loop at
  // every level" was false there, and the presets modal's breakpoints said "no loop below S6" beside it
  if (a.firstLoop > 0 && (!a.owned || a.sequence < a.firstLoop)) return `${at}Riley's engine has no loop for ${name} below S${a.firstLoop}: one loop from S${a.firstLoop} up.`;
  if (a.firstLoop > 0) return `${at}No sequence changes how ${name} is played: one loop from S${a.firstLoop} up.`;
  return `${at}No sequence changes how ${name} is played: one loop at every level.`;
}

/** Under the team the account can field: whose figure it is, and why this Team Cost. */
export function teamBasisText(a: Pick<OnAccount, "team" | "nearest"> & Partial<Pick<OnAccount, "owned" | "free" | "sequence">>, figure: string, kitName = ""): string {
  if (!a.team) return "";
  // no team of theirs stands at the account's own sequence: the one further down Riley's menu is said to be above it
  const listed = a.owned && !a.free ? a.team.team.members.find((m) => m.name === kitName)?.sequence ?? 0 : 0;
  const above = listed > (a.sequence ?? 0) ? ` That is with ${kitName} at S${listed}: at your S${a.sequence} the team does less.` : "";
  const why =
    a.team.cost === a.nearest ? (a.nearest === "s0r1" ? "" : ", the Team Cost nearest to your sequence") : ", the first of Riley's Team Costs where one of the top teams is one you can field";
  return `${figure} is wuwa_calc's figure on Riley's standard builds at ${a.team.costLabel}${why}, not on yours.${above}`;
}

/** Under the team a pull would open: whose figure it is, at which Team Cost. */
export function pulledText(a: Pick<OnAccount, "ifPulled">, name: string, figure: string): string {
  if (!a.ifPulled) return "";
  return `You already have both of ${name}'s teammates here. ${figure} is wuwa_calc's figure on Riley's standard builds at ${a.ifPulled.costLabel}, not on yours: once ${name} is set up, Rank my teams scores it on your own builds.`;
}

/** Under Riley's best team when the account can field none: who is missing, by the names the app shows. */
export function missingText(a: Pick<OnAccount, "wanted" | "owned" | "free">, name: string, kitName: string, shown: (member: KitMember) => string): string {
  const missing = a.wanted?.missing ?? [];
  if (!missing.length) return "";
  const names = missing.map(shown);
  const all = names.length <= 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  if (missing.length === 1 && missing[0]!.name === kitName) return `You have both teammates of this one: with ${name} you could field it.`;
  return `You cannot field one of ${name}'s top teams yet. For this one you are missing ${all}.`;
}
