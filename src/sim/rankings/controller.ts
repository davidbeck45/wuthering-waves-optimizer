/**
 * Hosts Riley31415/wuwa_calc's comparison page and his team page inside this app, both on `/rankings`.
 *
 * A port of his page entry points — `src/page/index.ts` (the comparison page) and `src/page/team.ts` (the team page,
 * `team.html`) — with three changes: the DOM his page modules look up at import time (`#app`, `#topbar`, `#backLink`,
 * `#loading`) is built here inside a persistent `.skittle-root` element that survives route changes; his modules are
 * imported lazily after that DOM exists; and the team page is a state of `/rankings` (his hash with `t=`, or a plus
 * link's `team=`) reached through vue-router, not a page load, so the solved table survives the trip. Everything
 * else is his logic, called where he exports it: his `loading.ts` (overlay, bar, errors, `solveQuiet`) as is, his
 * `pool.ts` as rileyPool.ts (vitePlugin.ts points his import there: the app's worker, the same queue).
 *
 * Map of the port (his function → here), so the next sync is a diff:
 *   index.ts  refresh()          → refresh() / refreshRows() (+ rows so far, router sync, the stale-table flag)
 *             runMissing()       → runMissing()
 *             route()            → route() (+ the team page, his `maybeShowTutorial()` left out: plus never shows it)
 *             boot()             → boot() (+ his team.ts boot), mountRankings()
 *             hashchange         → onLocationChange() (RankingsView.vue watches route.fullPath)
 *             leaveForTeam()     → nothing to leave for: `t=` / `team=` on /rankings is the team page
 *             .gotodetail click  → goToDetail() (router.push of `pageUrl(key)`'s hash)
 *   team.ts   bootDetail()       → bootDetail()
 *             switchTo()         → switchTo() (his `reopenDetail()` → reopenDetail(): a router push over the table)
 *             backLink click     → goBack() (router.back() when we pushed the team page, else the table's hash)
 *             `came` / `moved`   → detailPushed / tableStale
 *   loading.ts ensureBestPicks() → ensureBestPicks() (+ the rows-so-far `onTeam`); the rest called as is
 *   pool.ts   (all of it)        → rileyPool.ts
 * The engine, kits and page modules themselves come straight from the submodule via `@skittle/*`.
 */
import { guardRadioTabs } from "./radioTabs";
import { guardTouchScroll } from "./scrollGuard";
import { ACTION_SHARE, capTrack } from "./logColumns";
import { shallowRef } from "vue";
import type { Router } from "vue-router";
import type { BuildRolls } from "./myBuilds";
import type { RileyAccountEntry } from "../account/accountState";
import { useToast } from "../../composables/useToast";
import { ACCOUNT_DELETED_KEY } from "../storage/deleteAccount";
import { importTeamFromRankings, notInApp, preparedOf, savedCopyOf } from "./importFromRankings";
import type { TeamLike } from "./syncTeams";
import { rosterOf, type RosterEntry } from "./filterChips";
import { legacyRoleHash, markRoles } from "./roleLinks";
import { COST_CODE } from "../kits/kits";
import { ownBuildHash } from "./ownBuildLinks";
import { currentTeamHash } from "../rotation/teamCode";
import { compareScale, shareText, shareWidth, strengthOf, teamFigureOf, type CompareScale, type TeamMode } from "./compareColumn";
import { cardMemberOf, mainFirst, rankIsNamed, tableOrder, teamCards, type CardMember, type RunRowLike, type TeamCard } from "./phoneCards";
import { buildRotationList, type ReportLike, type RotList, type RotRunLike } from "./rotationList";
import { rotationPath } from "../rotation/hash";
import * as pool from "./rileyPool";
import { ERROR_CARD, ERROR_CLOSED, dropErrorMessage, offerClose } from "./errorCard";
import { writeText } from "../ui/liveText";
import { importForPage, takeOffPage } from "./pageImports";
import { appKeyOf } from "./rileyNames";
import { soFarScheduler, type SoFarScheduler } from "./soFar";
import { fitTable, fitsAgain, wordsShut, type Head, type HeadKind } from "./tableFit";
import { tabRingStep } from "./tabEscape";
import { dropUnreleasedTeams, isUnreleasedTeam, listTeams, readShowUnreleased, registerAccount, unreleasedNames, withUnreleasedOwned, writeShowUnreleased } from "./unreleased";
/** The team keys of his list that field a resonator the app lacks (unreleased.ts): no row, no team page, unless the
 *  player turned "Unreleased resonators" on. */
const unreleased = new Set<string>();
/** "Unreleased resonators" (unreleased.ts, 2026-12-02): this browser's choice, and the kit names it is about (filled
 *  once his modules load; empty while his list fields nobody the app lacks, and the switch is not offered). */
export const rankingsShowUnreleased = shallowRef<boolean>(readShowUnreleased());
export const rankingsUnreleasedNames = shallowRef<string[]>([]);
/** /rankings is on screen: the switch acts only then (his Tier list and Roster value pages share his team list and
 *  the registered account, and keep the released-only rule) */
let onScreen = false;
const unreleasedLive = (): boolean => onScreen && rankingsShowUnreleased.value && rankingsUnreleasedNames.value.length > 0;
/** a team the page does not open: one with an unreleased member, while the switch is off */
const refused = (key: string | null | undefined): boolean => !unreleasedLive() && isUnreleasedTeam(unreleased, key);
/** The line a refused team link reads (a typed-in or old link to a team with a member the game has not released):
 *  the table opens instead, and without a word that reads as a broken link. Names nobody. */
export const UNRELEASED_LINK_TEXT = "This team has a resonator the game has not released yet, so it is not listed here. Showing the table instead. To list such teams, turn on \"Unreleased resonators\" (on a phone: in the ⋯ menu).";
/** Set when a team link was refused (route / bootDetail); cleared by a team page opening or the line's close button. */
export const rankingsRefusedLink = shallowRef<string | null>(null);

/* eslint-disable @typescript-eslint/no-explicit-any */
type Member = { name: string; mainDps: boolean };
type TeamRow = { key: string; teamKey: string; members: Member[]; combo: any[] };
interface Mods {
  display: any; solver: any; teamrun: any; model: any; panels: any; table: any; detail: any; pickmenu: any; stats: any; substats: any;
  filterbar: any; loading: any;
}

/** The page's first screen (skittle-theme.css `.wt-first`): grey teams in the list's place until the first are drawn. It
 *  used to be Riley's "Initializing…" with an animation, then an empty table, then a jump (batch 31). */
const FIRST_SCREEN = `
  <div class="wt-first" aria-hidden="true" data-test-rankings-first>
    <p class="wt-first__head"><span class="plus-spin"></span>Working out teams</p>
    ${`<div class="wt-first__team"><span class="wt-first__figure"></span><span class="wt-first__faces">${"<span></span>".repeat(3)}</span></div>`.repeat(12)}
  </div>`;

const TEMPLATE = `${FIRST_SCREEN}
  <div class="wt-toolbar">
    <button type="button" class="btn btn-sm btn-primary" data-test-rankings-filters><svg viewBox="0 0 24 24" class="wt-toolbar__icon" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5" stroke-linecap="round"/></svg><span>Search &amp; compare</span></button>
    <span class="wt-toolbar__hint">weapons · echoes · sequences</span>
    <button type="button" class="wt-sheet-close btn btn-sm btn-circle btn-ghost" aria-label="Close" data-test-rankings-filters-close>&#x2715;</button>
  </div>
  <div class="wt-backdrop"></div>
  <div id="topbar" class="topbar" hidden>
    <a id="backLink" class="backlink" href="#">&larr; Back</a>
  </div>
  <div id="app"></div>
  <div id="loading">
    <p class="loading-status">
      <span class="status-text">Initializing…</span>
      <span class="progress-count"></span>
    </p>
    <div class="progress-track"><div class="progress-fill"></div></div>
    <p class="wt-sofar-note">The list shows the teams solved so far.</p>
${ERROR_CARD}
  </div>`;

let root: HTMLElement | null = null;
let mods: Mods | null = null;
let router: Router | null = null;
let booted: Promise<void> | null = null;
let detailPushed = false;

let app!: HTMLElement;
let backLink!: HTMLElement;
let overlay!: HTMLElement;
let overlayStatus!: HTMLElement;
let overlayCount!: HTMLElement;
let overlayFill!: HTMLElement;

/** phones: Riley's aside (his search and its gear / compare bubbles) is a sheet docked right under the toolbar, which
 *  shows only while it is open, as the sheet's header with ✕ (skittle-theme.css); the account bar's Search button opens
 *  it. The sheet's top is measured off the header, so header and body always touch. */
function setSide(el: HTMLElement | null, open: boolean): void {
  if (!el) return;
  el.classList.toggle("wt-side-open", open);
  if (!open) return;
  const head = el.querySelector<HTMLElement>(".wt-toolbar");
  el.style.setProperty("--wt-sheet-top", `${Math.round(head?.getBoundingClientRect().bottom ?? 0)}px`);
  el.querySelector<HTMLInputElement>(".tcside #optionSearch")?.focus({ preventScroll: true });
}
const openSide = (open: boolean): void => setSide(root, open);
/** The account bar's Search button (phones): open or close Riley's aside. */
export function toggleRankingsSearch(open?: boolean): void {
  if (!root) return;
  setSide(root, open ?? !root.classList.contains("wt-side-open"));
}
/** What an Escape is for while it is open, before the team page: Riley's menus and boxes, any panel or menu whose button
 *  reads expanded, any dialog. The loops of the phone's rotation list are part of the page and stand open from the start. */
const OPEN_ABOVE = "body > .pop, body > .pickbox, body > .ctxmenu, body > .copymenu:not([hidden]), [aria-expanded='true']:not(.wt-rot *), dialog[open], [aria-modal='true']";
/** Read before any listener of the press has run (`onAnyKey`): the panel an Escape closes is gone by the time
 *  `onKeydown` hears it, and one press would close the team under it too. */
let escapeTaken = false;
const onKeydown = (e: KeyboardEvent): void => {
  if (e.key !== "Escape") return;
  if (root?.classList.contains("wt-side-open")) { openSide(false); return; }
  if (!renderedKey || escapeTaken || e.defaultPrevented) return;
  const team = CSS.escape(renderedKey);
  goBack();
  // the keyboard goes back to the row it came from
  keyRefocus = { sel: `.tgrid .trow[data-team="${team}"] .c.gotodetail`, until: performance.now() + 1500 };
};
/** Riley's filter-bar ring (`page/table.ts` CHIP_RING, not exported): every bubble and both Clear buttons. */
const RILEY_CHIP_RING = ".tcchips .rchip, .tcchips .clearall, .tcpins .rchip, .tcpins .clearpins";
/** His Tab ring as the player sees it (tabEscape.ts; a11y audit H1): document, capture phase, so it runs before his
 *  document listeners and hides the press from them. At the ring's two ends the browser then moves focus in page
 *  order; between them plus moves it, over the bubbles on screen only (plus hides his resonator bubbles, which his
 *  own handler still walks: focus stayed in the search box). Not on window: his `openingFocus` rule (page/table.ts:
 *  every draw puts the caret in the search box until the reader's first key, press or wheel) ends in a window capture
 *  listener, and a Tab hidden from it left the rule on, so the next draw of the load pulled the caret back out of
 *  wherever that Tab had gone (batch 21: a11yThemes' "lets Tab leave Riley's search box" was red three runs in five). */
const onTabEscape = (e: KeyboardEvent): void => {
  if (e.key !== "Tab" || !root) return;
  const search = root.querySelector<HTMLElement>("#optionSearch");
  if (!search) return;
  const shown = (el: HTMLElement): boolean => el.getClientRects().length > 0;
  const ring: HTMLElement[] = [search, ...[...root.querySelectorAll<HTMLElement>(RILEY_CHIP_RING)].filter(shown)];
  let hasHits = false;
  try { hasHits = !!mods?.filterbar?.searchHits?.().length; } catch { /* his module not booted yet */ }
  const step = tabRingStep(e, e.target as HTMLElement | null, ring, hasHits);
  if (step === null) return;
  e.stopImmediatePropagation();
  if (step === "leave") return;
  e.preventDefault();
  step.focus();
};

function buildDom(): HTMLElement {
  const el = document.createElement("div");
  el.className = "skittle-root wt-first-load";
  el.innerHTML = TEMPLATE;
  el.querySelector("[data-test-rankings-filters]")!.addEventListener("click", () => setSide(el, !el.classList.contains("wt-side-open")));
  el.querySelector(".wt-backdrop")!.addEventListener("click", () => setSide(el, false));
  el.querySelector("[data-test-rankings-filters-close]")!.addEventListener("click", () => setSide(el, false));
  app = el.querySelector<HTMLElement>("#app")!;
  backLink = el.querySelector<HTMLElement>("#backLink")!;
  useOverlay(el.querySelector<HTMLElement>("#loading")!);
  return el;
}

/** Something is on the page (teams, a team, an error): the first screen goes, for good. */
const endFirstScreen = (): void => root?.classList.remove("wt-first-load");

function useOverlay(el: HTMLElement): void {
  overlay = el;
  overlayStatus = el.querySelector<HTMLElement>(".status-text")!;
  overlayCount = el.querySelector<HTMLElement>(".progress-count")!;
  overlayFill = el.querySelector<HTMLElement>(".progress-fill")!;
}
/** His loading.ts drives the one `#loading` it took when first imported. With Tier list or Roster value opened first in
 *  the tab, that is their box, which their `watchRankingsOverlay` swaps in for the one buildDom() made. This page went on
 *  holding its own, out of the document: parkOverlay() (a team opened) put it back in the root, and nothing of his ever
 *  hid it, so "Initializing…" and the gif stood over the team page and the table after it until a reload (2026-12-08).
 *  From the moment his modules are loaded, this page reads his box. */
function adoptLiveOverlay(): void {
  const live: HTMLElement = mods!.loading.overlay;
  // left before his modules loaded: done on the next mount, with this page in front (now it would pull his box out of the
  // page on screen, and leave this one without a box when it comes back)
  if (live === overlay || !onScreen) return;
  // their watch has usually made the swap already; if not, his box takes the place of ours
  if (root?.contains(overlay)) overlay.replaceWith(live);
  else overlay.remove();
  useOverlay(live);
}

/** Riley split his page modules (c37c7f4): what the port reads as `model` lives in model.ts, hash.ts (the address) and
 *  solvestore.ts (solves kept between visits); `table` in table.ts, tableview.ts and tableactions.ts; `detail` in
 *  detail.ts and its four parts; `panels` in panels.ts and popovers.ts. One live view over each set (first module that
 *  exports a name wins, read at the moment it is asked, so his `let`s such as `filters` or `teamMode` stay current), so
 *  the port keeps calling `mods.model.hashTeam()` and the like where he moved them. The solver's `costTag` is a Team
 *  Cost's tag (`mods.solver.costTag`); model.ts's own `costTag` went with his 1cf521c. */
export function joined(...parts: any[]): any {
  return new Proxy({}, {
    get: (_t, name) => parts.find((p) => name in p)?.[name as any],
    has: (_t, name) => parts.some((p) => name in p),
  });
}

