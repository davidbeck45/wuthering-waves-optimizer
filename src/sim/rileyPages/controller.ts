/**
 * Wuthering Tools+ — hosts Riley31415/wuwa_calc's Tier List (`tierlist.html`, `src/page/tierlist.ts`) and Value page
 * (`value.html`, `src/page/value.ts`) inside the app, at `/tier-list` and `/roster-value`.
 *
 * The pattern is the one `../rankings/controller.ts` uses for his comparison and team pages: his modules straight
 * from the submodule (`@skittle/*`), imported lazily after the DOM they look up at import time exists inside a
 * persistent `.skittle-root`, his stylesheet through the scoped `skittle.css`, his pool as `rileyPool.ts`. Unlike
 * index.ts, tierlist.ts and value.ts export nothing: they wire `#app` and boot when imported. So each page gets its
 * own root (one `#app` each, only one in the document at a time), imported once, and driven afterwards through its
 * own controls (a `change` on his `#cost` select runs his handler: options re-read, solved, redrawn).
 *
 * Three things of his that a single-page app cannot take as they are:
 *  - `addEventListener("hashchange", () => location.reload())` in both boots: on a page of its own a typed-in link is
 *    a page load, in the app it would reload the whole app on every hash change anywhere (/rankings writes its hash
 *    on every filter). The registration is held back while his module evaluates (`withoutHashReload`), and a later
 *    visit with another hash is re-read here (`resync`);
 *  - his `loading.ts` takes `#loading` once, when first imported, by whichever page imports it first. The one
 *    overlay is moved into the page on show and back where it came from on leave (`adoptOverlay`); when these pages
 *    imported it first, /rankings' own box is swapped for it when that page mounts (`watchRankingsOverlay`);
 *  - his links are relative to his pages (`./team#t=…`, `./#…`): a click is routed to /rankings (`onLinkClick`).
 * Map: tierlist.ts boot()/load() and value.ts boot()/load() run as he wrote them; their `change` handlers are what
 * `resync` dispatches to; value.ts reads `wuwa.owned.v1` in `prepare()`, which ownedSet.ts writes first.
 */
import type { Router } from "vue-router";
import { shallowRef } from "vue";
import * as pool from "../rankings/rileyPool";
import { importForPage, takeOffPage } from "../rankings/pageImports";
import { joined, noBackdropArt, patchFetch, updateAccountState, type AccountRegistration } from "../rankings/controller";
import { COST_CODE } from "../kits/kits";
import { rememberTier } from "../rankings/tierMemory";
import { followStorage } from "../storage/followStorage";
import { accountOwnedSet, ownedLine, readTicks, rosterOf, ticksFor, triesOnOpen, type OwnedSource } from "./ownedSet";
import { rankingsTargetOf } from "./links";
import { ERROR_CARD, offerClose } from "../rankings/errorCard";
import { RARITY, appKeyOf } from "../rankings/rileyNames";
import { notInApp } from "../rankings/importFromRankings";
import { dropUnreleasedTeams } from "../rankings/unreleased";
import { parseRoster, type RosterAnswer } from "./rosterAnswer";
import { cardLabel, cardName, parseTierTable, type TierBoardModel } from "./tierBoard";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type RileyPageKind = "tierlist" | "value";
/** His Settings box's Numbers switch as his pages last drew it (options.ts `teamMode`, 87afee7): plus's words around the
 *  Tier list name the figure it shows. Read after each of his redraws. */
export const rileyTeamMode = shallowRef<"dpr" | "dps">("dpr");

/** What the page in front is doing, for the header's state and the first load's card: read off Riley's loading box, whose
 *  own look stays hidden on these pages (rileyPages.css) unless it carries an error. */
export interface RileyRun { state: "working" | "fresh" | "failed"; done: number | null; total: number | null }
export const rileyRun = shallowRef<RileyRun>({ state: "working", done: null, total: null });
/** Why the page in front could not start (its engine or page files did not arrive): the page says so with a way on. It
 *  said "Working out teams" for good. null while it stands. */
