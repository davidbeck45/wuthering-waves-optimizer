// Wuthering Tools+ — what `/rotation#…` names: one of Riley's teams, solved and traced at the player's account.
//
//   #team=t404                          his team key: the best `mine` row of that team
//   #team=t404-1.0.0.s2.r4-…            his row key (a /rankings row, its picks spelled out): that exact row
//   #chars=Shorekeeper,Lynae,Iuno       three app character keys: the best row over every loadout variant he has
//   &subs=mine|standard|high            the substat spread (default: the account's own echoes)
//   &tab=cue|timeline
//
//   #team=t404…&chars=A,B,C             a key with its members beside it (the guard): his keys are positions in his list
//                                       and move with his updates, so a key whose team is not these three is read as
//                                       the three (useRotationRun), never as whoever holds the key now
//
//   #team=t404-…&e=fd153a4              a row key with the wuwa_calc commit it was made on (batch 26): his row keys name
//                                       each member's main-stat build by its index in the loadout's list, and his updates
//                                       renumber those lists (2aeccb8: 27 loadouts), so a row of another commit is not
//                                       run as written (useRotationRun runs the team's best row instead, and says so).
//                                       Every row key this app writes carries it; a link without it was made before
//                                       batch 26 and is run as before (nothing tells whether its indices moved)
//
//   #team=<team code>                   a /rankings team code (his teamcode.ts): its team, at the player's account
//                                       (teamCode.ts reads the team part; the code's own sequences / weapons are not used)
//
//   …&saved=<id>                        which saved team, where one trio is saved more than once: each pins builds of its
//                                       own. Written only for the one the three alone would not name (teamRef.ts)
//
// A `team=` value is never used as a team key unread (his rule: `hashTeam()`, never `hashParams().get("team")`). Pure.
import type { RileyPick, SubsMode } from "../engine/rileyRun";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";

export type RotationTarget =
  | {
      kind: "team";
      teamKey: string;
      rowKey: string | null;
      picks: RileyPick[] | null;
      members?: string[];
      /** a row key's wuwa_calc commit (`e=`): absent = made now (the link is stamped with this build's commit),
       *  null = a link that carried none (made before batch 26), a string = the commit it was made on */
      engine?: string | null;
      saved?: string;
    }
  | { kind: "chars"; chars: string[]; saved?: string }
  | { kind: "code"; code: string };

export type RotationTab = "cue" | "timeline";

export interface RotationHash {
  target: RotationTarget | null;
  subs: SubsMode;
  tab: RotationTab;
}

/** His `COMBO_KEY` (page/model.ts): weapon.echo.mainstat.s<seq>.r<rank>[.m][.h][.u<build key>]. */
const COMBO_KEY = /^(\d+)\.(\d+)\.(\d+)\.s(\d+)\.r(\d+)(\.m)?(\.h)?(\.u[0-9a-z]*)?$/;
const TEAM_KEY = /^t\d+$/;

/** A row key's picks (his `picksOfKey`), null where any part is not a combo key. */
export function picksOfRowKey(rowKey: string): RileyPick[] | null {
  const parts = rowKey.split("-");
  if (!TEAM_KEY.test(parts[0] ?? "") || parts.length < 2) return null;
  const picks: RileyPick[] = [];
  for (const k of parts.slice(1)) {
    const p = COMBO_KEY.exec(k);
    if (!p) return null;
    picks.push({ weapon: +p[1]!, echo: +p[2]!, mainstat: +p[3]!, sequence: +p[4]!, refine: +p[5]!, matrix: !!p[6], highSubs: !!p[7], mySubs: !!p[8] });
  }
  return picks;
}

const SUBS: readonly SubsMode[] = ["mine", "standard", "high"];