async function loadModules(): Promise<Mods> {
  // Riley moved the solver and team run into solve/, display.ts into page/, teams.ts into resonators/ (Oct 2026), and
  // split the page modules and the engine (c37c7f4, Nov 2026: engine/stats → engine/def/stats)
  const [display, solver, teamrun, model, hash, solvestore, panels, popovers, table, tableview, tableactions, detail,
    pickmenu, stats, substats, filterbar, loading, banners, options] = await Promise.all([
    import("@skittle/page/display"), import("@skittle/solve/solver"), import("@skittle/solve/teamrun"),
    import("@skittle/page/model"), import("@skittle/page/hash"), import("./rileySolveStore"), // Riley's, reads in turn
    import("@skittle/page/panels"), import("@skittle/page/popovers"),
    import("@skittle/page/table"), import("@skittle/page/tableview"), import("@skittle/page/tableactions"),
    import("@skittle/page/detail"),
    import("@skittle/page/pickmenu"), import("@skittle/engine/def/stats"), import("@skittle/echoes/substats"),
    import("@skittle/page/filterbar"), // table.ts imports it already; read here for searchHits() (onTabEscape)
    import("@skittle/page/loading"), // his overlay, ensureBestPicks and solveQuiet, on rileyPool.ts (vitePlugin.ts)
    import("@skittle/page/banners"), // his banner tabs over the table (c37c7f4)
    import("@skittle/page/options"), // his Settings box's DPR / DPS (`teamMode`, 87afee7: moved out of tableview.ts)
  ]);
  // released content only (unreleased.ts): before any of his code reads the team list
  for (const key of dropUnreleasedTeams(model.TEAMS as any, (names) => notInApp(names.map(appKeyOf)))) unreleased.add(key);
  // ...and his banner tabs (filterbar.ts), each a resonator's "Calcs": one for a resonator no team fields any more goes
  // too (both of c37c7f4's are Anna's and Lucielle's)
  for (let i = banners.BANNERS.length - 1; i >= 0; i--) if (!banners.memberOfId(banners.BANNERS[i]!.id)) banners.BANNERS.splice(i, 1);
  // ...and no banner art at all (batch 9 decision): his team page's backdrop goes on `body`, outside the scoped styles,
  // and never showed in the app, so skittle-sync copies no banners. With his art list empty, `bannerUrl()` names no file:
  // a pressed team link or a team page starts no fetch of a missing ./images/banners/<id>.webp
  // ...nor an animated one (his f63d70a): a team page whose first member has an animated set would fetch
  // ./images/animated/<id>/still.webp and then ./vendor/spine-webgl.min.js with 150 MB of skeletons and textures behind
  // it, none of which the app copies. With the set list empty `backdropArt()` is null and `animateBackdrop()` never starts
  noBackdropArt(banners);
  const pageModel = joined(model, hash, solvestore);
  pool.bindEngine({ ...solver, picksCache: model.picksCache, storeSolved: solvestore.storeSolved, solveFits: solvestore.solveFits });
  return {
    display, solver, teamrun, model: pageModel, panels: joined(panels, popovers),
    table: joined(table, tableview, tableactions, options), detail, pickmenu, stats, substats, filterbar, loading,
  };
}

/* ---------------------------------------------------------------------------------- overlay */
// His loading.ts (overlayPhase, overlayNow, overlayHide, barReset, barProgress, showError) on the `#loading` built above;
// its `paint()` is rileyPool.ts's (raced against a timeout). One plus change, barProgress: the count is written in place
// (ui/liveText.ts), and while the docked "so far" box is up the count is that box's ("37 of 104" teams, showSoFar), and
// only the fill follows the rows.
const { paint, breathe } = pool;
const overlayPhase = (text: string, now = false): void => mods!.loading.overlayPhase(text, now);
const overlayNow = (text: string, rows = Infinity): Promise<void> => mods!.loading.overlayNow(text, rows);
const overlayHide = (): void => mods!.loading.overlayHide();
const barReset = (): void => mods!.loading.barReset();
function barProgress(done: number, total: number): void {
  overlayFill.style.width = `${total ? (done / total) * 100 : 100}%`;
  if (soFar?.drawn) showSoFar();
  else writeText(overlayCount, `${mods!.display.fmt(done)} / ${mods!.display.fmt(total)}`);
}

/* ------------------------------------------------------------------------------ the passes */

/** Run every row the filters opened that hasn't been run. Stops where a newer pass has started; what it ran is kept. */
async function runMissing(rows: TeamRow[], stale: () => boolean = () => false): Promise<void> {
  const { results } = mods!.model;
  const { runTeam } = mods!.teamrun;
  const missing = rows.filter((row) => !results.has(row.key));
  if (!missing.length) return;
  overlayPhase("Running Rotations…", true);
  const cached = rows.length - missing.length;
  barProgress(cached, rows.length);
  for (let i = 0; i < missing.length; i++) {
    if (stale()) return;
    const row = missing[i]!;
    results.set(row.key, runTeam(row.teamKey, row.members, row.combo));
    barProgress(cached + i + 1, rows.length);
    await breathe();
  }
  await paint();
}

// ---- the player's own substat spreads ("My build" rows of a Substats compare): registered on the
// page's loadouts and in every solver worker, since the worker is what builds the rows
let myBuilds: BuildRolls[] = [];
let registered = new Set<string>();
function applyMyBuilds(): void {
  if (!mods) return;
  const next = new Set(myBuilds.map((b) => b.name));
  const clear = [...registered].filter((n) => !next.has(n));
  for (const name of clear) mods.solver.setMySubstat(name, null);
  for (const b of myBuilds) mods.solver.setMySubstat(b.name, mods.substats.customSubstats("My build", b.rolls), b.key);
  registered = next;
  pool.broadcast({ type: "mySubstats", builds: myBuilds, clear });
}
const buildsStamp = (builds: BuildRolls[]): string => builds.map((b) => `${b.name}:${b.key}`).join(",");
/** The builds changed in the app (a character's echoes were edited): re-register and redraw. */
export function updateMyBuilds(builds: BuildRolls[]): void {
  myBuilds = builds;
  applyMyBuilds();
  if (mods && booted && tableRequested) void refresh();
}

// ---- the player's account (src/sim/account): the `mine` Team Cost runs every member at the
// sequence, weapon and refinement the player has set up. Registered on the page and in every solver
// worker, keyed so a changed account never reads a stale solve.
export interface AccountRegistration { entries: Record<string, RileyAccountEntry>; key: string }
let account: AccountRegistration | null = null;
/** the entries his engine hears: the account's, plus the unreleased resonators as owned while the switch is on */
const liveEntries = (): Record<string, RileyAccountEntry> | null =>
  unreleasedLive() ? (withUnreleasedOwned(account?.entries ?? null, rankingsUnreleasedNames.value) as Record<string, RileyAccountEntry> | null) : account?.entries ?? null;
function applyAccountState(): void {
  if (!mods) return;
  // the unreleased resonators are guests of the account while the switch is on: his "teams I can field" list adds
  // their teams beside the ones the account fields without them, and answers afresh under the same account key
  registerAccount(mods.solver, mods.model, account?.entries ?? null, account?.key ?? "", unreleasedLive() ? rankingsUnreleasedNames.value : []);
  pool.broadcast(accountMessage());
}
const accountMessage = (): unknown => ({ type: "accountState", entries: liveEntries(), key: account?.key ?? "" });
// every worker hears the spreads and the account before its first team
pool.onWorkerStart(() => [{ type: "mySubstats", builds: myBuilds, clear: [] }, accountMessage()]);
/** The account changed in the app (a weapon equipped, a chain toggled): re-register and redraw. */
export function updateAccountState(next: AccountRegistration | null): void {
  if ((next?.key ?? "") === (account?.key ?? "")) return;
  account = next;
  applyAccountState();
  pruneOtherAccounts();
  if (mods && booted && tableRequested) void refresh();
}

/* ------------------------------------------------------------------- the solver worker pool */
// His page/pool.ts is rileyPool.ts in the app (vitePlugin.ts resolves his `./pool.js` there): the same queue, on the
// app's solver.worker.ts. `ensureBestPicks` below is Riley's loading.ts one with one plus option (the
// rows-so-far `onTeam`); his own still serves his detail page's pick menus (`solveQuiet`).
const { workerPool, cancelQueued, solveAll } = pool;

/** Solve every team in play whose answer isn't in hand under `f`; the bar counts the rows this phase opens. Stops
 *  where a newer pass has started. `onTeam(done, total)` counts teams as they land. @returns whether anything was solved. */
async function ensureBestPicks(
  inPlay: [string, Member[]][], f: any, stale: () => boolean = () => false,
  options: { onTeam?: (done: number, total: number) => void } = {},
): Promise<boolean> {
  const { bestPicks, loadShipped, estimatedRowCount } = mods!.model;
  const { hasBuild, bestKey } = mods!.solver;
  await loadShipped(f);
  if (stale()) return false;
  const teams = inPlay.filter(([key, members]) => !bestPicks.has(bestKey(key, members, f)));
  if (!teams.length) return false;
  // the heaviest teams (most rows to open) go first, so the pool's tail is not one worker on a 5x team
  const rowsOf = (members: Member[]): number => (members.every((m) => hasBuild(m, f)) ? estimatedRowCount(members, f) : 0);
  const solvable = teams.filter(([, members]) => members.every((m) => hasBuild(m, f)))
    .map((t) => [t, rowsOf(t[1])] as const).sort((a, b) => b[1] - a[1]).map(([t]) => t);
  if (!solvable.length) return false;
  const total = solvable.reduce((n, [, members]) => n + rowsOf(members), 0);
  await overlayNow("Running Calculations...");
  if (stale()) return false;
  let done = 0;
  // the bar is the newest pass's alone: an older one's teams finishing behind it move nothing
  const progress = (): void => {
    if (!stale()) barProgress(done, total);
  };
  progress();
  const counted = new Map<Member[], number>();
  const share = (members: Member[], part: number): void => {
    const at = Math.min(rowsOf(members), Math.round(rowsOf(members) * part));
    const was = counted.get(members) ?? 0;
    if (at <= was) return;
    counted.set(members, at);
    done += at - was;
    progress();
  };
  let teamsDone = 0;
  const onTeam = options.onTeam ? (): void => { teamsDone++; if (!stale()) options.onTeam!(teamsDone, solvable.length); } : undefined;
  await solveAll(solvable, f, share, false, onTeam);
  if (stale()) return false;
  await paint();
  return true;
}

/**
 * Wuthering Tools+: every team the detail page can show is importable — a
 * Team Rotation (and optionally each member's loop) built from the engine's
 * executed casts (see importFromRankings.ts). The controls live in his topbar
 * next to Back and are re-pointed at the current team on each detail render.
 */
let importBusy = false;
export const UNRELEASED_IMPORT_TEXT = "Not released yet: this team can be read here, not imported.";
/** the Import button's label: in full on a desktop, "Import team" on a phone (skittle-theme.css), so it shares Back's line */
const IMPORT_TITLE = "Import team into Wuthering Tools+";
const IMPORT_LABEL = `<span class="wt-import__long">Import team into Wuthering Tools+</span><span class="wt-import__short">Import team</span>`;
/** ...and once the team is saved with this rotation */
const OPEN_LABEL = `<span class="wt-import__long">Open in Teams</span><span class="wt-import__short">Open in Teams</span>`;
/** The open team as the import would save it, prepared once a run: Riley's page draws again at every tab. */
let preparedMemo: { run: unknown; prepared: ReturnType<typeof preparedOf> } | null = null;
/** Points the Import button at the saved copy of the open team where there is one: a second press used to save the team a
 *  second time, and the cue cards then knew neither of the two. */
async function markSaved(box: HTMLElement, key: string): Promise<void> {
  const run = mods?.model.results.get(key);
  if (!mods || !run || isUnreleasedTeam(unreleased, key)) return;
  if (preparedMemo?.run !== run) preparedMemo = { run, prepared: preparedOf(mods, run) };
  let id = "";
  try {
    const prepared = await preparedMemo!.prepared;
    const { useTeamRotationsStore } = await import("../../stores/teamRotations");
    id = savedCopyOf(prepared, useTeamRotationsStore().teams as unknown as TeamLike[])?.id ?? "";
  } catch {
    /* a team the import refuses: the button says why when pressed */
  }
  // the reader has opened another team meanwhile, or this one is being imported
  if (box.dataset.team !== key || importBusy) return;
  showSaved(box, id);
}
function showSaved(box: HTMLElement, id: string): void {
  const button = box.querySelector<HTMLButtonElement>("[data-test-rankings-import-team]")!;
  box.dataset.saved = id;
  const label = id ? OPEN_LABEL : IMPORT_LABEL;
  if (button.innerHTML !== label) button.innerHTML = label;
  button.title = id ? "This team is saved with this rotation" : IMPORT_TITLE;
  box.querySelector<HTMLElement>(".wt-import__opt")!.hidden = !!id;
}
function mountImportControls(key: string): void {
  const topbar = root?.querySelector<HTMLElement>("#topbar");
  if (!topbar) return;
  let box = topbar.querySelector<HTMLElement>(".wt-import");
  if (!box) {
    box = document.createElement("div");
    box.className = "wt-import";
    box.innerHTML = `
      <label class="wt-import__opt" title="also save each member's rotation to that character"><input type="checkbox" data-test-rankings-import-rotations checked> <span class="wt-import__long">also save each member's rotation</span><span class="wt-import__short">Save rotations too</span></label>
      <button type="button" class="btn btn-primary btn-xs" title="${IMPORT_TITLE}" data-test-rankings-import-team>${IMPORT_LABEL}</button>`;
    topbar.appendChild(box);
    box.querySelector("button")!.addEventListener("click", async () => {
      // asked again at the press: it can come before the first answer, and another tab may have saved or deleted the team
      if (!importBusy && box!.dataset.team) await markSaved(box!, box!.dataset.team);
      if (box!.dataset.saved) void router?.push(`/teams?team=${encodeURIComponent(box!.dataset.saved)}`);
      else void runImport();
    });
  }
  // the button of the team before this one says nothing about this one
  if (box.dataset.team !== key) showSaved(box, "");
  box.dataset.team = key;
  void markSaved(box, key);
  // a team with an unreleased member (the switch is on, or it would not be open): the app has no character to import
  // them as, to build, or to play on /rotation, so the controls give way to one line that says so
  const locked = isUnreleasedTeam(unreleased, key);
  box.classList.toggle("wt-import--locked", locked);
  let note = topbar.querySelector<HTMLElement>(".wt-import-locked");
  if (locked && !note) {
    note = Object.assign(document.createElement("p"), { className: "wt-import-locked", textContent: UNRELEASED_IMPORT_TEXT });
    note.setAttribute("data-test-rankings-import-unreleased", "");
    box.after(note);
  }
  if (note) note.hidden = !locked;
  mountMemberStrip(topbar, key, box, locked);
}

/**
 * Wuthering Tools+: the detail page's member strip — each member's portrait, the investment the row runs,
 * the account's own S/R and build, and the weapon — between Back and the Import controls. The controller
 * keeps a host element in his topbar and publishes the members (`rankingsDetail`); RankingsMemberStrip.vue
 * teleports into the host and reads the account from the stores.
 */
export interface DetailView {
  key: string;
  /** main DPS first (phoneCards.ts `mainFirst`) */
  members: CardMember[];
  /** the row runs at My account (the members' S/R are the account's own) */
  mine: boolean;
  /** all three are in the app: the team's tools can open it (released content only) */
  playable: boolean;
}
export const rankingsDetail = shallowRef<DetailView | null>(null);
/** A team's own page stands in the host (`.wt-detail` on Riley's root), its figures there or not yet: a class on the page itself
 *  (RankingsView.vue), so no style has to look for `.wt-detail` through the whole table (README, "What a page costs"). */
export const rankingsTeamOpen = shallowRef(false);
let stripEl: HTMLElement | null = null;
/** The element RankingsMemberStrip.vue teleports into: lives in his `#topbar`, right after Back. */
export function stripHost(): HTMLElement {
  stripEl ??= Object.assign(document.createElement("div"), { className: "wt-strip-host" });
  return stripEl;
}
let toolsEl: HTMLElement | null = null;
/** ...and the one its team bar teleports into (teamLinks/TeamBar.vue, `bare`): Play, Energy, Gear and the rest for the team
 *  that is open. A Rotation button and a "Build from my echoes" link of this page's own stood there until batch 36. */
export function teamToolsHost(): HTMLElement {
  toolsEl ??= Object.assign(document.createElement("div"), { className: "wt-tools-host" });
  return toolsEl;
}
function mountMemberStrip(topbar: HTMLElement, key: string, box: HTMLElement, locked: boolean): void {
  const host = stripHost();
  if (host.parentElement !== topbar) backLink.after(host);
  const tools = teamToolsHost();
  if (tools.parentElement !== topbar) box.before(tools);
  const run = mods?.model.results.get(key) as RunRowLike | undefined;
  if (!run || !mods) { rankingsDetail.value = null; return; }
  const M = mods.model;
  const members = run.members.map((m, j) => cardMemberOf(m, run.combo[j]!, j, run.members.length, rankShown(run, j), run));
  const playable = !locked && notInApp(members.map((m) => m.appKey)).length === 0;
  rankingsDetail.value = { key, members: mainFirst(members), mine: M.filters.cost === "mine", playable };
  if (host.hasAttribute("aria-label")) nameStrip(); // named for a team a key opened before this one (focusTeam)
}
/** The two solver questions behind his table's `rankToken` beyond the weapon itself: the member's rank is a
 *  compared axis on the row (`compares(m, filters, "refines", combo)`), or that weapon's ranks are shown at
 *  this sequence (`shownRanks`) and his tag names the weapon (`rankIsNamed`) — either way the token reads the rank,
 *  never "R0". */