export const rileyFailed = shallowRef<unknown>(null);
/** Roster value's answer (rosterAnswer.ts), after each redraw; null before the first table. */
export const rosterAnswer = shallowRef<RosterAnswer | null>(null);
let watchQueued = false;
const queueWatch = (): void => {
  if (watchQueued) return;
  watchQueued = true;
  queueMicrotask(publishRun);
};
function publishRun(): void {
  watchQueued = false;
  const overlay: HTMLElement | undefined = shared?.loading.overlay;
  const page = current ? pages.get(current) : undefined;
  if (!page) return;
  const drawn = !!page.app.querySelector(".tcard, input[data-name]");
  const failed = !!rileyFailed.value || (!!overlay?.querySelector(".loading-error:not([hidden])") && !overlay.hidden);
  const count = /^([\d,]+) \/ ([\d,]+)$/.exec(overlay?.querySelector(".progress-count")?.textContent?.trim() ?? "");
  const n = (t: string | undefined): number | null => (t ? Number(t.replace(/,/g, "")) : null);
  const working = !failed && (!overlay || !overlay.hidden || !drawn);
  const next: RileyRun = { state: failed ? "failed" : working ? "working" : "fresh", done: working ? n(count?.[1]) : null, total: working ? n(count?.[2]) : null };
  const was = rileyRun.value;
  if (was.state !== next.state || was.done !== next.done || was.total !== next.total) rileyRun.value = next;
  if (current === "value") {
    const answer = parseRoster(page.app);
    if (JSON.stringify(answer) !== JSON.stringify(rosterAnswer.value)) rosterAnswer.value = answer;
  }
}

/** Riley's `wuwa.owned.v1` (value.ts OWNED_KEY), and the pulls the player is trying (ownedSet.ts rules 3 and 4). */
export const OWNED_KEY = "wuwa.owned.v1";
export const TRIES_KEY = "wtplus:rosterValue.tries";
/** What plus last wrote into Riley's key, its record until 2026-12-24: read once, with the ticks it goes with. */
export const APPLIED_KEY = "wtplus:rosterValue.applied";

const OVERLAY = `
  <div id="loading">
    <p class="loading-status">
      <span class="status-text">Initializing…</span>
      <span class="progress-count"></span>
    </p>
    <div class="progress-track"><div class="progress-fill"></div></div>
    <p class="wt-sofar-note">The list shows the teams solved so far.</p>
${ERROR_CARD}
  </div>`;

interface Page { root: HTMLElement; app: HTMLElement; booted: boolean }
const pages = new Map<RileyPageKind, Page>();
let shared: { solver: any; model: any; loading: any } | null = null;
let router: Router | null = null;
let current: RileyPageKind | null = null;