export function parseRotationHash(hash: string): RotationHash {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const subsRaw = params.get("subs") ?? params.get("tier");
  const subs: SubsMode = SUBS.includes(subsRaw as SubsMode) ? (subsRaw as SubsMode) : "mine";
  const tab: RotationTab = params.get("tab") === "timeline" ? "timeline" : "cue";
  const team = params.get("team")?.trim();
  const chars = params.get("chars")?.trim();
  let target: RotationTarget | null = null;
  if (team) {
    if (TEAM_KEY.test(team)) target = { kind: "team", teamKey: team, rowKey: null, picks: null };
    else {
      const picks = picksOfRowKey(team);
      target = picks ? { kind: "team", teamKey: team.split("-")[0]!, rowKey: team, picks, engine: params.get("e")?.trim() || null } : { kind: "code", code: team };
    }
    const guard = chars?.split(",").map((c) => c.trim()).filter(Boolean);
    if (target.kind === "team" && guard?.length === 3) target.members = guard;
  } else if (chars) {
    const list = chars.split(",").map((c) => c.trim()).filter(Boolean);
    if (list.length === 3) target = { kind: "chars", chars: list };
  }
  const saved = params.get("saved")?.trim();
  if (saved && target && target.kind !== "code") target.saved = saved;
  return { target, subs, tab };
}

export function buildRotationHash(h: Partial<RotationHash> & { target: RotationTarget | null }): string {
  const parts: string[] = [];
  const t = h.target;
  if (t?.kind === "team") {
    parts.push(`team=${t.rowKey ?? t.teamKey}`);
    // a row key names builds by index: the commit those indices belong to goes beside it (a link that came without one
    // keeps none: this build cannot vouch for it)
    if (t.rowKey) {
      const engine = t.engine === undefined ? WUWA_CALC_COMMIT : t.engine;
      if (engine) parts.push(`e=${encodeURIComponent(engine)}`);
    }
    if (t.members?.length === 3) parts.push(`chars=${t.members.map(encodeURIComponent).join(",")}`);
  }
  else if (t?.kind === "chars") parts.push(`chars=${t.chars.map(encodeURIComponent).join(",")}`);
  else if (t?.kind === "code") parts.push(`team=${encodeURIComponent(t.code)}`);
  if (t && t.kind !== "code" && t.saved) parts.push(`saved=${encodeURIComponent(t.saved)}`);
  if (h.subs && h.subs !== "mine") parts.push(`subs=${h.subs}`);
  if (h.tab === "timeline") parts.push("tab=timeline");
  return parts.length ? `#${parts.join("&")}` : "";
}

/** The page for one of his rows / teams / compositions (what the /rankings button and the pickers link to). */
export const rotationPath = (target: RotationTarget, opts: { subs?: SubsMode; tab?: RotationTab } = {}): string =>
  `/rotation${buildRotationHash({ target, ...opts })}`;

/** The same target with its members as the guard (`#team=…&chars=…`), for a link that outlives his list's order. */
export const guardedTarget = (t: RotationTarget | null, members: readonly string[]): RotationTarget | null =>
  t?.kind === "team" && members.length === 3 ? { ...t, members: [...members] } : t;

/** A row key made on another wuwa_calc commit than `commit`: its main-stat indices may name other builds now. A link
 *  without the mark (made before batch 26) is not one: nothing tells. */
export const staleRowKey = (t: RotationTarget | null, commit: string): boolean =>
  t?.kind === "team" && !!t.rowKey && typeof t.engine === "string" && t.engine !== commit;

/** A team key with no members beside it: written before the guard, so after one of his updates it may name another
 *  team. Nothing tells which, so a stored one (the "Continue" card) is not offered again. */
export const unguardedKey = (t: RotationTarget | null): boolean => t?.kind === "team" && !t.members?.length;

/** A stable id for "the same rotation" (the last-team preference, a memo). */
export const targetId = (t: RotationTarget | null): string =>
  !t ? "" : t.kind === "team" ? t.rowKey ?? t.teamKey : t.kind === "chars" ? [...t.chars].sort().join("+") : `code:${t.code}`;