function rankShown(run: RunRowLike, j: number): boolean {
  if (!mods) return false;
  try {
    return rankIsNamed(mods.solver, mods.model, run.members[j], run.combo[j]);
  } catch {
    return false;
  }
}

async function runImport(): Promise<void> {
  if (importBusy || !mods) return;
  const box = root?.querySelector<HTMLElement>(".wt-import");
  const key = box?.dataset.team ?? mods.model.hashTeam();
  if (!key) return;
  const { showToast } = useToast();
  const button = box?.querySelector<HTMLButtonElement>("button");
  const withRotations = box?.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked ?? true;
  importBusy = true;
  if (button) { button.disabled = true; button.textContent = "Importing…"; }
  try {
    const result = await importTeamFromRankings(mods, key, { characterRotations: withRotations });
    let message = `Imported "${result.teamName}" (${result.actions} actions) into Teams.`;
    if (withRotations) {
      message += result.characterRotationsSaved.length ? ` Rotations saved for ${result.characterRotationsSaved.join(", ")}.` : "";
      message += result.characterRotationsSkipped.length ? ` Not set up in the calculator yet, so no rotation saved: ${result.characterRotationsSkipped.join(", ")}.` : "";
    }
    if (result.notPorted.length) message += ` Not ported: ${result.notPorted.join(", ")}.`;
    showToast(message, "success", 9000);
    box?.setAttribute("data-test-rankings-import-done", result.teamId);
    if (box && box.dataset.team === key) showSaved(box, result.teamId);
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), "error", 8000);
  } finally {
    importBusy = false;
    if (button) { button.disabled = false; button.innerHTML = box?.dataset.saved ? OPEN_LABEL : IMPORT_LABEL; }
  }
}

/* -------------------------------------------------------- Wuthering Tools+ post-render passes */
// Riley's page draws its own DOM: the table's scroll window on every scroll (`drawWindow`), the whole
// page on every filter change (`renderComparison`), the detail page on every visit (`renderDetail`).
// The passes below re-dress what he drew. A MutationObserver on #app runs them after each of his
// draws — a microtask, so before the browser paints and nothing flickers. Each pass only writes
// what differs, and the observer is off while they write.

/** His roster as the account bar's chips need it (filterChips.ts), filled once his modules load. */
export const rankingsRoster = shallowRef<RosterEntry[]>([]);

/** The team the player pinned as the Compare reference — his `baselineTeam` is module-private, so it
 *  is mirrored from the same click (capture phase: ahead of his own handler and the redraw it causes)
 *  and re-synced from the `.isbaseline` row whenever that row is drawn. */
let pinnedTeam: string | null = null;
function onBaselineClick(e: MouseEvent): void {
  const el = (e.target as Element | null)?.closest?.<HTMLElement>(".skittle-root .trow .c.baseline[data-team]");
  const team = el?.dataset.team;
  if (team) pinnedTeam = pinnedTeam === team ? null : team;
}

let scaleMemo: { rows: unknown; mode: TeamMode; pinned: string | null; runs: number; scale: CompareScale } | null = null;
/** Top / weakest / reference figure over every listed row, drawn or not (only a window is in the DOM). */
function tableScale(): CompareScale {
  const M = mods!.model;
  const mode: TeamMode = mods!.table.teamMode === "dps" ? "dps" : "dpr";
  const rows = M.visibleRows as TeamRow[];
  const runs = M.results.size as number;
  if (scaleMemo && scaleMemo.rows === rows && scaleMemo.mode === mode && scaleMemo.pinned === pinnedTeam && scaleMemo.runs === runs) return scaleMemo.scale;
  const totals: number[] = [];
  let pinnedTotal: number | null = null;
  for (const row of rows) {
    const run = M.results.get(row.key);
    if (!run) continue;
    const t = teamFigureOf(run, mode);
    totals.push(t);
    if (row.key === pinnedTeam) pinnedTotal = t;
  }
  const scale = compareScale(totals, pinnedTotal);
  scaleMemo = { rows, mode, pinned: pinnedTeam, runs, scale };
  return scale;
}

/** The Compare column as "% of the top row" (or of the pinned row) on a neutral → accent scale
 *  (compareColumn.ts; the colours are skittle-theme.css `.c.baseline.wt-pct`). */
function comparePass(): void {
  const grid = app.querySelector<HTMLElement>(".tgrid");
  if (!grid || !mods) return;
  const rows = [...grid.querySelectorAll<HTMLElement>(".trow[data-team][data-total]")];
  // his own pin wins wherever the pinned row is drawn
  const marked = rows.find((r) => r.classList.contains("isbaseline"))?.dataset.team ?? null;
  if (marked && marked !== pinnedTeam) pinnedTeam = marked;
  else if (!marked && pinnedTeam && rows.some((r) => r.dataset.team === pinnedTeam)) pinnedTeam = null;
  let scale = tableScale();
  // his drawn figures are the truth: should his formula ever move away from `teamFigureOf`, a drawn
  // row above the computed top still reads as the top
  const drawnTop = Math.max(0, ...rows.map((r) => Number(r.dataset.total) || 0));
  if (drawnTop > scale.top) scale = { ...scale, top: drawnTop, ref: scale.pinned ? scale.ref : drawnTop };
  for (const row of rows) {
    const cell = row.querySelector<HTMLElement>(".c.baseline");
    if (!cell) continue;
    const total = Number(row.dataset.total) || 0;
    const text = shareText(total, scale.ref);
    if (cell.textContent !== text) cell.textContent = text;
    cell.classList.add("wt-pct");
    cell.style.setProperty("--wt-share", shareWidth(total, scale.ref).toFixed(4));
    cell.style.setProperty("--wt-k", strengthOf(total, scale).toFixed(4));
  }
  // the zero-height sizing row: the column is as wide as its widest share, not his old figures
  const ghost = grid.querySelector<HTMLElement>(".trow.tghost .c.baseline");
  if (ghost) {
    const a = shareText(scale.top, scale.ref), b = shareText(scale.low, scale.ref);
    const widest = (b.length > a.length ? b : a) || "100.0%";
    if (ghost.textContent !== widest) ghost.textContent = widest;
  }
  const head = grid.querySelector<HTMLElement>(".trow.thead .c.huehead");
  if (head) {
    const label = scale.pinned ? "% of pinned" : "% of top";
    if (head.textContent !== label) head.textContent = label;
    head.title = scale.pinned
      ? "Each team as a share of the pinned row. Click that row's figure again to measure against the top row; click here to switch the colour scale off or on."
      : "Each team as a share of the top row. Click a row's figure to measure everything against that team instead; click here to switch the colour scale off or on.";
  }
  // his "Team Avg DPR" heading in words (2026-11-02 audit D9); the "25.0s" beside each figure reads "25.0s loop"
  // (skittle.css `.looptime::after`). DPS mode keeps his "Team DPS".
  const dpr = grid.querySelector<HTMLElement>(".trow.thead .c.dprhead");
  if (dpr && mods.table.teamMode !== "dps") {
    if (dpr.textContent !== DPR_HEAD) dpr.textContent = DPR_HEAD;
    if (dpr.title !== DPR_HEAD_TITLE) dpr.title = DPR_HEAD_TITLE;
  }
}
const DPR_HEAD = "Avg damage / rotation";
const DPR_HEAD_TITLE =
  "Team avg DPR: the damage of one rotation, averaged over the 4 rotations of wuwa_calc's fight (the opening one and three loops). The small figure beside it is how long one rotation takes, the 4 rotations' average. Settings switches to damage per second (DPS): the 4 rotations' damage over the seconds they take.";

/** The detail page's rotation log keeps its Member and Action columns in view while it scrolls
 *  sideways: whichever of the two lead the log (his columns can be dragged into any order — a
 *  stylesheet hands each cell position a grid `order`, nothing is re-rendered) stick at their offset. */
let stickyStyle: HTMLStyleElement | null = null;
/** his column drop rewrites the grid's own `--cols` and redraws nothing (detailcolumns.ts `applyColumnOrder`), and
 *  the passes hear only redraws: on a phone, where the Action cap is a track by its place on screen, a new `--cols`
 *  of his measures the cap again. Only his value is compared, so nothing a pass does can wake it */
let gridWatch: MutationObserver | null = null;
let gridCols = "";
function stickyLogPass(): void {
  gridWatch?.disconnect();
  const grid = app.querySelector<HTMLElement>(".gridwrap .grid");
  const head = grid?.querySelector<HTMLElement>(":scope > .r.head");
  let css = "";
  if (grid && head) {
    const cells = [...head.children] as HTMLElement[];
    const visual = cells
      .map((c, i) => ({ c, i, order: Number(getComputedStyle(c).order) || 0 }))
      .sort((a, b) => a.order - b.order || a.i - b.i);
    // (2026-12-07) a phone: his Action column is as wide as its longest name, 423 px at 130 % text, and pinned beside
    // Member (69 px) the two covered a 412 px screen whole: Time, the damage and every gauge slid under them and never
    // showed, wherever the log was scrolled. There the column is capped at a share of the screen and wraps its names
    // (skittle-theme.css), so two figures and more stand beside the pinned pair. His tracks are fixed lengths in the
    // columns' order on screen (page/detailrows.ts `colWidth`, detailcolumns.ts), so the cap is one track rewritten
    let capped = 0;
    /** too wide to pin and not capped (his tracks did not read as one a column): the names then scroll with the rest */
    let loose = false;
    if (phoneMedia?.matches) {
      // the cap is this pass's own rule: measured with it off, so the track read back is his
      if (stickyStyle?.textContent) stickyStyle.textContent = "";
      const at = visual.findIndex(({ c }) => c.dataset.col === "action");
      const cap = Math.round(window.innerWidth * ACTION_SHARE);
      const own = at >= 0 ? parseFloat(getComputedStyle(visual[at]!.c).width) || 0 : 0;
      const cols = own > cap ? capTrack(getComputedStyle(grid).getPropertyValue("--cols"), at, cells.length, cap) : null;
      if (cols) {
        css += `.skittle-root .gridwrap .grid{--cols:${cols} !important}`;
        capped = cap;
        gridCols = grid.style.getPropertyValue("--cols");
        gridWatch ??= new MutationObserver(() => {
          const g = app.querySelector<HTMLElement>(".gridwrap .grid");
          if (g && g.style.getPropertyValue("--cols") !== gridCols) runPasses();
        });
        gridWatch.observe(grid, { attributes: true, attributeFilter: ["style"] });
      } else loose = own > cap;
    }
    let left = 0;
    const stuck: number[] = [];
    for (const { c, i } of visual) {
      const col = c.dataset.col;
      if (col !== "member" && col !== "action") break;
      if (col === "action" && loose) break;
      css += `.skittle-root .gridwrap .grid .r>.c:nth-child(${i + 1}){position:sticky;left:${left}px;z-index:3}`;
      stuck.push(i + 1);
      left += col === "action" && capped ? capped : parseFloat(getComputedStyle(c).width) || 0;
    }
    // the last stuck column draws the edge the rest of the log slides under; the action column has no
    // wash of its own, so it takes its row's
    const last = stuck[stuck.length - 1];
    if (last) css += `.skittle-root .gridwrap .grid .r>.c:nth-child(${last}){box-shadow:inset -1px 0 0 var(--line-2)}`;
    for (const n of stuck) css += `.skittle-root .gridwrap .grid .r>.c:nth-child(${n}):not(.member){background-color:inherit}`;
  }
  if (!css && !stickyStyle) return;
  stickyStyle ??= document.head.appendChild(Object.assign(document.createElement("style"), { id: "wt-log-sticky" }));
  if (stickyStyle.textContent !== css) stickyStyle.textContent = css;
}

/* ------------------------------------------------------------- Wuthering Tools+ phone cards */
// Below 768 px his grid scrolls sideways inside its own box (Slot 1 and the team's figure off-screen), so a
// phone reads the same rows as cards (phoneCards.ts, RankingsCards.vue): the controller keeps one host
// element and re-attaches it inside his `.tcbody` after each of his draws (he rewrites `#app` wholesale,
// the host and the Vue DOM inside it survive the move), publishes the rows in table order
// (`rankingsCards`), and a `wt-cards` class on the root hides his grid. His aside (the "Search & compare"
// bottom sheet), filters, hash and solves are untouched — the cards are another face of `visibleRows`.

export interface CardsView {
  cards: TeamCard[];
  mode: TeamMode;
  /** the shares are of a pinned row, not the top one */
  pinned: boolean;
  /** bumps whenever the listed rows change (a filter, a tier), not on a DPR/DPS switch */
  listId: number;
  /** the rows run at My account */
  mine: boolean;
  /** a phone (the card list); false = a desktop, where only the empty state is drawn (his grid has none) */
  phone: boolean;
  /** his rows are still being solved / run: an empty list means "not yet", not "no match" */
  loading: boolean;
}
export const rankingsCards = shallowRef<CardsView | null>(null);
/** Whether a pass is still working and how many teams the list holds, at every width (`rankingsCards` is a phone's, or
 *  an empty desktop list's): the state in the page's header (RankingsAccountBar.vue). `teams` is null while the list
 *  behind an open team is of another account or build and waits for Back to be drawn again: its count is no answer. */
export const rankingsRun = shallowRef<{ busy: boolean; teams: number | null; failed?: boolean }>({ busy: true, teams: 0 });
/** The loading box stands with an error on it: the header says so too, where it went on saying "Working out teams" */
const runFailed = (): boolean => !!overlay && !overlay.hidden && !!overlay.querySelector(".loading-error:not([hidden])");
/** the pass over the whole list that broke off: what it listed is not all of it, also once its card is closed */
let brokenPass = -1;
// the card closed over a list that is whole (one team could not be opened): the header says so again
if (typeof document !== "undefined") document.addEventListener(ERROR_CLOSED, () => { if (onScreen && root && mods) runPasses(); });

/** A phone's list face (2026-12-01, David: "a toggle to see the old view as well"): the cards, or his own grid as a phone
 *  drew it before the cards came (it scrolls sideways; a Slot heading opens that member's Personal DPR column). The
 *  cards' heading carries the switch in both faces; the choice is this browser's alone. */
export type PhoneFace = "cards" | "table";
const FACE_KEY = "wt.rankings.phoneFace";
function readFace(): PhoneFace {
  try {
    return localStorage.getItem(FACE_KEY) === "table" ? "table" : "cards";
  } catch {
    return "cards";
  }
}
export const rankingsPhoneFace = shallowRef<PhoneFace>(readFace());
export function setRankingsPhoneFace(face: PhoneFace): void {
  if (rankingsPhoneFace.value === face) return;
  rankingsPhoneFace.value = face;
  try {
    localStorage.setItem(FACE_KEY, face);
  } catch {
    /* no storage: the face lasts this visit */
  }
  if (!root || !mods || !booted) return;
  runPasses();
  if (renderedKey) return;
  // the other face starts at its top: a scroll down the cards means nothing in his grid (and the switch is in the heading)
  const main = app.querySelector<HTMLElement>("main");
  if (main) main.scrollTop = 0;
  // his grid was clipped to nothing under the cards: once it shows, draw its scroll window again (as `onPhoneChange`)
  if (face === "table") mods.table.drawWindow?.(true, 0);
}
const PHONE_QUERY = "(max-width: 767px)";
let phoneMedia: MediaQueryList | null = null;
let cardsClaims = 0;
let cardsEl: HTMLElement | null = null;
/** The element RankingsCards.vue teleports into. */
export function cardsHost(): HTMLElement {
  cardsEl ??= Object.assign(document.createElement("div"), { className: "wt-cards-host" });
  return cardsEl;
}
/** RankingsCards.vue says it is mounted (or gone): only then does a phone trade his grid for the cards. */
export function claimCards(on: boolean): void {
  cardsClaims = Math.max(0, cardsClaims + (on ? 1 : -1));
  if (root && mods && booted) runPasses();
}
const onPhoneChange = (): void => {
  if (!root || !mods) return;
  runPasses();
  // back on a desktop his grid shows again: his own resize handler redrew its scroll window first, while the
  // cards still hid it, so draw it once more now that it is visible
  if (!phoneMedia?.matches && !renderedKey) mods.table.drawWindow?.(true);
};