function buildRoot(kind: RileyPageKind): Page {
  const root = document.createElement("div");
  root.className = `skittle-root wt-riley-pages wt-riley-${kind}`;
  // his pages' body class: `valuepage` on both, `tierpage` too on the tier list since c37c7f4 (its card grid's rules);
  // the scoped sheet reads them as `.skittle-root .valuepage` / `.skittle-root .tierpage`
  const body = kind === "tierlist" ? "valuepage tierpage" : "valuepage";
  root.innerHTML = `<div class="${body} wt-riley-body"><div id="app"></div></div>`;
  // his handlers sit on `#app` and ours on the root; a `change` going further reaches his table.ts, which listens on the
  // whole document for `#cost` and `#matrixToggle` once /rankings has loaded it and would run a /rankings pass off-screen
  root.addEventListener("change", (e) => e.stopPropagation());
  // ...and since his 87afee7 the same for a click on his Settings box's two-part switches (`.seg [data-mode]`, `.seg
  // [data-matrix]`): table.ts takes them at the document too, and would switch /rankings' Matrix (a pass off-screen) and
  // write /rankings' hash over this page's address. His tierlist.ts handler sits on `#app`, inside: it still runs; tabs.ts'
  // capture listener (a click on the chosen half goes to the other) runs before both
  // His handler (on `#app`, run before this one) has already written the hash with replaceState: the router learns it,
  // as after a Team Cost change (onCostChange), so Back returns to the Matrix and DPR / DPS the reader picked
  root.addEventListener("click", (e) => {
    if (!(e.target as Element | null)?.closest?.(".seg")) return;
    e.stopPropagation();
    publishCost();
    void syncRouter();
  });
  // his "Best Team DPR" / "Neutral Score Gain" headings switch what the figures read on a click, but are divs: each one
  // he draws becomes a button for the keyboard (Enter or Space), focus kept on it across his redraw
  const app = root.querySelector<HTMLElement>("#app")!;
  const asButtons = (): void => {
    for (const h of app.querySelectorAll<HTMLElement>(".modehead:not([tabindex])")) {
      h.tabIndex = 0;
      h.setAttribute("role", "button");
    }
    // the headings of Riley's value table, "Neutral Score Gain" and "Neutral Score Gained", in the words of the answers over it
    const [adds, missed] = app.querySelectorAll<HTMLElement>(".wt-riley-value .modehead");
    if (adds && missed && !adds.dataset.wtHead) {
      const unit = (adds.dataset.wtHead = missed.dataset.wtHead = /DPR/.test(adds.textContent ?? "") ? "DPR" : "score");
      adds.textContent = `Would add (${unit})`;
      missed.textContent = `You would miss (${unit})`;
    }
    // one word for one thing: the phone's switch over this table and the answers say "Not owned"
    const [side] = app.querySelectorAll<HTMLElement>(".wt-riley-value .thead > .c");
    if (side?.textContent === "Unowned") side.textContent = "Not owned";
    const reset = app.querySelector<HTMLElement>(".wt-riley-value .resetlink");
    if (reset?.textContent === "Reset Account") reset.textContent = "Reset account";
    // his tier cards read their bare name ("Hsin", his aria-label since 87afee7; before it "R1 2,911,308", the name only
    // in `title`): each gets name, cost and figure in words; the bare name stays in data-wt-name for the board
    const mode = boardMods?.options.teamMode === "dps" ? "DPS" : "DPR";
    rileyTeamMode.value = mode === "DPS" ? "dps" : "dpr";
    for (const c of app.querySelectorAll<HTMLElement>(".tcard:not([data-wt-name])")) {
      const name = cardName(c, c.querySelector(".tcard-cost")?.textContent?.trim() ?? "");
      const label = cardLabel(c, mode);
      if (!name || !label) continue;
      c.setAttribute("data-wt-name", name);
      c.setAttribute("aria-label", label);
    }
  };
  new MutationObserver(asButtons).observe(app, { childList: true, subtree: true });
  root.addEventListener("keydown", (e) => {
    const h = (e.target as Element).closest?.<HTMLElement>(".modehead");
    if (!h || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    const at = [...app.querySelectorAll(".modehead")].indexOf(h);
    h.click();
    asButtons();
    app.querySelectorAll<HTMLElement>(".modehead")[at]?.focus();
  });
  new MutationObserver(queueWatch).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
  return { root, app: root.querySelector<HTMLElement>("#app")!, booted: false };
}

/* --------------------------------------------------------------------------- the one overlay */
let overlayHome: { parent: Node; next: Node | null } | null = null;
let ownOverlay: HTMLElement | null = null;
function adoptOverlay(page: Page): void {
  const el: HTMLElement = shared!.loading.overlay;
  if (el.parentNode === page.root.firstElementChild) return;
  const fromRankings = !!el.parentNode && !(el.parentNode as Element).closest?.(".wt-riley-pages");
  overlayHome = fromRankings ? { parent: el.parentNode!, next: el.nextSibling } : overlayHome;
  // An error /rankings left on the box is that page's: adopted as it was, it stood here as a blurred veil over a board
  // or table that had drawn fine (second check, batch 10). This page's own solve shows the box again when it runs.
  if (fromRankings && el.querySelector(".loading-error:not([hidden])")) el.hidden = true;
  page.root.firstElementChild!.appendChild(el);
}
function returnOverlay(): void {
  const el: HTMLElement | undefined = shared?.loading.overlay;
  if (!el || !overlayHome) return;
  overlayHome.parent.insertBefore(el, overlayHome.next?.parentNode === overlayHome.parent ? overlayHome.next : null);
  overlayHome = null;
}
/**
 * The box stays on the page in front. His `drawPage` (roster.ts) docks it into the `.tcfilter-row` of the page that
 * redraws, and a pass left running on the other page (mountRileyPage lets it finish first) redraws that page, out of
 * the document, on every step: the box went with it, and the page in front stood blank until that pass ended (Roster
 * value opened mid-way through a Tier list solve at My account: 20 to 40 s on two cores; GitHub's E2E on c5f47acd,
 * rileyPagesCheck "Leaving a page mid-solve"). Put back before the browser draws: a MutationObserver runs as a
 * microtask, right after his redraw.
 */
let overlayGuard: MutationObserver | null = null;
function guardOverlay(page: Page): void {
  overlayGuard ??= new MutationObserver(() => {
    const el: HTMLElement | undefined = shared?.loading.overlay;
    const front = current ? pages.get(current) : undefined;
    if (!el || !front || front.root.contains(el)) return;
    if ([...pages.values()].some((p) => p !== front && p.root.contains(el))) front.root.firstElementChild!.appendChild(el);
  });
  overlayGuard.observe(page.root, { childList: true, subtree: true });
}
/** His showError() lifts the box onto <body>, a manual popover in the browser's top layer (page/layer.ts), and keeps it
 *  up. `returnOverlay` only moves it when this page adopted it from elsewhere: a first visit here makes the box, so it
 *  stayed on <body> and stood over every page of the app after the nav, a blurred veil with the error and no close.
 *  Out of the layer into the page on leave; the next mount here lifts it again with his lift(). */
let overlayAside = false;
function setOverlayAside(page: Page | undefined): void {
  const el: HTMLElement | undefined = shared?.loading.overlay;
  if (!page || el?.parentElement !== document.body) return;
  if (el.matches(":popover-open")) el.hidePopover();
  page.root.firstElementChild!.appendChild(el);
  overlayAside = true;
}
/** /rankings built its own `#loading` after his loading.ts took ours: put his loading.ts's box in its place. /rankings
 *  makes the same swap itself once his modules are loaded there (rankings/controller.ts `adoptLiveOverlay`): whichever
 *  runs first, the watch ends with his box on that page, or it watched every change on the page for the whole visit. */
let rankingsWatch: MutationObserver | null = null;
function watchRankingsOverlay(): void {
  if (rankingsWatch) return;
  rankingsWatch = new MutationObserver(() => {
    const el: HTMLElement = shared!.loading.overlay;
    const boxes = [...document.querySelectorAll<HTMLElement>(".skittle-root:not(.wt-riley-pages) #loading")];
    if (!boxes.length) return;
    const theirs = boxes.find((box) => box !== el);
    if (theirs && boxes.includes(el)) theirs.remove();
    else if (theirs) theirs.replaceWith(el);
    rankingsWatch?.disconnect();
    rankingsWatch = null;
  });
  rankingsWatch.observe(document.body, { childList: true, subtree: true });
}

/** His boot's `hashchange → location.reload()`, held back while `load` runs (his module evaluating). */
async function withoutHashReload<T>(load: () => Promise<T>): Promise<T> {
  const real = window.addEventListener;
  window.addEventListener = function (this: Window, type: string, ...rest: any[]) {
    if (type === "hashchange") return;
    return (real as any).call(this, type, ...rest);
  } as typeof window.addEventListener;
  try {
    return await load();
  } finally {
    window.addEventListener = real;
  }
}

async function loadShared(page: Page): Promise<void> {
  if (!shared) await importForPage(page.root, async () => { if (!shared) await importShared(page); });
}
async function importShared(page: Page): Promise<void> {
  ownOverlay?.remove(); // a first try whose files did not arrive left its own
  // a `#loading` for his loading.ts to take, in case it has not been imported yet (a first visit here)
  const holder = document.createElement("div");
  holder.innerHTML = OVERLAY;
  ownOverlay = holder.firstElementChild as HTMLElement;
  page.root.firstElementChild!.appendChild(ownOverlay);
  // page/hash and page/solvestore hold what moved out of page/model in his c37c7f4 (applyHash, tagTeam; storeSolved,
  // solveFits): `model` here is the joined view /rankings reads too (rankings/controller.ts `joined`)
  const [solver, pageModel, hash, solvestore, loading, banners] = await Promise.all([
    import("@skittle/solve/solver"), import("@skittle/page/model"), import("@skittle/page/hash"),
    import("../rankings/rileySolveStore"), import("@skittle/page/loading"), import("@skittle/page/banners"),
  ]);
  // no banner or animated art, as on /rankings: his roster.ts (both pages) registers `watchTeamLinks`, and a pressed
  // team card would otherwise fetch ./images/animated/<id>/still.webp when this page is the first one opened
  noBackdropArt(banners);
  const model = joined(pageModel, hash, solvestore);
  // released content only, the rule /rankings applies (unreleased.ts), here too: either page may be the first one
  // opened, and his tierlist.ts / value.ts / roster.ts list the teams (`Object.entries(TEAMS)`) the moment they load.
  // Run once more after /rankings ran it is harmless (a hidden team is no longer listed)
  dropUnreleasedTeams(pageModel.TEAMS as any, (names) => notInApp(names.map(appKeyOf)));
  shared = { solver, model, loading };
  if (loading.overlay !== ownOverlay) ownOverlay.remove();
  else watchRankingsOverlay();
  // the same binding /rankings makes; harmless twice
  pool.bindEngine({ ...solver, picksCache: pageModel.picksCache, storeSolved: solvestore.storeSolved, solveFits: solvestore.solveFits });
}

/** The account on the page and in every worker (what `mine` runs on), as /rankings registers it. */
function registerAccount(acct: AccountRegistration | null): void {
  const { solver } = shared!;
  updateAccountState(acct);
  solver.setAccountState(acct?.entries ?? null, acct?.key ?? "");
  pool.broadcast({ type: "accountState", entries: acct?.entries ?? null, key: acct?.key ?? "" });
}

const readList = (key: string): string[] | null => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(v) ? v.filter((n): n is string => typeof n === "string") : null;
  } catch {
    return null;
  }
};
const writeList = (key: string, list: string[] | null): void => {
  try {
    if (list) localStorage.setItem(key, JSON.stringify(list));
    else localStorage.removeItem(key);
  } catch { /* private window: lasts until the page closes */ }
};

