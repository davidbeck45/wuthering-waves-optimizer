// Wuthering Tools+ — the team last looked at (batch 36). Build my team kept its own ("Last opened", per tab), the cue
// cards another ("Continue: …", per browser), Teams a third. One now, written wherever a team is open: the team lists
// put it first, and /rotation and /build-team opened without a team start on it. This tab's own is read first, so two
// tabs keep two teams; a new tab starts on the browser's last. Kept by its three members (wuwa_calc's team keys move with its
// updates, a saved team can be deleted), with the saved team's id beside them.
import type { RouteLocationNormalizedLoaded, RouteLocationRaw, Router } from "vue-router";
import { sameTeam, savedTeamFor } from "./teamRef";

export const CURRENT_TEAM_KEY = "wtplus:team:current";

export interface CurrentTeam {
  chars: string[];
  /** the saved team's id, when it was opened as one */
  saved: string | null;
}

type Area = Pick<Storage, "getItem" | "setItem"> | null;
const areaOf = (name: "sessionStorage" | "localStorage"): Area => {
  try {
    return typeof window === "undefined" ? null : window[name];
  } catch {
    return null;
  }
};
const areas = (): Area[] => [areaOf("sessionStorage"), areaOf("localStorage")];

export function rememberTeam(chars: ReadonlyArray<string | null | undefined>, saved: string | null | undefined, into: Area[] = areas()): void {
  const ids = chars.filter((c): c is string => !!c);
  if (ids.length !== 3) return;
  const text = JSON.stringify({ chars: ids, saved: saved ?? null });
  for (const area of into) {
    try {
      area?.setItem(CURRENT_TEAM_KEY, text);
    } catch {
      /* storage refused: nothing kept */
    }
  }
}

function read(area: Area): CurrentTeam | null {
  try {
    const v = JSON.parse(area?.getItem(CURRENT_TEAM_KEY) ?? "null") as Partial<CurrentTeam> | null;
    if (!Array.isArray(v?.chars) || v.chars.length !== 3 || v.chars.some((c) => typeof c !== "string" || !c || c.length > 60)) return null;
    return { chars: v.chars, saved: typeof v.saved === "string" ? v.saved : null };
  } catch {
    return null;
  }
}

/** The team last looked at, as the account has it now: a saved team deleted or changed since is its three members. */
export function lastTeam(teams: ReadonlyArray<{ id: string; characterIds: ReadonlyArray<string | null> }> = [], from: Area[] = areas()): CurrentTeam | null {
  const kept = from.map(read).find(Boolean) ?? null;
  if (!kept?.saved) return kept;
  const team = savedTeamFor(teams, kept.chars, { id: kept.saved });
  return { chars: kept.chars, saved: team?.id === kept.saved ? kept.saved : null };
}

/** Is this row the team last looked at: the saved one by its id, else the three members? */
export const isLastTeam = (last: CurrentTeam | null, row: { id: string; characterIds: ReadonlyArray<string | null> }): boolean =>
  !!last && (last.saved ? last.saved === row.id : sameTeam(last.chars, row.characterIds));

/** The address parameter that asks for the list of teams: "Another team", and the bar's way back. */
export const PICK = { pick: "1" } as const;

/** A page opened without a team goes to the team last looked at. Not when the list was asked for (`pick=1`), and not
 *  when Back led here: a player who goes back from a team wants the list. The mark travels in the history entry, so a
 *  reload still says where the team came from. */
export function startOnLastTeam(route: RouteLocationNormalizedLoaded, router: Router, last: CurrentTeam | null, pathOf: (team: CurrentTeam) => string): boolean {
  if (!last || route.query.pick || (typeof window !== "undefined" && window.history.state?.forward != null)) return false;
  void router.replace({ ...(router.resolve(pathOf(last)) as { path: string; query: Record<string, string>; hash: string }), state: { wtLast: true } } as RouteLocationRaw);
  return true;
}
export const startedOnLast = (): boolean => typeof window !== "undefined" && window.history.state?.wtLast === true;