let cardsMemo: { rows: unknown; mode: TeamMode; runs: number; pinned: string | null; pins: string; mine: boolean; phone: boolean; loading: boolean } | null = null;
let listRows: unknown = null;
let listId = 0;
/** where the card list was scrolled when a card opened its team, restored on the way back */
let cardScroll: { listId: number; top: number } | null = null;

function cardsPass(): void {
  if (!root || !mods) return;
  const M = mods.model;
  const rows = M.visibleRows as TeamRow[];
  const phone = !!phoneMedia?.matches;
  const busy = refreshing > 0;
  const teams = renderedKey && tableStale ? null : rows.length;
  const failed = !busy && (runFailed() || brokenPass === generation);
  if (rankingsRun.value.busy !== busy || rankingsRun.value.teams !== teams || !!rankingsRun.value.failed !== failed) rankingsRun.value = { busy, teams, failed };
  // a phone trades his grid for the cards, or (the Table face) keeps his grid with the cards' heading above it; a
  // desktop keeps the grid and only borrows the host for the empty state his grid lacks (no team matches, or nothing
  // set up at My account)
  const table = phone && rankingsPhoneFace.value === "table";
  const wanted = cardsClaims > 0 && (phone || !rows.length);
  const body = wanted && !renderedKey ? app.querySelector<HTMLElement>(".tcbody") : null;
  root.classList.toggle("wt-cards", phone && !table && !!body);
  root.classList.toggle("wt-cards-table", table && !!body);
  root.classList.toggle("wt-cards-empty", !phone && !!body);
  if (!wanted) {
    if (rankingsCards.value) rankingsCards.value = null;
    cardsMemo = null;
    cardsEl?.remove();
    return;
  }
  if (!body) return; // a detail page, or his table not drawn yet: the list keeps its state for the way back
  const host = cardsHost();
  // the Table face reads the heading above his grid (his own "N teams" line is hidden: the heading counts); over the
  // cards his grid is clipped to nothing, so the host's place there does not matter
  const grid = table ? body.querySelector<HTMLElement>(":scope > .tcwrap") : null;
  const fresh = host.parentElement !== body;
  if (fresh || (grid && host.nextElementSibling !== grid)) {
    if (grid) body.insertBefore(host, grid);
    else body.appendChild(host);
  }
  if (fresh) {
    if (cardScroll && cardScroll.listId === listId) {
      const main = app.querySelector<HTMLElement>("main");
      if (main) main.scrollTop = cardScroll.top;
    }
    cardScroll = null;
  }
  const mode: TeamMode = mods.table.teamMode === "dps" ? "dps" : "dpr";
  const runs = M.results.size as number;
  const mine = M.filters.cost === "mine";
  const loading = refreshing > 0;
  // his pinned rows (`pinnedRows`, hash `pin=`) stand above the rest, as in his table
  const pinSet = M.pinnedRows as Set<string> | undefined;
  const pins = pinSet?.size ? [...pinSet].join(",") : "";
  const m = cardsMemo;
  if (m && m.rows === rows && m.mode === mode && m.runs === runs && m.pinned === pinnedTeam && m.pins === pins && m.mine === mine
    && m.phone === phone && m.loading === loading) return;
  cardsMemo = { rows, mode, runs, pinned: pinnedTeam, pins, mine, phone, loading };
  const list = passOf.get(rows) ?? rows;
  if (list !== listRows) {
    listRows = list;
    listId++;
  }
  const ordered = tableOrder(rows, (k) => M.results.get(k) as RunRowLike | undefined, mode, (k) => !!pinSet?.has(k));
  const scale = tableScale();
  rankingsCards.value = { cards: teamCards(ordered, scale, mode, rankShown), mode, pinned: scale.pinned, listId, mine, phone, loading };
}

/** A card opens its team's detail page — the same navigation as his "view rotation" link. */
export function openRankingsTeam(key: string): void {
  if (!mods || !router) return;
  cardScroll = { listId, top: app.querySelector<HTMLElement>("main")?.scrollTop ?? 0 };
  void goToDetail(key);
}
/** DPR / DPS from the cards: his own switch, clicked. Since 87afee7 it is the Settings box's two-part switch (`.seg`
 *  `[data-mode]`, his document listener in table.ts; `teamMode` in options.ts); before it, the grid's DPR heading. */
export function setRankingsTeamMode(mode: TeamMode): void {
  if (!mods || (mods.table.teamMode === "dps" ? "dps" : "dpr") === mode) return;
  app.querySelector<HTMLElement>(`.tcside .seg [data-mode="${mode}"]`)?.click();
}

/* ------------------------------------- Wuthering Tools+ a team's rotation on a phone, as a list (2026-12-07) */
// His team page lists the fight as a grid of eight columns and more (member, action, time, damage, then the gauges
// or the stats): 1,270 px at a phone's text size, and with plus's pinned Member and Action columns wider than the
// screen the damage column could not be brought into view at all (`stickyLogPass` below 768 px, since then capped).
// A phone reads the same rows as a list instead (rotationList.ts, RankingsRotationList.vue): the fight's rotations
// as sections, each stay on field a block under its resonator, one line a press with its damage. As for the cards,
// the controller keeps one host element and puts it back in front of his `.rotation-block` after each of his draws
// (he rewrites `#app` whole; the host and Vue's DOM inside it survive the move), publishes the list
// (`rankingsRotation`), and a class on the root says which face shows: `wt-rotlist` clips his log to nothing,
// `wt-rottable` keeps it under the list's heading (the List / Table switch). Every figure is his report's own.

export interface RotationMember { name: string; appKey: string; color: string }
export interface RotationView {
  key: string;
  list: RotList;
  /** the row's three, in his slot order */
  members: RotationMember[];
  /** this row on /rotation (the cue cards and their play-along timer); null for a team the app cannot open there */
  href: string | null;
}
export const rankingsRotation = shallowRef<RotationView | null>(null);

/** A phone's face for the rotation: the list, or his own grid (it scrolls sideways). This browser's choice. */
export type RotFace = "list" | "table";
const ROT_FACE_KEY = "wt.rankings.rotFace";
function readRotFace(): RotFace {
  try {
    return localStorage.getItem(ROT_FACE_KEY) === "table" ? "table" : "list";
  } catch {
    return "list";
  }
}
export const rankingsRotFace = shallowRef<RotFace>(readRotFace());
export function setRankingsRotFace(face: RotFace): void {
  if (rankingsRotFace.value === face) return;
  rankingsRotFace.value = face;
  try {
    localStorage.setItem(ROT_FACE_KEY, face);
  } catch {
    /* no storage: the face lasts this visit */
  }
  if (root && mods && booted) runPasses();
}
let rotClaims = 0;
let rotEl: HTMLElement | null = null;
/** The element RankingsRotationList.vue teleports into. */
export function rotationHost(): HTMLElement {
  rotEl ??= Object.assign(document.createElement("div"), { className: "wt-rotlist-host" });
  return rotEl;
}
/** RankingsRotationList.vue says it is mounted (or gone): only then does a phone trade his log for the list. */
export function claimRotation(on: boolean): void {
  rotClaims = Math.max(0, rotClaims + (on ? 1 : -1));
  if (root && mods && booted) runPasses();
}
/** the run the published list was built from: his page draws again on every tab press, the list only for a new run */
let rotMemo: { key: string; run: unknown } | null = null;

function rotationPass(): void {
  if (!root || !mods) return;
  const key = renderedKey;
  const block = key && rotClaims > 0 && phoneMedia?.matches ? app.querySelector<HTMLElement>("main .rotation-block") : null;
  const run = block && key ? (mods.model.results.get(key) as RotRunLike | undefined) : undefined;
  if (!block || !key || !run) {
    root.classList.remove("wt-rotlist", "wt-rottable");
    if (rankingsRotation.value) rankingsRotation.value = null;
    rotMemo = null;
    rotEl?.remove();
    return;
  }
  if (!rotMemo || rotMemo.key !== key || rotMemo.run !== run) {
    rotMemo = { key, run };
    let list: RotList | null = null;
    try {
      const report = mods.model.detailFor(run).report as ReportLike;
      const castName = mods.stats.CAST_NAME as Record<string, string> | undefined;
      list = buildRotationList(run, report, { castName: (cast) => castName?.[cast as string] ?? null });
    } catch (err) {
      // his page is on screen with the same report: the list steps aside and his own log shows
      console.warn("Wuthering Tools+ rotation list failed:", err);
    }
    const appKeys = run.members.map((m) => appKeyOf(m.name));
    const locked = isUnreleasedTeam(unreleased, key) || notInApp(appKeys).length > 0;
    const teamKey = key.split("-")[0] ?? key;
    const href = locked ? null : rotationPath({ kind: "team", teamKey, rowKey: key.includes("-") ? key : null, picks: null, ...(appKeys.length === 3 ? { members: appKeys } : {}) });
    rankingsRotation.value = list?.sections.length
      ? { key, list, members: run.members.map((m, i) => ({ name: m.name, appKey: appKeys[i]!, color: m.color })), href }
      : null;
  }
  const shown = !!rankingsRotation.value;
  const face = rankingsRotFace.value;
  root.classList.toggle("wt-rotlist", shown && face === "list");
  root.classList.toggle("wt-rottable", shown && face === "table");
  if (!shown) { rotEl?.remove(); return; }
  const host = rotationHost();
  if (host.nextElementSibling !== block) block.before(host);
}

let passObserver: MutationObserver | null = null;
const OBSERVE: MutationObserverInit = { childList: true, subtree: true };
/** His "N teams" heading reads "N teams so far" while the rows on screen are a pass's rows so far (his heading is a grid:
 *  the words go into his own count's text, not an element of their own). */
const SO_FAR = " so far";
function soFarPass(): void {
  const head = app.querySelector<HTMLElement>("#teamCount");
  const text = head?.firstChild;
  if (!head || !(text instanceof Text)) return;
  const want = !!soFar?.drawn;
  const has = text.data.endsWith(SO_FAR);
  if (want && !has) text.data += SO_FAR;
  else if (!want && has) text.data = text.data.slice(0, -SO_FAR.length);
  head.toggleAttribute("data-test-rankings-sofar", want);
}

/** Riley's page's two lines in this app's words: what a press on a name does, for a finger too, and the way into a team. */
const TABLE_HINT = "Press a name for its filters and comparisons";
function wordsPass(): void {
  const hint = app.querySelector<HTMLElement>("#teamCount > .hint");
  if (hint && hint.textContent !== TABLE_HINT) hint.textContent = TABLE_HINT;
  for (const link of app.querySelectorAll(".tgrid .trow > .gotodetail")) {
    const text = link.firstChild;
    if (text instanceof Text && text.data !== "Rotation") text.data = "Rotation";
  }
}

/** Riley's table answers clicks only: his slot headings, the ranking heading, each row's "view rotation", its share and
 *  its pin are plain divs, so a keyboard never reached them and a screen reader heard no names (rankings-01). Each is
 *  made a focusable button or link with a name; `onTableKey` turns Enter and Space into his own click. Rows drawn as
 *  placeholders (`.tghost`, aria-hidden) are left alone. No `role="tab"` here: see radioTabs.ts. */
/** Whose row a control stands in, the main DPS (Riley's Slot 1, the last) first and each as the row names them: 59 links read
 *  "View rotation". Read once a row: the page makes new ones at every draw. */
const teamNames = new WeakMap<Element, string>();
function teamOf(el: HTMLElement): string {
  const row = el.parentElement!;
  let names = teamNames.get(row);
  if (names === undefined) {
    names = [...row.children].filter((c) => c.classList.contains("name")).map((c) => c.textContent!.trim()).reverse().join(", ");
    teamNames.set(row, names);
  }
  return names;
}
const KEY_TARGETS: [selector: string, role: string, name: ((el: HTMLElement) => string) | null][] = [
  [".tgrid .thead .slothead", "button", null],
  [".tgrid .thead .dprhead", "button", null],
  [".tgrid .thead .huehead", "button", null],
  [".tgrid .trow:not(.thead):not(.tghost) .c.gotodetail", "link", (el) => `Rotation: ${teamOf(el)}`],
  [".tgrid .trow:not(.thead):not(.tghost) .c.baseline[data-team]", "button", (el) => `Measure every team against ${teamOf(el)} (${el.textContent?.trim() ?? ""} of the top)`],
  [".tgrid .trow:not(.thead):not(.tghost) .c.pin", "button", (el) => `${el.classList.contains("on") ? "Unpin" : "Pin"} ${teamOf(el)}`],
];
function keyboardPass(): void {
  for (const [selector, role, name] of KEY_TARGETS) {
    for (const el of app.querySelectorAll<HTMLElement>(selector)) {
      if (el.getAttribute("role") !== role) el.setAttribute("role", role);
      if (el.getAttribute("tabindex") !== "0") el.setAttribute("tabindex", "0");
      el.dataset.wtKey = "";
      const want = name?.(el);
      if (want && el.getAttribute("aria-label") !== want) el.setAttribute("aria-label", want);
    }
  }
  const search = app.querySelector<HTMLInputElement>("#optionSearch");
  if (search && !search.hasAttribute("aria-label")) search.setAttribute("aria-label", "Add resonator or comparison");
}
/** His team Summary's donut is `role="img"` with no name, and its slices carry no member names in the DOM (only their
 *  colour): the name says what the figures are, and the member strip above names each member's share (rankings-03). */
function donutPass(): void {
  const donut = app.querySelector<SVGElement>("svg.donut");
  if (!donut) return;
  const shares = [...donut.querySelectorAll("text.pc")].map((t) => t.textContent?.trim()).filter(Boolean);
  const want = `Share of the team's damage by slice: ${shares.join(", ")}. Each member's share is named under their portrait at the top of the page.`;
  if (donut.getAttribute("aria-label") !== want) donut.setAttribute("aria-label", want);
  // two small slices beside each other print one figure over the other ("1%" and "1%" read "11%"): a slice under 4 %
  // keeps its colour and its place in the name above, not its figure
  for (const t of donut.querySelectorAll<SVGTextElement>("text.pc")) {
    const display = parseInt(t.textContent ?? "") >= 4 ? "" : "none";
    if (t.style.display !== display) t.style.display = display;
  }
}
/** Where a key press on one of his controls left the keyboard. His click re-draws the table (a pin, a slot heading, the
 *  ranking heading) and his render then puts his caret in the search box, so the keyboard lost its place: the next Tab
 *  started from the top of his aside. The pressed control is found again in the new draw by what it is (its slot, its
 *  team) and focused, for a moment after the press only, and only while focus sits on the page or in his empty search.
 *  Any key that is not a press ends that moment at once (`onAnyKey`, which hears every key first), so does the moment's
 *  own 1.5 s. */
let keyRefocus: { sel: string; until: number } | null = null;
function keyLocator(el: HTMLElement): string | null {
  const team = el.closest<HTMLElement>(".trow[data-team]")?.dataset.team;
  const row = team ? `.tgrid .trow[data-team="${CSS.escape(team)}"]` : ".tgrid .thead";
  if (el.matches(".slothead")) return `${row} .slothead[data-slot="${CSS.escape(el.dataset.slot ?? "")}"]`;
  for (const cls of ["dprhead", "huehead", "gotodetail", "baseline", "pin"]) if (el.classList.contains(cls)) return `${row} .c.${cls}`;
  return null;
}
/** The keyboard's place in his table across the draws nobody pressed for (rows arriving while the teams solve, another
 *  Team Cost from the address): the draw re-creates the table, the heading or row control that had focus is gone, and
 *  the next Tab started from the top of the page. Set when the keyboard lands on one of his controls; dropped by the
 *  next key that is not Enter or Space pressed on one of his controls (`isPress`), by a press of the pointer, and when
 *  focus moves anywhere else but his search box (his own draw may put his caret there: that is not the reader moving).
 *  A modifier pressed alone is no key at all here: Shift before a Shift+Tab, a screen reader's Control.
 *
 *  Such a draw gets the focus back by itself only within KEY_RESTORE_MS of the last key the page heard, and only on a
 *  control that is on screen. Later it does not move the focus at all: a screen reader in browse mode reads on with
 *  keys the page never hears, its focus still on the heading it tabbed to, and focusing that heading again at every
 *  draw of a long solve pulled its cursor back to the table each time (the second read of this fix). The place is
 *  kept instead, and the next Tab on a page whose focus a draw took starts from it (`onAnyKey`), if it is still on
 *  screen. Only Tab: Enter and Space on the bare page keep his page's own meaning (his Enter puts the caret in the
 *  search bar), and a key pressed with nothing focused never presses a control. Such a key also drops the place: the
 *  reader has moved on, and a draw a moment after his Enter took the caret out of the search box again (the second
 *  read of the first fix, review-fix F1). */