/* ---------------------------------------------------------------- Roster value: the owned set */
/** A tick list as his page reads it: names his roster no longer has are dropped (value.ts `prepare()` does the same),
 *  so a stale name from his own site or an old backup is never counted or named in the line. */
const readNames = (key: string): string[] | null => {
  const list = readList(key);
  if (!list || !shared) return list;
  const known = new Set(rosterOf(shared.model.TEAMS).map((m) => m.name));
  return list.filter((n) => known.has(n));
};
export interface OwnedState { source: OwnedSource; line: string; /** something is tried, or left out: "Clear what I am trying" */ trying: boolean }
/** Owned, and unticked in this visit. */
let leftOut: string[] = [];
/** The ticks on this tab's screen: null = Riley's default, after its Reset Account; undefined = nothing of plus's (no account). */
let onScreen: string[] | null | undefined;
let lastAccount: AccountRegistration | null = null;
let ownedListener: ((s: OwnedState) => void) | null = null;
/** The Vue page's line over his table. */
export function onOwnedState(fn: ((s: OwnedState) => void) | null): void {
  ownedListener = fn;
}
function accountSet(): string[] | null {
  if (!shared || !lastAccount) return null;
  return accountOwnedSet(rosterOf(shared.model.TEAMS), lastAccount.entries);
}
function publishOwned(source: OwnedSource): void {
  const idle = accountSet()?.filter((n) => !lastAccount?.entries[n]?.owned).length ?? 0;
  ownedListener?.({ source, line: ownedLine(source, idle), trying: source.kind === "reset" || (source.kind === "account" && source.tries.length + source.out.length > 0) });
}
/** Apply the rule before his `prepare()` reads `wuwa.owned.v1`. */
function applyOwned(): void {
  const account = accountSet();
  onScreen = undefined;
  if (!account) { publishOwned({ kind: "none" }); return; }
  const tries = triesOnOpen(account, readNames(TRIES_KEY), readNames(OWNED_KEY), readNames(APPLIED_KEY));
  const ticks = ticksFor(account, tries, leftOut);
  writeList(TRIES_KEY, tries);
  writeList(OWNED_KEY, ticks);
  onScreen = ticks;
  writeList(APPLIED_KEY, null);
  publishOwned(readTicks(account, ticks));
}
/** Riley's page reads its key again at every solve, and another tab may have written its own ticks there since: the ones on
 *  this screen, or Riley's default after a Reset Account, are put back first. */
