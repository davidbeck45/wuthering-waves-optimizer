// Wuthering Tools+ — the account bar's "Main DPS / With / Without" chips over Riley's comparison table.
// Pure: no Vue, no DOM. The chips are a second face of Riley's own resonator filter, which lives in the
// URL hash. Since his 87afee7 every filter names a role (vendor/wuwa_calc/src/page/hash.ts `TAG_PARAMS`): `m=` the
// names a team must field as its main DPS, `r=` the names it must field in another role (his "sub": a teammate),
// `xm=` / `xr=` the names it must not field in that role, each a comma list of spaceless names (`ElectroRover`).
// Main DPS writes `m=`, With `r=`, Without both `xm=` and `xr=` (out in every role). An older `x=` is read as a
// Without (roleLinks.ts translates the link on load).

import { RARITY } from "./rileyNames";
import { markRoles } from "./roleLinks";

export type ChipGroup = "main" | "with" | "without";
export type ResonatorMode = "include" | "exclude";

/** One resonator as Riley's roster fields them (built from his `TEAMS` by the controller). */
export interface RosterEntry {
  /** his resonator name ("Electro Rover", "Hsin") */
  name: string;
  /** his kit colour (hex) */
  color: string;
  /** main DPS of at least one team */
  leads: boolean;
  /** fielded in another role (his "sub": a teammate) on at least one team */
  supports: boolean;
  /** a 4★ or a Rover form (his `Tier.Free`): everyone owns them, at S6 */
  free: boolean;
}

/** What the account says about one resonator, by Riley name. */
export interface OwnedInfo {
  owned: boolean;
  sequence: number;
}

export interface PickerOption extends RosterEntry {
  owned: boolean;
  /** the account's sequence; 6 for a free resonator the account never set up */
  sequence: number | null;
  /** owned only because it is free (not set up in the calculator) */
  assumed: boolean;
  /** 0 = owned at S6, 1 = owned, 2 = not owned — the list's sections */
  section: 0 | 1 | 2;
}

/** Riley's hash spelling of a name: spaces dropped. */
export const compactName = (name: string): string => name.replace(/ /g, "");

/** The member records his `TEAMS` holds, as far as the roster needs them. */
interface TeamMemberLike {
  name: string;
  color: string;
  mainDps: boolean;
  loadout?: { resonator?: { tier?: number } };
}

/** His `Rarity.FreeS6` (rileyNames.ts `RARITY`): his `accountOf()` treats only that kind as owned-by-everyone, so this
 *  does too. */
const TIER_FREE = RARITY.FreeS6;