let keyPlace: string | null = null;
let byKeyboard = false;
let lastKeyAt = -Infinity;
const KEY_RESTORE_MS = 2000;
const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock", "OS", "Fn", "FnLock", "Hyper", "Super", "NumLock", "ScrollLock", "Symbol", "SymbolLock"]);
/** Enter or Space on one of his controls: the press `onTableKey` turns into his click */
const isPress = (e: KeyboardEvent): boolean => (e.key === "Enter" || e.key === " ") && !!(e.target as Element | null)?.matches?.(".skittle-root [data-wt-key]");
const onAnyKey = (e: KeyboardEvent): void => {
  if (e.key === "Escape") escapeTaken = !!document.querySelector(OPEN_ABOVE);
  // neither a use of the table (a screen reader's Control would make the next draw pull its cursor back) nor the
  // reader moving on (the place has to outlive the Shift of a Shift+Tab)
  if (MODIFIER_KEYS.has(e.key)) return;
  byKeyboard = true;
  // The Tab after a draw that kept the focus: the control is focused first, so the browser's own step starts from it.
  // The press is hidden from his ring (a document listener), which lands a Tab pressed with nothing focused on his
  // search bar and stops the browser's step.
  if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey && refocusLost(keyPlace, { fromSearch: false, onScreen: true })) e.stopPropagation();
  lastKeyAt = performance.now();
  // any key but a press ends both memories: the place, and the last press's own moment (`keyRefocus`, which a key
  // whose travel was stopped, this Tab among them, or an Enter beside his controls never reached `onTableKey` to end)
  if (!isPress(e)) {
    keyPlace = null;
    keyRefocus = null;
  }
};
const onTableFocusIn = (e: FocusEvent): void => {
  const target = e.target as HTMLElement | null;
  if (!target || !app) return;
  if (target.matches?.(".skittle-root [data-wt-key]")) { keyPlace = byKeyboard ? keyLocator(target) : null; return; }
  if (target !== app.querySelector("#optionSearch")) keyPlace = null;
};
/** Focuses the control `sel` names in the table as it is drawn now, when a draw has taken the focus: it is nowhere
 *  (the page), or, with `fromSearch`, in his empty search box, where his draw puts the caret after a press. With
 *  `onScreen`, not a control that is scrolled out of view (the reader has moved on). Returns what it focused, null
 *  when the focus did not take (the caller hides a Tab from his page on this answer). */
function refocusLost(sel: string | null, opts: { fromSearch: boolean; onScreen: boolean }): HTMLElement | null {
  if (!sel || !app) return null;
  const active = document.activeElement;
  if (active && active !== document.body) {
    const search = app.querySelector<HTMLInputElement>("#optionSearch");
    if (!opts.fromSearch || active !== search || search.value) return null;
  }
  const el = app.querySelector<HTMLElement>(sel);
  if (!el || el === active) return null;
  if (opts.onScreen) {
    const r = el.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= window.innerHeight) return null;
  }
  el.focus({ preventScroll: true });
  return document.activeElement === el ? el : null;
}
/** After a draw: the pressed control for a moment after its press, else the keyboard's place while its key is fresh. */
function restoreKeyFocus(): void {
  if (keyRefocus && performance.now() > keyRefocus.until) keyRefocus = null;
  if (keyRefocus) refocusLost(keyRefocus.sel, { fromSearch: true, onScreen: false });
  else if (performance.now() - lastKeyAt <= KEY_RESTORE_MS) refocusLost(keyPlace, { fromSearch: true, onScreen: true });
}
function onTableKey(e: KeyboardEvent): void {
  if (MODIFIER_KEYS.has(e.key)) return;
  // `onAnyKey` has ended the moment already for these keys (it hears the Tab that resumes the place and a key
  // `onTabEscape` stops, which never arrive here): kept so this listener stands by itself
  if (e.key !== "Enter" && e.key !== " ") { keyRefocus = null; return; }
  const el = (e.target as Element | null)?.closest?.<HTMLElement>(".skittle-root [data-wt-key]");
  if (!el || e.target !== el) return;
  e.preventDefault();
  const sel = keyLocator(el);
  keyRefocus = sel ? { sel, until: performance.now() + 1500 } : null;
  el.click();
  restoreKeyFocus();
  setTimeout(restoreKeyFocus, 0);
  requestAnimationFrame(() => requestAnimationFrame(restoreKeyFocus));
}
/** a press or a click elsewhere is the player moving on: never pull focus back after it */
const dropKeyRefocus = (): void => { keyRefocus = null; keyPlace = null; byKeyboard = false; };

/** Riley's table opens the Weapon column in all three slots, and one nobody on screen has a value in still takes its
 *  heading's width: 418 px on the plain list, 279 px beside one resonator's weapon compare, which put the damage and the
 *  way into a team off a 1440 px window. A column folds to no width until it has something to say, and then stays open for
 *  that list: folding it again as the row scrolls away would move the table twice. It has: a compare the reader asked for,
 *  or, on a row they can see, a weapon that is not the resonator's usual one, while the page has room for it (`noRoom`).
 *  One rule by position rather than a class on every cell, so scrolling Riley's table costs next to nothing. */
let foldStyle: HTMLStyleElement | null = null;
/** the columns open for `rows`, each by its place among the gear columns: a Personal column that opens or shuts moves no
 *  other one's place there */
let filled: { rows: unknown; asked: Set<number>; seen: Set<number> } | null = null;
/** the list and the page's width no such weapon has room on: none opens there (fitPass) */
let noRoom: { serial: number; wide: number } | null = null;
/** the gear columns open for a weapon alone, by their place in the table */
let unasked = new Set<number>();
/** how many columns the rule was written for. Riley's table with another number of them must not be drawn under it: its cells
 *  fell into the wrong tracks, two teams to a line, Riley's scroll window measured a row 0 px high and drew the whole list */
let ruledColumns = 0;
function dropColumnRule(): void {
  if (foldStyle) foldStyle.textContent = "";
  ruledColumns = 0;
}
/** Whether the reader asked for this cell's column: every gear column but Weapon opens for a compare alone, and a weapon
 *  is compared for its resonator (whole, or at one sequence or rank). */
function askedFor(cell: HTMLElement): boolean {
  if (cell.dataset.kind !== "weapon") return true;
  const f = mods!.model.filters, who = cell.dataset.resonator;
  return f.weapons.includes(who) || f.refines.includes(who) || f.scoped.some((c: { resonator: string }) => c.resonator === who);
}
const tracksOf = (grid: HTMLElement): string[] => grid.style.gridTemplateColumns.split(" ");
function weaponPass(): void {
  const grid = app.querySelector<HTMLElement>(".tgrid");
  if (!grid || !root || renderedKey) return;
  const drawn = [...grid.querySelectorAll(".trow[data-team]")];
  if (!drawn.length) return;
  const rows = mods!.model.visibleRows;
  if (filled?.rows !== rows) filled = { rows, asked: new Set(), seen: new Set() };
  const { asked, seen } = filled!;
  const gear = [...drawn[0]!.children].flatMap((c, i) => (c.matches(".option, .slotcompare") ? [i] : []));
  let view: DOMRect | null = null;
  gear.forEach((at, n) => {
    if (asked.has(n)) return;
    for (const row of drawn) {
      const cell = row.children[at] as HTMLElement | undefined;
      if (!cell?.textContent) continue;
      if (askedFor(cell)) { asked.add(n); return; }
      if (seen.has(n) || noRoom) continue;
      view ??= grid.closest("main")!.getBoundingClientRect();
      const { top, bottom } = cell.getBoundingClientRect();
      if (top < view.bottom && bottom > view.top) seen.add(n);
    }
  });
  const open = (n: number): boolean => asked.has(n) || (!noRoom && seen.has(n));
  unasked = new Set(gear.filter((_, n) => open(n) && !asked.has(n)));
  const empty = gear.filter((_, n) => !open(n));
  root.classList.toggle("wt-noweapons", empty.length === gear.length);
  // Riley's row leaves the rank off a name whose weapon stands in that column: with the column shut, "Lily" was all the row said
  for (const at of empty) {
    for (const row of drawn) {
      const worn = row.children[at]?.textContent?.trim();
      if (!worn) continue;
      let name = at;
      while (name > 0 && !row.children[name]!.classList.contains("name")) name -= 1;
      (row.children[name] as HTMLElement).title = `With ${worn}`;
    }
  }
  let css = empty.length
    ? `.skittle-root:not(.wt-riley-pages):not(.wt-detail) .tgrid .trow>.c:is(${empty.map((i) => `:nth-child(${i + 1})`).join(",")}){width:0;min-width:0;padding-inline:0;overflow:hidden;font-size:0}`
    : "";
  // Riley's Settings box above the table (`.stack`, between a phone and about 1,600 px): the name columns share what is left
  // of the page's width. Riley's fitSide() measures the table with that class off, so it still finds the room beside it
  const tracks = tracksOf(grid);
  const heads = [...(grid.querySelector(".trow.thead")?.children ?? [])];
  if (tracks.length !== heads.length) return; // a table half drawn
  // a phone has the cards in the table's place: the widths move with every list, and each change had Riley's fitSide() lay out
  // the hidden table once more, a second of a slow phone at every press on "My account" / "Riley's tiers"
  const phone = !!phoneMedia?.matches;
  if (!phone) {
    const wide = tracks.map((t, i) => (heads[i]!.classList.contains("slothead") ? nameTrack : t)).join(" ");
    css += `@media (min-width:768px){.skittle-root:not(.wt-riley-pages) .tclayout.stack .tgrid{grid-template-columns:${wide} !important}}`;
  }
  foldStyle ??= document.head.appendChild(Object.assign(document.createElement("style"), { id: "wt-table-columns" }));
  ruledColumns = phone ? 0 : tracks.length;
  if (foldStyle.textContent === css) return;
  foldStyle.textContent = css;
  // Riley's fitSide() measures the table again
  if (!phone) queueMicrotask(() => window.dispatchEvent(new Event("resize")));
}
let drawnMine = false;
/** Riley's table, drawn. Where a filter or a compare gave it other columns than the rule in place was written for, once more
 *  without that rule, from the same place in the list. */
function drawTable(): void {
  const { table, model } = mods!;
  const top: number = app.querySelector(".tgrid") ? (app.querySelector("main")?.scrollTop ?? 0) : (table.tableScrollTop ?? 0);
  // My account opens its Personal columns, a tier has none: known before the draw, so the switch draws once, not twice
  const mine = model.filters.cost === "mine";
  if (drawnMine !== mine) dropColumnRule();
  drawnMine = mine;
  table.renderComparison();
  const grid = app.querySelector<HTMLElement>(".tgrid");
  if (!ruledColumns || !grid || tracksOf(grid).length === ruledColumns) return;
  dropColumnRule();
  table.renderComparison();
  const main = app.querySelector("main");
  if (main && main.scrollTop !== top) main.scrollTop = top;
}

/** The table on a page it is too wide for (tableFit.ts, batch 36): the Personal columns it opened itself shut, the way into
 *  a team becomes its arrow and the names share what is left before the damage. Measured when the page's width, the
 *  columns or the list change, not at every draw: scrolling Riley's table and a solve's landings ask nothing of it. */
const ANY_WIDTH = "minmax(max-content,1fr)";
let nameTrack = ANY_WIDTH;
/** the reader pressed a Slot heading: from then on the Personal columns are theirs, none is shut for them */
let slotsHeld = false;
/** the reader compares someone's gear or sequences: a compare is read by the Personal figure beside it */
const comparing = (): boolean => ["weapons", "echoes", "mainstats", "substats", "sequences", "refines"].some((axis) => (mods!.model.filters[axis] as unknown[] | undefined)?.length);
const onSlotPress = (e: MouseEvent): void => {
  if (!(e.target as Element | null)?.closest?.(".skittle-root .tgrid .slothead")) return;
  slotsHeld = true;
  dropColumnRule(); // Riley's own handler draws the table next, with a column more or less
};
let fitKey = "";
let fitRows: { rows: unknown; serial: number } = { rows: null, serial: 0 };
let folded: { slots: number[]; stood: number } | null = null;
const HEAD_KINDS: [string, HeadKind][] = [[".slothead", "name"], [".dprhead", "total"], [".huehead", "share"], [".pinhead", "pin"]];
const HEAD_WORDS: Record<string, HeadKind> = { Personal: "personal", "": "way" };
const headsOf = (grid: HTMLElement): Head[] => [...(grid.querySelector(".trow.thead")?.children ?? [])].map((el, i) => ({
  ...(unasked.has(i) ? { word: true } : {}),
  kind: HEAD_KINDS.find(([sel]) => el.matches(sel))?.[1] ?? HEAD_WORDS[el.textContent?.trim() ?? ""] ?? "gear",
  width: el.getBoundingClientRect().width,
}));
function giveUp(arrow: boolean, name: number | null, room = 0): void {
  root!.classList.toggle("wt-short-way", arrow);
  if (arrow) root!.style.setProperty("--wt-room", `${room}px`);
  const track = name === null ? ANY_WIDTH : `${name}px`;
  if (nameTrack === track) return;
  nameTrack = track;
  weaponPass(); // writes the columns' rule
}
/** Riley's table drawn once more with other Personal columns; the caret stays in its search if it was there. */
function redrawTable(): true {
  const caret = (document.activeElement as HTMLElement | null)?.id === "optionSearch";
  dropColumnRule();
  mods!.table.renderComparison();
  const search = caret ? root!.querySelector<HTMLInputElement>("#optionSearch") : null;
  if (search && document.activeElement !== search) search.focus({ preventScroll: true });
  return true;
}
/** true: Riley's table was drawn again, and what the passes before this one did to it is to be done again */
function fitPass(): boolean {
  const grid = app.querySelector<HTMLElement>(".tgrid");
  const main = grid?.closest<HTMLElement>("main");
  if (!root || !mods || !grid || !main || renderedKey || phoneMedia?.matches) {
    if (root) giveUp(false, null);
    fitKey = "";
    return false;
  }
  const open = mods.table.personalOpen as boolean[];
  const rows = mods.model.visibleRows;
  if (refreshing === 0 && fitRows.rows !== rows) fitRows = { rows, serial: fitRows.serial + 1 };
  const stacked = !!grid.closest(".tclayout.stack");
  const keyNow = (): string => [main.clientWidth, stacked, open.join(), mods!.table.teamMode, fitRows.serial, foldStyle?.textContent].join("|");
  if (keyNow() === fitKey) return false;
  if (noRoom && (noRoom.serial !== fitRows.serial || noRoom.wide !== main.clientWidth)) {
    noRoom = null;
    weaponPass();
  }
  giveUp(false, null); // measured as it stands with nothing given up
  const { paddingLeft, paddingRight } = getComputedStyle(main);
  const reach = main.clientWidth - parseFloat(paddingLeft), room = reach - parseFloat(paddingRight);
  if (folded && fitsAgain(folded.stood, room)) {
    for (const i of folded.slots) open[i] = true;
    folded = null;
    return redrawTable();
  }
  if (stacked) { // beside Riley's Settings box the table fits: its fitSide() saw to it
    let heads = headsOf(grid);
    if (wordsShut(heads, room)) {
      noRoom = { serial: fitRows.serial, wide: main.clientWidth };
      weaponPass();
      heads = heads.filter((h) => !h.word);
    }
    const fit = fitTable(heads, { room, reach, held: slotsHeld || comparing() });
    if (fit.shut.length) {
      folded = { slots: fit.shut, stood: heads.reduce((a, h) => a + h.width, 0) };
      for (const i of fit.shut) open[i] = false;
      return redrawTable();
    }
    giveUp(fit.arrow, fit.name, room);
  }
  fitKey = keyNow();
  return false;
}
/** The page's width changes with the window's, which Riley's table hears of itself, and when the Ask panel docks beside it
 *  (phone.css § 34), which it does not: the panel's page then cut the table, or Riley's Settings box beside it. */
let fitWatch: ResizeObserver | null = null;
let pageWide = 0, windowWide = 0;
function watchWidth(): void {
  if (typeof ResizeObserver === "undefined" || !root) return;
  fitWatch ??= new ResizeObserver(([entry]) => {
    const wide = Math.round(entry!.contentRect.width), alone = windowWide === window.innerWidth && pageWide > 0;
    if (!wide || wide === pageWide) return;
    pageWide = wide;
    windowWide = window.innerWidth;
    if (alone && mods && booted) requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
  });
  fitWatch.observe(root);
}