function keepTicks(): void {
  if (onScreen !== undefined) writeList(OWNED_KEY, onScreen);
}
/** "Clear what I am trying": the account's set back in Riley's ticks, the page re-packed. */
export function clearTries(): void {
  leftOut = [];
  writeList(TRIES_KEY, []);
  applyOwned();
  rerun("value");
}
/** Another tab tried a pull or cleared them: this one's ticks follow. */
let stopFollowing: (() => void) | null = null;
function followTries(): void {
  stopFollowing?.();
  stopFollowing = followStorage(TRIES_KEY, () => {
    if (current !== "value" || !pages.get("value")?.booted || onScreen === null || !accountSet()) return;
    applyOwned();
    rerun("value");
  });
}
/** After a tick (Riley's handler has saved every tick already): the one name pressed goes in or out of the tries, so a pull
 *  tried in another tab since stays. */
function afterTick(name: string, on: boolean): void {
  const account = accountSet();
  if (!account) { publishOwned({ kind: "none" }); return; }
  if (!account.includes(name)) {
    const others = (readNames(TRIES_KEY) ?? []).filter((n) => n !== name);
    writeList(TRIES_KEY, on ? [...others, name].sort() : others);
  }
  onScreen = readNames(OWNED_KEY) ?? account;
  const source = readTicks(account, onScreen);
  leftOut = source.kind === "account" ? source.out : [];
  publishOwned(source);
}
/** After Riley's Reset Account (its key is gone, its default on screen). */
function afterReset(): void {
  if (!accountSet()) { publishOwned({ kind: "none" }); return; }
  leftOut = [];
  onScreen = null;
  writeList(TRIES_KEY, []);
  publishOwned({ kind: "reset" });
}

/* ------------------------------------------------------------------------------ the pages */

/** His Team Cost and Matrix from the address into his `filters`, then his own change handler: solved and redrawn. */
function rerun(kind: RileyPageKind): void {
  const page = pages.get(kind);
  if (!page || !shared) return;
  const { model } = shared;
  model.applyHash();
  if (kind === "value") model.filters.matrix = [];
  const select = page.app.querySelector<HTMLSelectElement>("#cost");
  if (!select) return;
  // `mine` with no account registered reads as his default; with one registered since his last draw, his select
  // has no `mine` option yet (costBox lists it while an account is registered): add it for this change
  if (model.filters.cost === "mine" && !shared.solver.hasAccountState()) model.filters.cost = "s0r1";
  if (![...select.options].some((o) => o.value === model.filters.cost)) select.add(new Option("My account", model.filters.cost));
  select.value = model.filters.cost;
  // (his Matrix switch, a `.seg` in the Settings box since 87afee7, is drawn from `filters.matrix` by his redraw)
  select.dispatchEvent(new Event("change", { bubbles: true }));
  publishCost();
}

