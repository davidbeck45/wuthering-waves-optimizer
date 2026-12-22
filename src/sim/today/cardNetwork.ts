// Wuthering Tools+ — may the Today strip on My account ask Kuro's site for the news? Yes, as /today itself does: only
// when this browser holds no copy or one older than a day (news.ts). The strip read "open Today" for someone who opens
// My account every day and Today never. Not under Cypress, where every spec that visits /account would reach a live
// site: a spec that answers the news itself opts in with `win.__wtTodayStripNews = true`.
export interface StripWindow {
  Cypress?: unknown;
  __wtTodayStripNews?: boolean;
}
export function stripMayFetch(win: StripWindow | undefined): boolean {
  if (!win) return false;
  return !win.Cypress || win.__wtTodayStripNews === true;
}