function runPasses(): void {
  // off the page every box measures 0 px; the return runs them (mountRankings)
  if (!onScreen) return;
  passObserver?.disconnect();
  try {
    // a table drawn again to fit is dressed again; it fits the second time, the third is a guard
    for (let round = 0; round < 3; round += 1) {
      comparePass();
      wordsPass();
      weaponPass();
      if (!fitPass()) break;
    }
    stickyLogPass();
    cardsPass();
    rotationPass();
    soFarPass();
    keyboardPass();
    donutPass();
    restoreKeyFocus();
  } catch (err) {
    console.warn("Wuthering Tools+ rankings pass failed:", err);
  } finally {
    passObserver?.observe(app, OBSERVE);
  }
}
function observeRenders(): void {
  if (passObserver) return;
  passObserver = new MutationObserver((records) => {
    // the search list redraws on every keystroke, and the cards and a team's rotation list are Vue's own DOM:
    // nothing in any of them is ours to re-dress
    if (records.every((r) => (r.target as Element).id === "searchResults" || !!cardsEl?.contains(r.target) || !!rotEl?.contains(r.target))) return;
    runPasses();
  });
  passObserver.observe(app, OBSERVE);
}

let tableRequested = false;
/** Whether the filters moved under a detail page (a pick menu's switch) since the table's rows were expanded. */
let tableStale = false;
/** the team whose detail is on screen, null while the comparison table is */
let renderedKey: string | null = null;
let routerSyncing = false;

/** Riley's `syncHash` writes every filter into the hash with `history.replaceState`, which vue-router never
 *  sees, so the router's idea of the current URL goes stale. Its next push (opening a rotation) or any nav
 *  link first rewrites the current history entry to that stale URL — and Back came out on a filter-less
 *  page. Bring the router's location up to date after every filter change instead. Only while the page is on
 *  screen: a first solve that ended after the player had left wrote `#tc=mine` into the address of Today. */
async function syncRouter(): Promise<void> {
  if (!onScreen) return;
  keepRoleMark();
  if (!router || router.currentRoute.value.hash === location.hash) return;
  routerSyncing = true;
  try {
    await router.replace({ hash: location.hash });
  } catch {
    /* a cancelled navigation leaves the url as it is */
  } finally {
    routerSyncing = false;
  }
}

/** Riley's table, or a window's new size, came while the page was away: every box measures 0 px there, so its scroll window took
 *  a row for 0 px high and drew only the last forty, and the fit read a page 0 px wide. Nothing is drawn or measured then;
 *  the return draws (`onLocationChange`). */
let owedDraw = false;
const oweDraw = (): void => { owedDraw = true; };

function route(): void {
  if (!onScreen) { owedDraw = true; return; }
  const { routeTeam, hashTeam } = mods!.model;
  const routed: string | null = routeTeam();
  const key = refused(routed) ? null : routed;
  // his routeTeam() reads only a team already solved, and a hidden team never is: ask the hash itself too
  const asked = routed ?? hashTeam();
  if (asked && refused(asked)) rankingsRefusedLink.value = UNRELEASED_LINK_TEXT;
  else if (key && rankingsRefusedLink.value) rankingsRefusedLink.value = null;
  root?.classList.toggle("wt-detail", !!key);
  rankingsTeamOpen.value = !!key;
  if (key) endFirstScreen();
  root?.querySelector(".wt-account-moved")?.remove();
  // his topbar (Back) is team.html's alone since c37c7f4: shown on the team page, hidden over the table
  root?.querySelector<HTMLElement>("#topbar")?.toggleAttribute("hidden", !key);
  // on a phone a team's page scrolls as one page, its root the scroller (skittle-theme.css, 2026-12-01): each team opens
  // at its top, and the list (whose root never scrolls) is not left shifted by where the team page was
  if (root && key !== renderedKey) root.scrollTop = 0;
  renderedKey = key;
  if (key) { openSide(false); parkOverlay(); mods!.detail.renderDetail(key); dropBackdropList(); mountImportControls(key); return; }
  rankingsDetail.value = null;
  owedDraw = false;
  if (!tableRequested || tableStale) { void refresh(); return; }
  drawTable();
}

/** refreshes in flight: while one runs, an empty table means "not solved yet" (the cards' empty state waits) */
let refreshing = 0;
async function refresh(): Promise<void> {
  refreshing++;
  try {
    await refreshRows();
  } finally {
    refreshing--;
    // nothing of his may redraw once the last pass ends, so the passes learn it here
    if (!refreshing && root && mods) runPasses();
  }
}

/** Which refresh / pick pass is the live one: an older pass checks it after every wait and stops (Riley's index.ts). */
let generation = 0;
/** Left with the Unreleased resonators switch on: the pass that was the live one, and whether it was still running */
let awayPass: { gen: number; mid: boolean } | null = null;

async function refreshRows(): Promise<void> {
  const M = mods!.model;
  const { bestKey } = mods!.solver;
  tableRequested = true;
  tableStale = false;
  // a filter change made while one pass is still solving takes over: the old pass's teams still in line are dropped,
  // and it stops at its next step — anything it already solved or ran is kept
  const gen = ++generation;
  const stale = (): boolean => gen !== generation;
  cancelQueued();
  // the switch may have gone off on another page since the last hash read
  dropUnreleasedNow();
  const f = structuredClone(M.filters);
  // rows another pass drew so far belong to other filters: the overlay covers them again until this pass has its own
  if (soFar && soFar.gen !== gen) endSoFar();
  await syncRouter();
  if (stale()) return;
  barReset();
  const partial = soFarPainter(gen, stale, f.cost === "mine");
  // the pass's last draw. A team opened from the rows so far stays as it is: drawing the same page again jumped its
  // scroll to the top (700 px to 0 on a phone) for nothing, and Back draws the table from the visible rows
  const drawRows = (): void => {
    if (!(soFar?.gen === gen && renderedKey && renderedKey === M.routeTeam())) route();
  };
  try {
    const inPlay = (Object.entries(M.TEAMS) as [string, Member[]][]).filter(([key, members]) => M.teamWanted(key, members)); // Riley's teamWanted takes the key since Sept 2026
    // workers come up while the empty table draws, but only if there is something to solve
    if (inPlay.some(([key, members]) => !M.bestPicks.has(bestKey(key, members, f)))) workerPool();
    if (!M.visibleRows.length) route();

    await ensureBestPicks(inPlay, f, stale, { onTeam: partial.onTeam });
    partial.stop();
    if (stale()) return;
    M.saveSolves();
    const rows: TeamRow[] = M.teamRows();
    passOf.set(rows, gen);
    const cached = rows.filter((row) => M.results.has(row.key));
    passOf.set(cached, gen);
    const missing = cached.length !== rows.length;
    if (!missing && cached.length) {
      await overlayNow("Rendering Table...", rows.length);
      if (stale()) return;
      barProgress(rows.length, rows.length);
      settleSoFar();
      M.setVisibleRows(cached);
      drawRows();
    } else if (!missing) {
      settleSoFar();
      M.setVisibleRows([]);
      drawRows();
    }
    await runMissing(rows, stale);
    if (stale()) return;
    if (missing) {
      await overlayNow("Rendering Table…", rows.length);
      if (stale()) return;
      settleSoFar();
      M.setVisibleRows(rows);
      drawRows();
    }
  } catch (err) {
    partial.stop();
    if (stale()) return;
    if (M.discardRestoredSolves()) {
      console.warn("restored solves failed to load; solving the roster here instead", err);
      M.setVisibleRows([]);
      await refreshRows();
      return;
    }
    brokenPass = gen;
    showBootError(err);
  }
  endFirstScreen();
  endSoFar();
  overlayHide();
}

/* ------------------------------------------------- Wuthering Tools+ rows so far (first useful paint) */
// His table waited for every team in play to be solved before it drew a row. At My account nothing is shipped — the
// page solves the roster in its workers (104 teams on David's export, 3-4 s on a desktop, far more on a phone) — so
// the page sat under "Running Calculations…" the whole time. Now the rows solved so far are drawn while the rest are
// solved: once each worker has answered (or shortly after the first answer), then about once a second (soFar.ts). The overlay
// docks into a small box ("Solving teams at your account · 37 of 104", "the list shows the teams solved so far"), the
// phone cards' heading and his "N teams" read "so far", and the figures are his own (`teamRows()` lists only solved
// teams, their runs filed off the solve's scores). A paint is skipped while a detail page is up or the player is in his
// search box; the last pass draws the whole table exactly as before.

export interface SolvingView {
  /** teams solved in this pass, and how many it solves */
  done: number;
  total: number;
  /** solving at My account (else one of Riley's tiers, a compare) */
  mine: boolean;
}
/** While the rows on screen are a pass's rows so far: how far it is (RankingsCards.vue's heading). */
export const rankingsSolving = shallowRef<SolvingView | null>(null);
let soFar: { gen: number; done: number; total: number; mine: boolean; drawn: boolean } | null = null;
/** the pass each `setVisibleRows()` list came from: a list that grows within one pass keeps the cards' place */
const passOf = new WeakMap<object, number>();

function soFarPainter(gen: number, stale: () => boolean, mine: boolean): SoFarScheduler {
  return soFarScheduler({
    stale,
    wave: () => pool.poolSize() || 1,
    paint: (done, total) => paintSoFar(gen, done, total, mine),
    update: (done, total) => {
      if (soFar?.gen !== gen || !soFar.drawn) return;
      soFar.done = done;
      soFar.total = total;
      showSoFar();
    },
  });
}

/** The list was touched, pressed or wheeled while it filled (listened for on the page's root, buildDom). */
let handsOn = false;
const onHands = (): void => { if (soFar?.drawn) handsOn = true; };
/** Draw the rows solved so far; false when it is not the moment (a detail page, the search box in use, nothing yet). */
function paintSoFar(gen: number, done: number, total: number, mine: boolean): boolean {
  // the player left the page mid-solve (unmountRankings detached it): no paint the main thread pays for off-screen; the
  // next landing after a return draws, and the pass's last draw is made either way
  if (!mods || !root || !root.isConnected || renderedKey || tableStale || mods.model.routeTeam()) return false;
  // a finger or a wheel has been on the list since its first rows: they keep their places until the last draw, or a
  // better team solved now would push another card under the press (perf-11). The count goes on
  if (soFar?.gen === gen && soFar.drawn && handsOn) {
    soFar.done = done;
    soFar.total = total;
    showSoFar();
    return true;
  }
  // the player is in his search (with something typed) or another of his aside's controls: the last draw catches up.
  // An empty search box only holds his opening caret (`openingFocus`), which is put back after the draw.
  const active = document.activeElement;
  const search = root.querySelector<HTMLInputElement>(".tcside #optionSearch");
  const caret = !!search && active === search && !search.value;
  if (active && active !== document.body && !caret && root.querySelector(".tcside")?.contains(active)) return false;
  const M = mods.model;
  const rows: TeamRow[] = M.teamRows();
  // a row with no run filed off its solve would need a run here: the pass's own run phase does that
  if (!rows.length || rows.some((row) => !M.results.has(row.key))) return false;
  if (soFar?.gen !== gen) handsOn = false;
  soFar = { gen, done, total, mine, drawn: true };
  passOf.set(rows, gen);
  M.setVisibleRows(rows);
  root.classList.add("wt-sofar");
  endFirstScreen();
  showSoFar();
  // a phone reads the cards, and his grid under them is hidden: the cards alone catch up (his whole table render and
  // its measuring were most of a paint's cost); the pass's last draw renders his table as before
  if (cardsClaims > 0 && phoneMedia?.matches && root.classList.contains("wt-cards")) runPasses();
  else route();
  if (caret) root.querySelector<HTMLInputElement>(".tcside #optionSearch")?.focus({ preventScroll: true });
  return true;
}

/** The docked overlay's line and the cards' heading, from `soFar`. */
function showSoFar(): void {
  if (!soFar) return;
  writeText(overlayStatus, soFar.mine ? "Solving teams at your account" : "Solving teams");
  writeText(overlayCount, `${soFar.done} of ${soFar.total}`);
  rankingsSolving.value = { done: soFar.done, total: soFar.total, mine: soFar.mine };
}

/** The pass is about to draw its whole table: the rows on screen stop being "so far" (the docked box stays up until
 *  the overlay goes, so it never jumps back to the full-screen veil over rows already shown). */
function settleSoFar(): void {
  if (soFar) soFar.drawn = false;
  if (rankingsSolving.value) rankingsSolving.value = null;
}
function endSoFar(): void {
  soFar = null;
  root?.classList.remove("wt-sofar");
  if (rankingsSolving.value) rankingsSolving.value = null;
}

/** A `#team=` load served off its key alone: one traced run, no table build. A team code (Riley's
 *  teamcode.ts) leaving gear to the solver reads back once that one team is solved with its gear
 *  compares shut. */
async function bootDetail(): Promise<boolean> {
  const { hashTeam, results, rowFromKey, tagTeam, gearShut, tagFilters } = mods!.model;
  let key: string | null = hashTeam();
  if (refused(key) || refused(key && tagTeam(key))) {
    rankingsRefusedLink.value = UNRELEASED_LINK_TEXT;
    return false;
  }
  const pending = key && !rowFromKey(key) ? tagTeam(key) : null;
  if (pending) {
    overlayPhase("Solving Team…", true);
    await paint();
    // a code carrying its own Matrix flag is solved with every Matrix on (his team.ts)
    await solveQuiet(pending, gearShut(tagFilters(key!)));
    key = hashTeam();
    // the switch turned off (or the page left) while it solved
    if (refused(key)) {
      overlayHide();
      rankingsRefusedLink.value = UNRELEASED_LINK_TEXT;
      return false;
    }
    if (key && !rowFromKey(key)) overlayHide();
  }
  if (!key || results.has(key)) return false;
  const row = rowFromKey(key);
  if (!row) return false;
  overlayPhase("Running Rotation…", true);
  await paint();
  // his team.ts since c37c7f4: a fight that throws still opens, on its log as far as it got
  results.set(key, mods!.teamrun.runTeamTraced(row.teamKey, row.members, row.combo));
  // a detail page opened straight from a link is a detail page too (no phone toolbar, no cards)
  root?.classList.add("wt-detail");
  rankingsTeamOpen.value = true;
  endFirstScreen();
  root?.querySelector<HTMLElement>("#topbar")?.removeAttribute("hidden");
  if (root && key !== renderedKey) root.scrollTop = 0;
  renderedKey = key;
  parkOverlay();
  mods!.detail.renderDetail(key);
  dropBackdropList();
  mountImportControls(key);
  overlayHide();
  return true;
}

/** A detail pick (Riley's pickmenu.ts): solve the one team under each try's filters in turn, open the
 *  first row one names, and let the table catch up when next shown. `undo` puts the filters back if none. */
async function switchTo(teamKey: string, attempts: { setUp: () => boolean; choose: (rows: TeamRow[]) => TeamRow | null }[], undo: () => void, left: () => boolean = () => !onScreen): Promise<void> {
  const M = mods!.model;
  tableStale = true;
  const gen = ++generation;
  // the page left while the team solves: it is not opened over the page the reader went to
  const stale = (): boolean => gen !== generation || left();
  cancelQueued();
  if (soFar) endSoFar();
  barReset();
  try {
    for (const attempt of attempts) {
      if (!attempt.setUp()) continue;
      await ensureBestPicks([[teamKey, M.TEAMS[teamKey] as Member[]]], structuredClone(M.filters), stale);
      if (stale()) return;
      M.saveSolves();
      const row = attempt.choose(M.solvedRows(teamKey));
      if (!row) continue;
      // a teammate re-picked past the guess the pick was costed on can still trip a filter
      M.admitBuild(row.members, row.combo);
      await overlayNow("Running Rotation…", 1);
      if (stale()) return;
      await reopenDetail(row.key);
      overlayHide();
      return;
    }
  } catch (err) {
    if (!stale()) showBootError(err);
    return;
  }
  undo();
  overlayHide();
}

/** One team solved under `f` with no overlay and no redraw — his loading.ts `solveQuiet` (pick menus' Compare figures,
 *  a team code's gear read back). */
const solveQuiet = (teamKey: string, f: any): Promise<void> => mods!.loading.solveQuiet(teamKey, f);