/** The filters his team links are built under: his roster.ts keeps one for both pages, so each sets its own. */
async function setBuildFiltersFor(kind: RileyPageKind): Promise<void> {
  const [roster, options] = await Promise.all([import("@skittle/page/roster"), import("@skittle/page/options")]);
  boardMods = { roster, options };
  const { solver, model } = shared!;
  roster.setBuildFilters(kind === "value"
    ? () => ({ ...solver.defaultFilters(), cost: model.filters.cost, matrix: [...model.MATRIX_RESONATORS] })
    : () => model.filters);
}

function onLinkClick(e: MouseEvent): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(".wt-riley-pages a[href]");
  const href = a?.getAttribute("href");
  const to = href ? rankingsTargetOf(href) : null;
  if (!to || !router) return;
  e.preventDefault();
  void router.push(to);
}
/* ------------------------------------------------- the page's controls (RileyPageHost.vue), pressed through Riley's own */
/** `freeS2`: his free 5-stars everyone runs from S2 (`Rarity.FreeS2`, Jianxin today), the line's exception besides 4-stars. */
export interface CostState { cost: string; hasAccount: boolean; freeS2: string[]; mode: "dpr" | "dps"; matrix: boolean }
let costListener: ((s: CostState) => void) | null = null;
export function onCostState(fn: ((s: CostState) => void) | null): void {
  costListener = fn;
  publishCost();
}
function publishCost(): void {
  if (!shared || !costListener) return;
  if (shared.model.filters.cost !== "mine") lastTier = shared.model.filters.cost;
  const freeS2 = rosterOf(shared.model.TEAMS).filter((m) => m.rarity === RARITY.FreeS2).map((m) => m.name).sort();
  costListener({ cost: shared.model.filters.cost, hasAccount: shared.solver.hasAccountState(), freeS2, mode: boardMods?.options.teamMode === "dps" ? "dps" : "dpr", matrix: shared.model.filters.matrix.length > 0 });
}
function onCostChange(e: Event): void {
  const id = (e.target as Element).id;
  if (id === "cost" && current === "value") keepTicks(); // Riley's solve reads them when it ends
  if (id === "cost") publishCost();
  if (id === "cost") void syncRouter(); // (his Matrix switch is a click since 87afee7: buildRoot's click listener)
}
/** His handlers write the hash with `history.replaceState`, which the router does not see: its next push saves the URL it
 *  last knew over that entry, and Back came to the Team Cost the page opened on. As /rankings does (controller.ts). */
async function syncRouter(): Promise<void> {
  if (!router || router.currentRoute.value.hash === location.hash) return;
  try {
    // the query kept (`?view=table`): a location of a hash alone resolves with none
    await router.replace({ query: router.currentRoute.value.query, hash: location.hash });
  } catch { /* a cancelled navigation leaves the url as it is */ }
}
/** The Team Cost picked before My account, for the way back to Riley's tiers; `s0r1`, Riley's default, before any. */
let lastTier = "s0r1";
/** Riley's Team Cost select set to `cost`, its own change handler run, and the choice kept for the three pages. */
function chooseCost(cost: string): void {
  const select = current && pages.get(current)?.app.querySelector<HTMLSelectElement>("#cost");
  if (!select || !shared || cost === shared.model.filters.cost) return;
  rememberTier(cost === "mine" ? "mine" : COST_CODE[cost] ?? "");
  if (![...select.options].some((o) => o.value === cost)) select.add(new Option("My account", cost));
  select.value = cost;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}
/** My account, or back to the tier it was picked from. */
export function chooseMine(on = true): void {
  if (!on) chooseCost(lastTier);
  else if (shared?.solver.hasAccountState()) chooseCost("mine");
}
/** One of Riley's tiers, by its code in the address (rankings/filterChips.ts `RILEY_TIERS`). */
export function chooseTier(code: string): void {
  const cost = Object.keys(COST_CODE).find((c) => COST_CODE[c] === code);
  if (cost) chooseCost(cost);
}
/** The Tier list's figure and its Matrix Buffs: the half of Riley's switch that says so, pressed. */
export function chooseNumbers(mode: "dpr" | "dps"): void {
  if (rileyTeamMode.value !== mode) pages.get("tierlist")?.app.querySelector<HTMLElement>(`[data-mode="${mode}"]`)?.click();
}
export function chooseMatrix(on: boolean): void {
  if (shared && on !== shared.model.filters.matrix.length > 0) pages.get("tierlist")?.app.querySelector<HTMLElement>(`[data-matrix="${on ? "on" : "off"}"]`)?.click();
}

function onValueChange(e: Event): void {
  if (current !== "value") return;
  const box = (e.target as Element).closest?.<HTMLInputElement>("input[data-name]");
  if (box) afterTick(box.dataset.name!, box.checked);
}
function onValueClick(e: Event): void {
  if (current !== "value") return;
  if ((e.target as Element).closest?.(".resetlink")) afterReset();
}