/** Every resonator his teams field, sorted by name. */
export function rosterOf(teams: Record<string, TeamMemberLike[]>): RosterEntry[] {
  const out = new Map<string, RosterEntry>();
  for (const members of Object.values(teams)) {
    for (const m of members) {
      const was = out.get(m.name);
      const free = m.loadout?.resonator?.tier === TIER_FREE;
      if (was) {
        was.leads ||= m.mainDps;
        was.supports ||= !m.mainDps;
        was.free ||= free;
      } else out.set(m.name, { name: m.name, color: m.color, leads: m.mainDps, supports: !m.mainDps, free });
    }
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The hash's role lists as real names: `main` (`m=`), `with` (`r=`), `include` both, `exclude` hidden in any role
 *  (`xm=`, `xr=`, an older `x=`) and not included. A name the roster does not know is kept as written, so a chip never
 *  silently drops a filter. An entry may carry a build ("CartethyiaS2R1"); the chip is the resonator, so it is read off. */
export function readResonatorFilters(params: URLSearchParams, roster: RosterEntry[]): { include: string[]; exclude: string[]; main: string[]; with: string[] } {
  const read = tokensOf(params, roster);
  const names = (key: string): string[] => [...new Set(read(key).map(([name]) => name))];
  const main = names("m");
  const withNames = names("r");
  const include = [...new Set([...main, ...withNames])];
  const exclude = [...new Set([...names("xm"), ...names("xr"), ...names("x")])].filter((n) => !include.includes(n));
  return { include, exclude, main, with: withNames };
}

/** Each entry of a role list (`m=`, `r=`, `xm=`, `xr=`, `x=`) as [its resonator's name, the entry as written]. */
function tokensOf(params: URLSearchParams, roster: RosterEntry[]): (key: string) => [string, string][] {
  const byCompact = new Map(roster.map((r) => [compactName(r.name), r.name]));
  // since his c37c7f4 an entry is a build tag, the compact name then a level and a weapon part ("CartethyiaR1",
  // "PhrolovaS2 Cosmic Ripples R3"): the longest compact name it starts with is the resonator
  const longest = [...byCompact.keys()].sort((a, b) => b.length - a.length);
  const nameOf = (token: string): string => {
    const known = byCompact.get(token);
    if (known) return known;
    const owner = longest.find((c) => token.startsWith(c) && /^(?:$|[ S]\d|R\d| )/.test(token.slice(c.length)));
    return (owner && byCompact.get(owner)) ?? token;
  };
  return (key) => (params.get(key) ?? "").split(",").filter(Boolean).map((t) => [nameOf(t), t]);
}

/** The three chip groups, read off the link's roles (his 87afee7): a name the link names in both of his include roles
 *  is in both groups. */
export function chipGroups(params: URLSearchParams, roster: RosterEntry[]): Record<ChipGroup, string[]> {
  const read = readResonatorFilters(params, roster);
  return { main: read.main, with: read.with, without: read.exclude };
}

/** A copy of `params` with `name` set to Main DPS (`m=`), With (`r=`), Without (`xm=` and `xr=`) or none (`null`).
 *  Every other entry stays in its list as written: a build his own menus set ("PhrolovaS2R1"), and a resonator with
 *  one build shown and the other hidden (his row menu). The one changed goes in bare, and the page settles it to the
 *  builds the cost runs it at in that role (controller.ts `applyHashSettled`). An older `x=` is moved into both of his
 *  Without roles, and `rl=1` (roleLinks.ts) keeps a lone With from being read as an old link's "any role". */
export function withResonatorFilter(params: URLSearchParams, name: string, group: ChipGroup | null, roster: RosterEntry[]): URLSearchParams {
  const p = new URLSearchParams(params);
  const read = tokensOf(params, roster);
  const old = read("x").map(([, t]) => t);
  p.delete("x");
  const write = (key: string, add: boolean, carry: string[] = []): void => {
    const list = [...read(key).filter(([n]) => n !== name).map(([, t]) => t), ...carry.filter((t) => tokensOfOne(t, roster) !== name)];
    if (add) list.push(compactName(name));
    const uniq = [...new Set(list)];
    if (uniq.length) p.set(key, uniq.join(","));
    else p.delete(key);
  };
  write("m", group === "main");
  write("r", group === "with");
  write("xm", group === "without", old);
  write("xr", group === "without", old);
  return markRoles(p);
}

/** The resonator one entry names. */
function tokensOfOne(token: string, roster: RosterEntry[]): string {
  return tokensOf(new URLSearchParams([["k", token]]), roster)("k")[0]![0];
}

/** The hash text for `params`, commas left readable the way his own `syncHash()` writes them. */
export const hashText = (params: URLSearchParams): string => params.toString().replace(/%2C/gi, ",");

/** The list a group's picker offers: leaders only for Main DPS, everyone otherwise; the account's
 *  S6 resonators first, then the rest it owns, then the ones it lacks, by name inside each. A free
 *  resonator the account never set up counts as owned at S6 (his `accountOf()` rule). */
export function pickerOptions(roster: RosterEntry[], account: ReadonlyMap<string, OwnedInfo>, group: ChipGroup): PickerOption[] {
  // his roles (87afee7): Main DPS offers who leads a team, With who is fielded in another role, Without everyone
  const pool = group === "main" ? roster.filter((r) => r.leads) : group === "with" ? roster.filter((r) => r.supports) : roster;
  return pool
    .map((r): PickerOption => {
      const a = account.get(r.name);
      const setUp = !!a?.owned;
      const assumed = !setUp && r.free;
      const owned = setUp || assumed;
      const sequence = setUp ? a!.sequence : assumed ? 6 : null;
      const section = owned && (sequence ?? 0) >= 6 ? 0 : owned ? 1 : 2;
      return { ...r, owned, sequence, assumed, section };
    })
    .sort((a, b) => a.section - b.section || a.name.localeCompare(b.name));
}

/** Investment tiers — his `TEAM_COSTS` minus `mine` (the bar's own "My account" button), with the hash
 *  codes `COST_CODE` writes. The empty code is his default (`s0r1`, written as no `tc=` at all). */
export const RILEY_TIERS: ReadonlyArray<{ code: string; label: string; title: string }> = [
  { code: "r0", label: "S0R0 all", title: "Limited resonators at S0 on the best standard or 4★ weapon (R1); Rover and 4★ at S6" },
  { code: "r1m", label: "S0R1 DPS · R0 supports", title: "One signature weapon at R1 per team, on the main DPS it helps most; supports on standard or 4★ weapons" },
  { code: "", label: "S0R1 all", title: "Every limited resonator on their best signature at R1 (Riley's default)" },
  { code: "s2m", label: "S2R1 DPS · R1 supports", title: "One main DPS per team at S2 on their signature; everyone else S0 on their signature at R1" },
  { code: "s3m", label: "S3R1 DPS · R1 supports", title: "One main DPS per team at S3 on their signature; everyone else S0 on their signature at R1" },
  { code: "s6m", label: "S6R1 DPS · R1 supports", title: "One main DPS per team at S6 on their signature; everyone else S0 on their signature at R1" },
  { code: "s6ms2", label: "S6R1 DPS · S2R1 supports", title: "One main DPS per team at S6 on their signature; everyone else S2 on their signature at R1" },
  { code: "s6r5m", label: "S6R5 DPS · S0R1 supports", title: "One main DPS per team at S6 with their signature at R5; everyone else S0 on their signature at R1" },
  // the fork's own (Wuthering Tools+, vendor/wuwa_calc `s6r5mdps_s2r1`): his S6R5 DPS tier with his S2R1 supports
  { code: "s6r5ms2", label: "S6R5 DPS · S2R1 supports", title: "One main DPS per team at S6 with their signature at R5; everyone else S2 on their signature at R1" },
  { code: "s6r5", label: "S6R5 all", title: "Every resonator at S6 with their best weapon at R5" },
];

/** "Only teams I can import": his roster's resonators the app has no character for (`isInApp` answers by his
 *  name), sorted. Lily until the app shipped her with 3.8; empty today, and the option hides while it is. */
export function namesNotInApp(roster: RosterEntry[], isInApp: (rileyName: string) => boolean): string[] {
  return roster.filter((r) => !isInApp(r.name)).map((r) => r.name);
}

/** The chip is on when every resonator the app lacks is in his Without list (`x=`). Off with nothing to hide. */
export function importableOnly(params: URLSearchParams, roster: RosterEntry[], missing: string[]): boolean {
  if (!missing.length) return false;
  const { exclude } = readResonatorFilters(params, roster);
  return missing.every((n) => exclude.includes(n));
}

/** Whether "Only teams I can import" can change the list. At My account with "Teams I can field" on, his
 *  `teamWanted()` already drops every team with a resonator the account lacks, and the app can't hold one it has no
 *  character for, so their teams never show there and the option does nothing (it still wrote x=Lily into the link, while she was the one)
 *  — unless one of them is free (a 4★ or a Rover form: everyone owns them, at S6). */
export function importableMatters(missing: string[], roster: RosterEntry[], at: { mine: boolean; ownedOnly: boolean }): boolean {
  if (!missing.length) return false;
  if (!at.mine || !at.ownedOnly) return true;
  return missing.some((name) => roster.find((r) => r.name === name)?.free);
}

/** Turns "Only teams I can import" on (every missing resonator into `x=`, his own Without filter, so a saved view
 *  and a shared link carry it) or off (those names out of `x=`; any other Without name stays). */
export function withImportableOnly(params: URLSearchParams, roster: RosterEntry[], missing: string[], on: boolean): URLSearchParams {
  let p = new URLSearchParams(params);
  for (const name of missing) p = withResonatorFilter(p, name, on ? "without" : null, roster);
  return p;
}