/** The tier or the substats picked in the bar while a team is open. A team's page reads its team off `t=`, gear and
 *  substats included, so the pick changed the bar and not one figure: "Standard" stood over a team on the player's own
 *  echoes. The three are solved again at the pick, `hash` being the table's address under it, and Back finds the table on
 *  the same pick. False where no team is open. */
export async function openTeamAt(hash: string): Promise<boolean> {
  const teamKey = renderedKey && (mods?.model.results.get(renderedKey) as { teamKey?: string } | undefined)?.teamKey;
  if (!mods || !router || !onScreen || !teamKey) return false;
  // a link pressed while the team solves: its page may still be loading, and opening the team now would call it off
  let leaving = false;
  const unhook = router.beforeEach((to) => { leaving ||= to.path !== "/rankings"; });
  try {
    routerSyncing = true;
    try {
      await router.replace({ hash, state: { [ROLES_READ]: 1 } });
    } finally {
      routerSyncing = false;
    }
    if (leaving) return true;
    applyHashSettled();
    await switchTo(teamKey, [{ setUp: () => true, choose: (rows) => rows[0] ?? null }], () => void refresh(), () => leaving || !onScreen);
  } finally {
    unhook();
  }
  return true;
}

/** Riley's `reopenDetail()` through vue-router: the entry under the detail page becomes the table on
 *  the new filters, so Back lands on a table that can show the new row, and the new row goes on top. */
async function reopenDetail(key: string): Promise<void> {
  mods!.model.syncHash(null);
  await syncRouter();
  await goToDetail(key);
}

/** Navigate to a team's detail page through vue-router (a real history entry, its state kept). */
async function goToDetail(teamKey: string): Promise<void> {
  const fromList = !renderedKey, byKey = byKeyboard && performance.now() - lastKeyAt < 1000;
  await syncRouter();
  // his team page's address (`./team#…&t=<team code>`, model.ts `pageUrl`) as a state of /rankings: the same hash
  const url: string = mods!.model.pageUrl(teamKey);
  detailPushed = true;
  // the team's entry carries the table's hash, already read in his roles: marked, or a sub whose build is the bare name
  // (S0R0 all: `r=Phrolova`) would be read there as an old link's main DPS (translateLegacyLink)
  await router!.push({ hash: url.slice(url.indexOf("#")), state: { [ROLES_READ]: 1 } });
  route();
  if (fromList && byKey) focusTeam();
}
/** A team opened from the list by a key: the row that had the focus is gone, and the next Tab went past the team's own
 *  tools to Riley's gear tabs. The three members' strip takes it, named after them and the page: the tools are what follows.
 *  A finger or a mouse leaves the focus where it is. */
function focusTeam(): void {
  const strip = stripHost(), team = rankingsDetail.value;
  if (!team || !strip.isConnected) return;
  strip.setAttribute("role", "group");
  nameStrip();
  strip.tabIndex = -1;
  strip.focus({ preventScroll: true });
}
/** The strip stays for as long as the tab lives: opened by a mouse, or switched by a pick menu, the next team had the
 *  first one's names. */
function nameStrip(): void {
  stripHost().setAttribute("aria-label", `${rankingsDetail.value!.members.map((m) => m.name).join(", ")}: Team rankings`);
}

function goBack(): void {
  if (detailPushed) { detailPushed = false; router!.back(); return; }
  const p = mods!.model.hashParams() as URLSearchParams;
  p.delete("team");
  p.delete("t");
  const hash = p.toString();
  void router!.replace({ hash: hash ? `#${hash}` : "" }).then(() => route());
}

/** His `applyHash()`, an old link's roles read first (roleLinks.ts). Since his 1cf521c a resonator chip is the bare
 *  resonator in one role ("Cartethyia (main)"), whatever the tier: a tier picked in the account bar leaves every chip as
 *  the player set it, and an older link's tag that names a build is read by him as its chip plus a cost chip where the
 *  build is not the cost's own (`splitTag`). Nothing of plus's level settling is left to do. True where the filters
 *  changed. */
function applyHashSettled(): boolean {
  const M = mods!.model;
  // a link written before his 87afee7 roles (`r=Cartethyia`, `x=Lily`), read in his roles first (roleLinks.ts)
  translateLegacyLink();
  // an older link's Main DPS build that is the tier's own, as the bare chip his reader would mistake (ownBuildLinks.ts)
  // and a team or a pinned row on a loadout his list has since changed for that team, as the team stands now (teamCode.ts)
  const own = ownBuildHash(M, mods!.solver, currentTeamHash(location.hash, teamLoadouts()), costOfCode);
  if (own !== location.hash) history.replaceState(history.state, "", `${location.pathname}${location.search}${own}`);
  const changed: boolean = M.applyHash();
  // a team page reads its team off `t=`, whatever the filters say
  if (M.hashTeam()) return changed;
  return dropUnreleasedNow() || changed;
}
/** Every team of his list as its members' loadout ids, slot order (what a team code names). */
const teamLoadouts = (): number[][] =>
  (Object.values(mods!.model.TEAMS) as Array<Array<{ loadout: { id: number } }>>).map((ms) => ms.map((m) => m.loadout.id));
/** Whether an old link's `r=` token reads as the main DPS role at the Team Cost code `cost` (`tc=`): a bare resonator
 *  name (his compact form, "ElectroRover") that leads some team of his list there; or a build ("CartethyiaS6R5", what
 *  production's page wrote into every address and saved view at load) of a resonator who leads there and is fielded as
 *  a sub in no team there. His own `r=` writes builds for a teammate, so a build of a resonator his list fields as a sub
 *  stays `r=` (`#r=PhrolovaR1` is ambiguous: the one case left); a build no team fields as a sub is a filter his page
 *  would drop on read (`#r=CartethyiaS6R5&tc=s6r5` listed every team), so it can only be an old link. */
function leadsAt(token: string, cost: string): boolean {
  if (ledWithAt(token, [], cost) > 0) return true;
  const owner = ownerOfBuild(token);
  return !!owner && ledWithAt(owner, [], cost) > 0 && ledWithAt(owner, [], cost, false) === 0;
}
/** The bare compact name a compact build token starts with ("CartethyiaS6R5" → "Cartethyia"), null for a bare name or
 *  an unknown one. */
function ownerOfBuild(token: string): string | null {
  let best: string | null = null;
  for (const c of (mods!.model.RESONATOR_NAME_BY_COMPACT as Map<string, string>).keys()) {
    if (token.startsWith(c) && /^[SR]\d/.test(token.slice(c.length)) && (!best || c.length > best.length)) best = c;
  }
  return best;
}
/** How many teams of his list at Team Cost code `cost` the bare name `token` leads (`mainDps` false: is fielded in as a sub) with every one of `others` (bare
 *  names too) fielded beside them; 0 for a build or an unknown name. */
function ledWithAt(token: string, others: string[], cost: string, mainDps = true): number {
  const M = mods!.model, S = mods!.solver;
  const byCompact = M.RESONATOR_NAME_BY_COMPACT as Map<string, string>;
  const name = byCompact.get(token);
  if (!name) return 0;
  const beside = others.map((o) => byCompact.get(o) ?? o);
  const full = Object.keys(COST_CODE).find((c) => COST_CODE[c] === cost) ?? (cost === "mine" ? "mine" : "s0r1");
  const f = { ...M.filters, cost: full };
  return (Object.values(M.TEAMS) as Array<Array<{ name: string; mainDps: boolean }>>).filter((ms) =>
    ms.some((m) => m.name === name && m.mainDps === mainDps) && beside.every((b) => ms.some((m) => m.name === b))
    && (full === "mine" || ms.every((m) => S.hasBuild(m, f)))).length;
}

/** An old link's `r=` / `x=` in his roles (roleLinks.ts), written over the current entry before his `applyHash()`
 *  reads it: a pasted address, a bookmark, a saved view, a plus link that offers a resonator with no role. */
function translateLegacyLink(): void {
  // an entry this page has read once is in his roles from then on: every later write to it is his `syncHash()`'s, which
  // drops plus's `rl=1` and, where a sub's build is the bare name (S0R0 all: `r=Phrolova`), leaves a sub that the rule
  // would read as the main DPS on a reload or Back. The mark lives in the entry's history state, which a reload and Back
  // keep and a pasted, bookmarked or newly pushed address never has, so a genuinely old link is still translated
  const state = history.state as Record<string, unknown> | null;
  if (state?.[ROLES_READ]) return;
  const next = legacyRoleHash(location.hash, leadsAt, ledWithAt);
  const moved = next !== location.hash;
  history.replaceState({ ...(state ?? {}), [ROLES_READ]: 1 }, "", `${location.pathname}${location.search}${next}`);
  if (moved) void syncRouter();
}
/** A `tc=` code as his full Team Cost, his default where there is none. */
const costOfCode = (code: string | null): string =>
  code === "mine" ? "mine" : Object.keys(COST_CODE).find((c) => COST_CODE[c] === (code ?? "")) ?? "s0r1";
/** Since his 1cf521c his `syncHash()` writes a With (sub) chip bare on every tier (`#r=Phrolova&tc=s6r5ms2`, was
 *  `r=PhrolovaS2R1`), and drops plus's `rl=1`: copied, saved or bookmarked, that address is an old link to
 *  translateLegacyLink(), which reads a bare `r=` name who leads somewhere as the main DPS (39 led teams in place of
 *  the 16 Phrolova joins). The mark goes back on the address (roleLinks.ts `markRoles`) whenever it holds an `r=` and
 *  no role parameter of his, so the address on screen opens what it shows. */
function keepRoleMark(): void {
  if (!location.hash) return;
  const before = new URLSearchParams(location.hash.slice(1));
  const marked = markRoles(before);
  if (marked.toString() === before.toString()) return;
  const next = `#${marked.toString().replace(/%2C/g, ",")}`;
  history.replaceState(history.state, "", `${location.pathname}${location.search}${next}`);
}
/** The history-state key marking an entry whose address this page has already read in Riley's roles. */
const ROLES_READ = "wtRolesRead";
/** The entry on screen is one this page has read before: a reload, or Back to it. */
export const openedBefore = (): boolean => !!(history.state as Record<string, unknown> | null)?.[ROLES_READ];

/** The same translation for a stored hash (a saved view), once the engine is loaded; the hash as given before. */
export function legacyRoleHashNow(hash: string): string {
  return mods ? legacyRoleHash(currentTeamHash(hash, teamLoadouts()), leadsAt, ledWithAt) : hash;
}

/** What the table may not ask for while the Unreleased resonators switch is off, dropped, and the hash written back at
 *  once where something went (a hash still naming it would read as a change on every later visit). Leaves a team
 *  page's address alone. True where a filter moved. */
function dropUnreleasedNow(): boolean {
  const M = mods!.model;
  if (M.hashTeam()) return false;
  if (!dropUnreleasedAsks()) return false;
  M.syncHash();
  return true;
}

/** While the switch is off nothing on the table may ask for an unreleased resonator: a chip of theirs (a typed or
 *  shared link; his page keeps a chip for anyone his list does not field), a hidden build of theirs (`xb=`), and two
 *  more: a pinned row (listed "whatever every other filter says", and built straight off its key, which a hidden team still answers to) and a compare opened for
 *  such a resonator ("Anna Sequences": a chip in his bar, and a filter state no shipped solve file carries). Both
 *  arrive with the switch turned off, and with a typed or shared link. True where something went. */
function dropUnreleasedAsks(): boolean {
  if (unreleasedLive() || !unreleased.size) return false;
  const M = mods!.model;
  let dropped = false;
  for (const key of [...(M.pinnedRows as Set<string>)]) {
    if (isUnreleasedTeam(unreleased, key)) { M.pinnedRows.delete(key); dropped = true; }
  }
  const names = new Set(rankingsUnreleasedNames.value);
  for (const axis of mods!.solver.AXES as string[]) {
    const open = M.filters[axis] as string[];
    if (open.some((name) => names.has(name))) { M.filters[axis] = open.filter((name) => !names.has(name)); dropped = true; }
  }
  // a chip of theirs (his 1cf521c: the bare resonator in a role), shown or hidden, and a hidden build of theirs
  for (const tag of [...(M.resonatorFilters as Map<string, string>).keys()]) {
    if (names.has(M.tagOwner(tag))) { M.resonatorFilters.delete(tag); dropped = true; }
  }
  for (const key of [...(M.buildFilters as Map<string, string>).keys()]) {
    if (names.has(key.split("~")[0]!)) { M.buildFilters.delete(key); dropped = true; }
  }
  const scoped = M.filters.scoped as Array<{ resonator: string }>;
  if (scoped.some((s) => names.has(s.resonator))) { M.filters.scoped = scoped.filter((s) => !names.has(s.resonator)); dropped = true; }
  return dropped;
}

/** Since c37c7f4 his `renderComparison()` moves `#loading` into the table's search row, inside `#app`; his team page
 *  then rewrites `#app` and the overlay went with it: Back to a table still solving had no progress box, and every later
 *  pass drew its progress nowhere. Put back in the root (where buildDom() made it) before a team page draws; his next
 *  table draw moves it to the search row again. An error on screen stays where his showError() put it. */
function parkOverlay(): void {
  if (!root || overlay.parentElement === root || overlay.parentElement === document.body) return;
  root.appendChild(overlay);
}

/** His `previewBackdrop()` keeps each team page's art for his team.html head script (`wuwa.backdrops`, "" here: the app
 *  ships no banners and has no such script). Nothing reads it in the app, so it is not left behind. */
function dropBackdropList(): void {
  try { localStorage.removeItem("wuwa.backdrops"); } catch { /* no storage */ }
}

/** His solve store (`wuwa.solves.v1`) saves every solve in memory and restores what fits, and nothing ever leaves it: a
 *  My account solve is keyed `<team>|mine.<account key>|…`, so each change of the account (a weapon, a sequence) added
 *  another ~170 KB on David's account (99 teams) and kept the old ones, until the save went over quota and silently
 *  saved nothing more. Solves and picks under another account's key are dropped from memory here (after his
 *  `loadSolves()` and on an account change), so his next `saveSolves()` writes only the current account's. Riley's own
 *  tiers (`s0r1`, `s6r5`, …) are never touched. */
export function pruneOtherAccounts(): number {
  if (!mods) return 0;
  const M = mods.model;
  const mine = `mine.${account?.key ?? ""}`;
  let dropped = 0;
  for (const map of [M.bestPicks, M.picksCache] as Map<string, unknown>[]) {
    for (const key of [...map.keys()]) {
      const cost = key.split("|")[1] ?? "";
      if (cost.startsWith("mine.") && cost !== mine) { map.delete(key); dropped++; }
    }
  }
  return dropped;
}

/** The teams solved so far, kept when the page goes while the rest still solve: they were saved at the end of the pass
 *  alone, so a reload in the middle began again at the first team. A phone may drop a hidden page without another word,
 *  hence at `visibilitychange` too. Riley's `saveSolves()` does nothing where nothing new was solved. */
function keepSolved(e: Event): void {
  if (e.type !== "pagehide" && !document.hidden) return;
  // the account was deleted in another tab, which is why this one reloads: nothing of it is written back
  if (deleteStamp() !== deletedBefore) return;
  mods?.model.saveSolves();
}
let deletedBefore: string | null = null;
function deleteStamp(): string | null {
  try {
    return localStorage.getItem(ACCOUNT_DELETED_KEY);
  } catch {
    return null;
  }
}

/** What the team page says when the build on it is not the one the reader left (reopenAtAccount). */
export const ACCOUNT_MOVED_TEXT = "Your account changed: this is the team as you have it now.";

/**
 * Back on a team page after the account changed on another page (a sequence, a weapon, the echoes of "My builds"): the
 * same three resonators, solved again at the account as it is now. The address names the build they had; that build is
 * no row of the new account, so the page showed the old one for a quarter of a second and then closed itself onto the
 * table. Only at My account: a tier's team is the same whatever the account holds. False where there is no such team
 * (the caller reads the address as usual); the table behind catches up when Back shows it (`tableStale`).
 */