/** Counts the starts of both pages (the catch below). */
let starts = 0;
/** Mount `kind` into `host`; the account the app holds now. Called again after a failure, it tries again. */
export async function mountRileyPage(kind: RileyPageKind, host: HTMLElement, r: Router, acct: AccountRegistration | null): Promise<void> {
  const start = ++starts;
  rileyFailed.value = null;
  try {
    await showPage(kind, host, r, acct);
  } catch (err) {
    console.error(err);
    // left, or left and opened again while the files were on their way: the newer start asks for them again and speaks for
    // itself. The old one's message had nobody to take it down and stayed over a page that then worked
    if (current !== kind || start !== starts) return;
    rileyFailed.value = err ?? new Error("unknown");
    publishRun();
  }
}
async function showPage(kind: RileyPageKind, host: HTMLElement, r: Router, acct: AccountRegistration | null): Promise<void> {
  router = r;
  current = kind;
  lastAccount = acct?.key ? acct : null;
  patchFetch();
  let page = pages.get(kind);
  if (!page) { page = buildRoot(kind); pages.set(kind, page); }
  host.appendChild(page.root);
  queueWatch();
  document.addEventListener("click", onLinkClick);
  page.root.addEventListener("change", onValueChange);
  page.root.addEventListener("change", onCostChange);
  page.root.addEventListener("click", onValueClick);
  await loadShared(page);
  if (current !== kind) return;
  adoptOverlay(page);
  offerClose(shared!.loading.overlay, true); // Team rankings may have taken Close away over a page of its own with no list
  guardOverlay(page);
  if (overlayAside) {
    overlayAside = false;
    (await import("@skittle/page/layer")).lift(shared!.loading.overlay);
  }
  if (kind === "tierlist") watchBoardRoot();
  registerAccount(lastAccount);
  if (kind === "value") {
    leftOut = [];
    applyOwned();
    followTries();
  }
  // the other page's solve, left mid-way, finishes first: a new pass drops every team still in his pool's line
  // (pool.ts cancelQueued), and the page that queued them, not knowing, went on with half its teams solved
  if ([...pages].some(([k, p]) => k !== kind && p.booted)) {
    await solveSettled();
    if (current !== kind) return;
  }
  if (!page.booted) {
    const first = await bootPage(kind, page);
    if (current !== kind) return;
    if (first) {
      publishCost();
      void syncRouter();
      return;
    }
  }
  await setBuildFiltersFor(kind);
  if (current !== kind) return;
  rerun(kind);
  void syncRouter();
}

/** His page module, which boots the moment it is first imported. True where this call booted it with the page on screen;
 *  false where it had been booted meanwhile, or while the player was on another page: the caller reads the address again. */
async function bootPage(kind: RileyPageKind, page: Page): Promise<boolean> {
  return importForPage(page.root, async () => {
    if (page.booted) return false;
    if (kind === "tierlist") await setBuildFiltersFor("tierlist");
    await withoutHashReload(() => (kind === "value" ? import("@skittle/page/value") : import("@skittle/page/tierlist")));
    page.booted = true;
    if (current === kind) return true;
    // left meanwhile: his boot wrote its Team Cost into the address of the page now on screen, which the router still has
    const at = router?.currentRoute.value;
    if (at && at.hash !== location.hash) history.replaceState(history.state, "", `${location.pathname}${location.search}${at.hash}`);
    return false;
  });
}

/**
 * Resolves once his overlay is down, i.e. no pass of the other page is solving (waited on only once the other page
 * has booted: before that the overlay is up for this page's own first load). His pool shares one line of teams across
 * every page of his loaded in the app, and a new pass empties it (`cancelQueued`): on his site only the page that
 * queued them starts one and throws its old pass away, but here the Tier list's pass dropped Roster value's teams (or
 * the reverse), the page left behind packed half a roster and threw (value.ts, a resonator with no solved team), and
 * its error box covered the page in front. An error box up counts as settled (it stays up until the next pass); a
 * solve that never ends is waited on for at most three minutes.
 */
async function solveSettled(): Promise<void> {
  const overlay: HTMLElement | undefined = shared?.loading.overlay;
  const settled = (): boolean => !overlay || overlay.hidden || overlay.querySelector<HTMLElement>(".loading-error")?.hidden === false;
  for (const until = Date.now() + 180_000; !settled() && Date.now() < until;) await new Promise((r) => setTimeout(r, 100));
}

/** The account changed while the page is open. */
export function updateRileyPageAccount(acct: AccountRegistration | null): void {
  lastAccount = acct?.key ? acct : null;
  if (!shared || !current) return;
  registerAccount(lastAccount);
  if (current === "value") applyOwned();
  rerun(current);
  queueBoard();
}

