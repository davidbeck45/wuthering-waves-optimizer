// Wuthering Tools+ — "Since your last change" on /account (batch 36, seams-player 8). The best team went from
// 9.71M with one trio to 7.96M with another, and the page said nothing: "Since your last visit" compares with the
// visit before, and this was the same visit. When the newest record is minutes old and moved the team the page
// answers with, the line compares with the record just before it. The figures and the reason are the numbers log's own.
import { fmtCompact } from "../display/format";
import { characterShortName } from "../display/names";
import { causeText, compareEntries, type Namer } from "../numbersLog/compare";
import type { LogEntry, TeamFigure } from "../numbersLog/log";

const JUST_NOW_MS = 10 * 60_000;
/** a smaller share of the old figure is no news */
const MIN_CHANGE = 0.0005;

const top = (e: LogEntry): TeamFigure | null => e.teams.reduce<TeamFigure | null>((a, t) => (!a || t.damage > a.damage ? t : a), null);
const who = (t: TeamFigure): string => t.members.map((id) => characterShortName(id) || id).join(" · ");
const trio = (t: TeamFigure): string => [...t.members].sort().join("|");

export interface SinceChange {
  /** the sentence before the figure */
  lead: string;
  before: string;
  after: string;
  up: boolean;
  why: string;
}

/** What the last change did to the best team, or null: an older record, an app update, an import, or a best team that
 *  stands as it did (the other line says what moved then). */
export function sinceLastChange(entries: readonly LogEntry[], names: Namer, now = Date.now()): SinceChange | null {
  const newest = entries[entries.length - 1];
  const before = entries[entries.length - 2];
  if (!newest || !before || now - newest.at > JUST_NOW_MS || newest.build !== before.build || newest.importedAt) return null;
  const is = top(newest);
  const was = top(before);
  if (!is || !was || !(was.damage > 0)) return null;
  const same = trio(is) === trio(was);
  if (same && Math.abs(is.damage - was.damage) / was.damage < MIN_CHANGE) return null;
  const { moves } = compareEntries(before, newest, [newest]);
  const teamMove = (t: TeamFigure) => moves.find((m) => m.kind === "team" && (m.id === t.id || [...m.members].sort().join("|") === trio(t)));
  // the reason is the old team's when it fell, and the new one's when that rose past it
  const move = teamMove(was) ?? teamMove(is);
  return {
    lead: same ? who(is) : `Your best team is now ${who(is)}, not ${who(was)}:`,
    before: fmtCompact(was.damage),
    after: fmtCompact(is.damage),
    up: is.damage >= was.damage,
    why: move ? causeText(move.cause, names, false, "team") : "",
  };
}