let reopening = false;
async function reopenAtAccount(): Promise<boolean> {
  reopening = true;
  try {
    return await solveAgain();
  } finally {
    reopening = false;
  }
}
async function solveAgain(): Promise<boolean> {
  const M = mods!.model;
  applyHashSettled();
  const p = M.hashParams() as URLSearchParams;
  const tag = p.get("t") ?? p.get("team");
  if (!tag || M.filters.cost !== "mine" || !account?.entries) return false;
  const teamKey: string = M.tagTeam(tag) ?? tag.split("-")[0] ?? "";
  const members = M.TEAMS[teamKey] as Member[] | undefined;
  if (!members || refused(teamKey)) return false;
  const gen = ++generation;
  const here = location.hash;
  const gone = (): boolean => gen !== generation || !onScreen || location.hash !== here;
  cancelQueued();
  if (soFar) endSoFar();
  overlayPhase("Solving Team…", true);
  await paint();
  await ensureBestPicks([[teamKey, members]], structuredClone(M.filters), gone);
  // another page or a filter since: that one has its own pass. The address alone moved: the caller reads it
  if (gone()) {
    if (gen !== generation || !onScreen) return true;
    overlayHide();
    return false;
  }
  M.saveSolves();
  const rows: TeamRow[] = M.solvedRows(teamKey);
  const was: string | null = M.hashTeam();
  const row = rows.find((r) => r.key === was) ?? rows[0];
  if (!row) { overlayHide(); return false; }
  const same = row.key === was;
  if (!M.results.has(row.key)) M.results.set(row.key, mods!.teamrun.runTeamTraced(row.teamKey, row.members, row.combo));
  if (!same) {
    const url: string = M.pageUrl(row.key);
    routerSyncing = true;
    try {
      await router!.replace({ hash: url.slice(url.indexOf("#")), state: { [ROLES_READ]: 1 } });
    } finally {
      routerSyncing = false;
    }
    if (gen !== generation || !onScreen) return true;
  }
  route();
  if (!same) sayAccountMoved();
  overlayHide();
  return true;
}
function sayAccountMoved(): void {
  const topbar = root?.querySelector<HTMLElement>("#topbar");
  if (!topbar) return;
  const p = Object.assign(document.createElement("p"), { className: "wt-account-moved", textContent: ACCOUNT_MOVED_TEXT });
  p.setAttribute("role", "status");
  p.setAttribute("data-test-rankings-account-moved", "");
  topbar.appendChild(p);
}

/** The location changed under us (browser back/forward, a nav click): re-read the hash. */
export function onLocationChange(): void {
  if (!mods || !booted || routerSyncing) return;
  const M = mods.model;
  if (applyHashSettled()) { void refresh(); return; }
  const key = M.hashTeam();
  if (key && !M.results.has(key) && (M.rowFromKey(key) || M.tagTeam(key))) {
    // a code that still names no row once its team is solved comes back off the URL, and one that
    // opens is written back as it reads (Riley's hashchange)
    void bootDetail().then(async (shown) => {
      if (!onScreen) return;
      M.syncHash();
      await syncRouter();
      if (!shown) route();
    });
    return;
  }
  // the location moved without changing what is on screen (a stale table on screen still has to catch up; a detail page's
  // does when Back shows it)
  if (tableRequested && M.routeTeam() === renderedKey && (renderedKey || !(tableStale || owedDraw))) return;
  route();
}

async function boot(): Promise<void> {
  const M = mods!.model;
  // his tableactions.ts takes a redraw beside the refresh since c37c7f4 (a menu that changes no solve redraws only)
  mods!.table.onRefresh(refresh, () => route());
  mods!.pickmenu.onSwitch(switchTo);
  mods!.pickmenu.onSolve(solveQuiet);
  applyHashSettled();
  await M.loadSolves();
  pruneOtherAccounts();
  // wired before the first pass, not after it as in his index.ts: the rows solved so far are on screen while that
  // pass solves (paintSoFar), so "view rotation" must open a team and the detail's Back link must go back — unwired,
  // the link's "#" emptied the hash and Back landed on his S0R1 tier mid-solve
  mods!.panels.wireSourcePanels(app);
  root!.addEventListener("click", (e) => {
    const el = (e.target as Element).closest<HTMLElement>(".gotodetail");
    if (el?.dataset.team) void goToDetail(el.dataset.team);
  });
  backLink.addEventListener("click", (e) => { e.preventDefault(); goBack(); });
  const detail = await bootDetail().catch((err: unknown) => {
    if (!M.discardRestoredSolves()) throw err;
    console.warn("restored solves failed to load; solving the roster here instead", err);
    return false;
  });
  if (!detail) await refresh();
  // left before this first pass was over: the address belongs to another page now, or to the team being solved again
  // (reopenAtAccount), whose code names no row yet, so writing it here took the team off the address
  if (onScreen && !reopening) {
    M.syncHash();
    await syncRouter();
  }
  const idle = (globalThis as any).requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 500));
  idle(() => { workerPool(); });
}

/** His loading.ts `showError` (the overlay's error box); before his modules load, the same box by hand. */
function showBootError(err: unknown): void {
  rankingsRun.value = { busy: false, teams: null, failed: true };
  endFirstScreen();
  offerClose(overlay, !!mods && (mods.model.visibleRows as TeamRow[]).length > 0);
  if (mods) { mods.loading.showError(err); return; }
  console.error(err);
  const box = overlay.querySelector<HTMLElement>(".loading-error");
  if (box) {
    box.hidden = false;
    box.textContent = err instanceof Error ? err.stack ?? err.message : String(err);
    overlay.hidden = false;
  }
}

/** Mount into `host`. The skittle DOM is created once and re-attached on later visits, because
 *  Riley's page modules cache `#app`/`#topbar` when they are first imported. */
let fetchPatched = false;
/** His banner and animated-art lists emptied (batch 9's decision, his f63d70a's animated sets): with both empty his
 *  `bannerUrl()` and `backdropArt()` name no file, so neither a team page nor a pressed team link (his `watchTeamLinks`,
 *  which roster.ts registers for the Tier list and Roster value too: `stashBackdrop` starts `new Image().src = art`)
 *  fetches art the app does not copy. Run by every page that loads his modules, before the first press: whichever page
 *  is opened first. */
export function noBackdropArt(banners: { BANNER_ART: Set<unknown>; ANIMATED_ART?: Set<unknown> }): void {
  banners.BANNER_ART.clear();
  banners.ANIMATED_ART?.clear();
}

const DEV_PROBES = ["/__livereload", "/__solvestamp"];
/** Riley's `loadSolves()` probes his dev server (`/__livereload` before c37c7f4, `/__solvestamp` since: the build's
 *  stamp as JSON) and, on a 200, skips the shipped solves. Vite dev and Vercel's SPA rewrite both answer every path
 *  with index.html, so the probe must be answered with a 404 here: on `/__solvestamp` his `live.json()` threw on the
 *  HTML, his store never got a build stamp, the shipped index was not read at boot and `saveSolves()` saved nothing
 *  (a My account solve was solved again on every visit). Scoped to those two URLs. */
export function patchFetch(): void {
  if (fetchPatched) return;
  fetchPatched = true;
  const real = globalThis.fetch.bind(globalThis);
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (DEV_PROBES.some((probe) => url === probe || url.endsWith(probe))) return Promise.resolve(new Response(null, { status: 404 }));
    return real(input, init);
  }) as typeof fetch;
}

/** Wuthering Tools+: a visit that opens on My account with no solve saved for this account (Riley's localStorage
 *  `wuwa.solves.v1`, keyed `…|mine.<account key>|…`) solves its whole roster in the workers. They come up now, while his
 *  page modules load, instead of after them: each worker parses the whole engine graph, which took ~0.75 s before its
 *  first answer on a desktop dev server. A team link (`team=`) or one of his tiers (shipped solves) waits for idle. */
function solvesAhead(): boolean {
  if (pool.poolStarted() || !account?.key) return false;
  const p = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (p.get("tc") !== "mine" || p.has("team") || p.has("t")) return false;
  try {
    // wuwa_calc's solve keys (solve/solver.ts `bestKey`) end on the spread, the standard one's on the members
    const spread = { m: "\\|mine", h: "\\|high" }[p.get("sb") ?? ""] ?? "";
    return !new RegExp(`\\|mine\\.${account.key}\\|[^|"]*${spread}"`).test(localStorage.getItem("wuwa.solves.v1") ?? "");
  } catch {
    return true;
  }
}

/** Lists or hides the teams with an unreleased member on his shared team list, as the switch and the screen say, and
 *  tells his engine who counts as owned. The account bar's roster follows (its chips name whoever the list fields). */
function applyUnreleased(): void {
  if (!mods) return;
  listTeams(mods.model.TEAMS as any, unreleased, unreleasedLive());
  rankingsRoster.value = rosterOf(mods.model.TEAMS);
  applyAccountState();
  // his gear offers are kept per filter state, and the roster under them just changed: asked once for a state the
  // table is not in, the next ask for the table's own state reads the roster again
  const f = mods.model.filters;
  mods.model.offeredGear("echo", { ...f, cost: f.cost === "s0r1" ? "s6r5" : "s0r1" });
}
/** The account bar's "Unreleased resonators" switch. */
export function setRankingsShowUnreleased(on: boolean): void {
  if (on === rankingsShowUnreleased.value) return;
  writeShowUnreleased(on);
  rankingsShowUnreleased.value = on;
  // the line a refused link left says "turn on Unreleased resonators": done
  if (on) rankingsRefusedLink.value = null;
  if (!mods || !onScreen) return;
  applyUnreleased();
  if (!booted || !tableRequested && !renderedKey) return;
  // turned off on such a team's page: back to the table, which then lists without it
  if (!on && renderedKey && isUnreleasedTeam(unreleased, renderedKey)) { tableStale = true; goBack(); return; }
  if (renderedKey) tableStale = true;
  else void refresh();
}

/** Counts the page's starts (the catch below). */
let starts = 0;
export async function mountRankings(host: HTMLElement, r: Router, builds: BuildRolls[] = [], acct: AccountRegistration | null = null): Promise<void> {
  const start = ++starts;
  router = r;
  onScreen = true;
  // before his detail.ts (and its tabs.ts window listener) is first imported
  guardRadioTabs();
  // a finger that scrolls his grids is not a long press on the cell it landed on (scrollGuard.ts)
  guardTouchScroll();
  // the view's watchers (updateMyBuilds, updateAccountState) stop with the page, so a change made on another page lands
  // here: the table on the root is the old account's, and a pass still out would have every answer refused by `file()`
  const movedAway = (acct?.key ?? "") !== (account?.key ?? "") || buildsStamp(builds) !== buildsStamp(myBuilds);
  myBuilds = builds;
  account = acct;
  patchFetch();
  if (!root) {
    root = buildDom();
    for (const type of ["pointerdown", "touchmove", "wheel"]) root.addEventListener(type, onHands, { passive: true });
  }
  host.appendChild(root);
  // in this order: `onTableKey` forgets the row to go back to at any key but a press, and an Escape names one
  document.addEventListener("keydown", onTableKey);
  document.addEventListener("keydown", onKeydown);
  document.addEventListener("pointerdown", dropKeyRefocus, true);
  document.addEventListener("keydown", onAnyKey, true);
  document.addEventListener("keydown", onTabEscape, true);
  document.addEventListener("focusin", onTableFocusIn);
  document.addEventListener("click", onBaselineClick, true);
  document.addEventListener("click", onSlotPress, true);
  phoneMedia ??= matchMedia(PHONE_QUERY);
  phoneMedia.addEventListener("change", onPhoneChange);
  removeEventListener("resize", oweDraw);
  watchWidth();
  observeRenders();
  // for as long as the tab lives: a pass goes on under another page of the app
  deletedBefore = deleteStamp();
  addEventListener("pagehide", keepSolved);
  document.addEventListener("visibilitychange", keepSolved);
  if (solvesAhead()) workerPool();
  if (!booted) rankingsRun.value = { busy: true, teams: 0 };
  try {
    const firstLoad = !mods;
    if (firstLoad) {
      // the visit before this one may have ended in an error; this start has not, so its message goes now. Left until
      // Riley's files had come, the card stood over the grey teams for as long as they took
      root.classList.add("wt-first-load");
      dropErrorMessage(overlay);
    }
    if (!mods) mods = await importForPage(root, async () => mods ?? loadModules());
    adoptLiveOverlay();
    // the box may be the one of Riley's page opened before this: no message of that page's, and Close has a list behind it
    offerClose(overlay, true);
    if (firstLoad) dropErrorMessage(overlay);
    rankingsUnreleasedNames.value = unreleasedNames(mods.model.TEAMS as any, unreleased, (names) => notInApp(names.map(appKeyOf)));
    applyMyBuilds();
    // the switch's teams are listed only while this page is up (unmountRankings hides them): list them again, with the
    // roster and the account his engine hears
    applyUnreleased();
    if (overlayAside) {
      overlayAside = false;
      (await import("@skittle/page/layer")).lift(overlay);
    }
    if (!booted) { booted = boot(); await booted; }
    else {
      // with the switch on, a pass that ran or ended while the page was away listed the teams without the unreleased
      // ones (their teams are hidden for his other pages); a table nobody drew over comes back as it was
      if (movedAway || (unreleasedLive() && awayPass !== null && (awayPass.mid || awayPass.gen !== generation))) tableStale = true;
      awayPass = null;
      if (movedAway && (await reopenAtAccount())) return;
      onLocationChange();
      runPasses(); // what a pass that ended while the page was away changed: the count in the header, the cards
    }
  } catch (err) {
    // left and opened again while the files were on their way: the start that failed is the old one. The new one asks for
    // them again, has its grey teams up, and speaks for itself
    if (!mods && start !== starts) console.error(err);
    else showBootError(err);
  }
}

/** His showError() lifts the loading box onto <body>, a manual popover in the browser's top layer (layer.ts), and
 *  nothing of his takes it down: the box stays up with an error on it, by design, the page usable behind. Left there, it
 *  went with the player to every other page of the app, a 55 % veil with a blur over all of it and no way to close it.
 *  Out of the top layer and back in the page's root while the player is away (hiding it first: a popover moved to a new
 *  parent is closed anyway, this says so); `mountRankings` lifts it again, with his own lift(), when they come back. */
let overlayAside = false;
function setOverlayAside(): void {
  if (!root || overlay?.parentElement !== document.body) return;
  if (overlay.matches(":popover-open")) overlay.hidePopover();
  root.appendChild(overlay);
  overlayAside = true;
}

export function unmountRankings(): void {
  // the switch's effect ends with the page: his Tier list and Roster value read the same team list and account
  const wasLive = unreleasedLive();
  onScreen = false;
  gridWatch?.disconnect();
  awayPass = wasLive ? { gen: generation, mid: refreshing > 0 } : null;
  if (wasLive) applyUnreleased();
  document.removeEventListener("keydown", onKeydown);
  document.removeEventListener("keydown", onTableKey);
  document.removeEventListener("pointerdown", dropKeyRefocus, true);
  keyRefocus = null;
  document.removeEventListener("keydown", onAnyKey, true);
  document.removeEventListener("keydown", onTabEscape, true);
  document.removeEventListener("focusin", onTableFocusIn);
  keyPlace = null;
  // the listeners that keep these two true to the reader are gone with the page: a key on another page is not a key here
  byKeyboard = false;
  lastKeyAt = -Infinity;
  document.removeEventListener("click", onBaselineClick, true);
  document.removeEventListener("click", onSlotPress, true);
  fitWatch?.disconnect();
  pageWide = 0;
  fitKey = "";
  addEventListener("resize", oweDraw);
  phoneMedia?.removeEventListener("change", onPhoneChange);
  openSide(false);
  setOverlayAside();
  if (root) takeOffPage(root);
  dropFloating();
}

/** What his page floats on <body> (page/layer.ts lifts each into the browser's top layer) outlives the route: a hover
 *  panel, the copy menu under a block of the log and the chart's bar label stayed open over the next page of the app,
 *  above everything, after the nav, Back or a link inside a panel. His `clearPops()` lives in dom.ts, which the port
 *  never loaded (`mods.panels.clearPops` was undefined since the first port). Removed here as his own code removes them
 *  (a closed panel is rebuilt from its cell, `showMenu` and `showCopyMenu` make a new one each time); the bar label he
 *  makes once and keeps, so it is hidden his way (`hideBarPop`: `hidden`), never removed or taken out of the layer. */
function dropFloating(): void {
  mods?.panels?.dropPanel?.();
  document.body.querySelectorAll(":scope > :is(.pop, .ctxmenu, .pickbox, .copymenu)").forEach((el) => el.remove());
  document.body.querySelectorAll<HTMLElement>(":scope > .barpop").forEach((el) => { el.hidden = true; });
}