/** The address changed while the page is open (a link to the same page with another Team Cost). */
export function onRileyPageLocation(kind: RileyPageKind): void {
  if (current !== kind || !pages.get(kind) || !shared) return;
  // the hash his own handler wrote, now in the router too (syncRouter): the page already stands on it
  if (!shared.model.applyHash()) return;
  rerun(kind);
}

export function unmountRileyPage(kind: RileyPageKind): void {
  const page = pages.get(kind);
  document.removeEventListener("click", onLinkClick);
  page?.root.removeEventListener("change", onValueChange);
  page?.root.removeEventListener("change", onCostChange);
  page?.root.removeEventListener("click", onValueClick);
  setOverlayAside(page);
  returnOverlay();
  // his Tier list's hover (87afee7: the placing team's portraits, `.pop.tteam`, lifted onto <body> by his layer.ts) goes
  // on his pointerout; a page left with the pointer still on a card (Back by key or gesture) left it on every page after
  document.body.querySelectorAll(":scope > .pop.tteam").forEach((el) => el.remove());
  if (page) takeOffPage(page.root);
  if (current === kind) current = null;
  if (kind === "value") stopFollowing?.();
}

/* ------------------------------------------------ the Tier list's Board view (TierBoard.vue, tierBoard.ts) */
/** What the board draws from: his drawn table, read after each of his redraws, and whether a solve is under way. */
export interface TierBoardState {
  model: TierBoardModel | null;
  /** his overlay is up: a solve (a Team Cost or Matrix change, "At my own sequences") is running */
  solving: boolean;
  cost: string;
  matrix: boolean;
  /** the account's set over his roster (the rule Roster value uses, ownedSet.ts); null with no account */
  owned: string[] | null;
}
let boardListener: ((s: TierBoardState) => void) | null = null;
/** His roster.ts (`pageOf`: a team's own page at the build his tiers placed it with) and options.ts (`teamMode`: DPR or
 *  DPS, his 87afee7 switch), held once setBuildFiltersFor loaded them. */
let boardMods: { roster: any; options: any } | null = null;
let boardWatch: MutationObserver | null = null;
let boardQueued = false;
function publishBoard(): void {
  boardQueued = false;
  const page = pages.get("tierlist");
  if (!boardListener || !page || !shared) return;
  const overlay: HTMLElement | undefined = shared.loading.overlay;
  const solving = !!overlay && !overlay.hidden && overlay.isConnected;
  const grid = page.app.querySelector(".tgrid");
  boardListener({
    model: grid ? parseTierTable(grid, boardMods?.options.teamMode === "dps" ? "DPS" : "DPR") : null,
    solving,
    cost: shared.model.filters.cost,
    matrix: shared.model.filters.matrix.length > 0,
    owned: accountSet(),
  });
}
const queueBoard = (): void => {
  if (boardQueued) return;
  boardQueued = true;
  queueMicrotask(publishBoard);
};
/** The board's feed: called now and after every redraw of his table, overlay show or hide, and account change. */
export function onTierBoard(fn: ((s: TierBoardState) => void) | null): void {
  boardListener = fn;
  boardWatch?.disconnect();
  boardWatch = null;
  if (!fn) return;
  boardWatch = new MutationObserver(queueBoard);
  const page = pages.get("tierlist");
  if (page) boardWatch.observe(page.root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  queueBoard();
}
/** Called by mountRileyPage once the tier list's root exists (the board may subscribe before it does). */
function watchBoardRoot(): void {
  if (boardListener) onTierBoard(boardListener);
}

/** A tier card's team (his `data-team`, 87afee7): its members, his names, and the /rankings link to its own page at the
 *  build his tiers placed it with (his roster.ts `pageOf`); null where his list or the build reads as none. */
export function boardTeamOf(teamKey: string): { members: string[]; link: string | null } {
  const members: Array<{ name: string }> | undefined = shared?.model.TEAMS[teamKey];
  let page: string | null = null;
  try {
    page = boardMods?.roster.pageOf(teamKey) ?? null;
  } catch { /* a team his list no longer has */ }
  return { members: members ? members.map((m) => m.name) : [], link: page ? rankingsTargetOf(page) : null };
}

/** The three members of the team his link names (`./team#…&t=<tag>`), his names; [] where it reads as none. */
export function teamMembersOf(href: string): string[] {
  if (!shared) return [];
  const tag = new URLSearchParams(href.split("#")[1] ?? "").get("t");
  if (!tag) return [];
  let key: string | null = null;
  try {
    key = shared.model.tagTeam(tag);
  } catch { /* a tag his roster no longer reads */ }
  const teamKey = (key ?? tag).split("-")[0] ?? "";
  const members: Array<{ name: string }> | undefined = shared.model.TEAMS[teamKey];
  return members ? members.map((m) => m.name) : [];
}
