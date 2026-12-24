// Wuthering Tools+ — names for Ryan's unnamed controls (batch 21: a11y-09, inventory-08 names, calc-13;
// src/sim/README.md, "Contrast, focus and keyboard").
//
// A screen reader announced the calculator's five Forte sliders as "slider 10", its Resonance Chain toggles as
// "switch", the inventory's 37 sonata set filters and the character picker's element and weapon filters as "button"
// (an icon with no alt), Updates' search box as "edit text", and read 143 set icons by their file names. Those are
// Ryan's components: rather than edit his files (a merge conflict every week), this patches **attributes only**
// (aria-label, aria-pressed, alt) on his DOM from outside, never text or structure, and never where he has given a
// name himself. What it sets carries `data-wt-named`, so a later pass may refresh it (a filter's pressed state).
//
// Cost: it runs on Ryan's pages only (html without data-wt-plus). A MutationObserver and a click listener only
// schedule one pass (at most one every 250 ms); a pass is a handful of querySelectorAll calls that find nothing on
// a page without these controls.

const OURS = "data-wt-named";
const THROTTLE_MS = 250;

/** Ryan's maps (characters.ts, echoes/stats.ts), loaded on the first pass that needs them: the pages that show these
 *  filters have loaded both modules already, so the import is a cache hit. */
interface Maps {
  setLabel: Record<string, string>;
  elementByIcon: Map<string, string>;
}
let maps: Maps | null = null;
let loading: Promise<void> | null = null;
/** Goes up at every reset: a load started before it must not write maps or schedule a pass after it. */
let generation = 0;
function loadMaps(onReady: () => void): void {
  if (maps || loading) return;
  const started = generation;
  loading = Promise.all([import("../../echoes/stats"), import("../../characters/characters")])
    .then(([stats, chars]) => {
      if (started !== generation) return;
      const elementByIcon = new Map<string, string>();
      for (const [element, src] of Object.entries(chars.characterElementsSetImageMap)) elementByIcon.set(basename(src), element);
      maps = { setLabel: stats.echoSetLabelMap, elementByIcon };
      onReady();
    })
    .catch(() => {
      if (started === generation) loading = null; // a failed chunk load: the next pass tries again; the fallbacks below name the controls meanwhile
    });
}
/** For tests: give the maps directly. */
export function setNameMaps(m: Maps | null): void {
  maps = m;
}

function basename(src: string): string {
  const file = src.split(/[?#]/)[0]!.split("/").pop() ?? "";
  return file.replace(/\.[a-z0-9]+$/i, "");
}
/** "FreezingFrost" → "Freezing Frost" (the fallback when the label map is not loaded). */
function words(key: string): string {
  return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");
}
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** Whether the element already has an accessible name from its own markup. */
export function hasName(el: Element): boolean {
  if (el.hasAttribute(OURS)) return false; // ours: refresh it
  if (el.getAttribute("aria-label")?.trim() || el.getAttribute("aria-labelledby")?.trim() || el.getAttribute("title")?.trim()) return true;
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    return !!el.labels && Array.from(el.labels).some((l) => text(l)); // a placeholder is not a name
  }
  if (el instanceof HTMLImageElement) return el.hasAttribute("alt");
  // a button or link: its text, or an image inside it with alt text
  if (text(el)) return true;
  return Array.from(el.querySelectorAll("img[alt]")).some((img) => img.getAttribute("alt")!.trim());
}

function label(el: Element, name: string): boolean {
  if (!name || hasName(el)) return false;
  if (el.getAttribute("aria-label") === name) return false;
  el.setAttribute("aria-label", name);
  el.setAttribute(OURS, "");
  return true;
}
/** The name itself, whatever a label around the control says (see the selection boxes). */
function own(el: Element, name: string): boolean {
  if (!name || el.getAttribute("aria-label") === name) return false;
  if (el.hasAttribute("aria-label") && !el.hasAttribute(OURS)) return false;
  el.setAttribute("aria-label", name);
  el.setAttribute(OURS, "");
  return true;
}
function pressed(el: Element): void {
  // only on a button we named: Ryan's own buttons keep whatever he says
  if (!el.hasAttribute(OURS)) return;
  const on = String(el.classList.contains("btn-active"));
  if (el.getAttribute("aria-pressed") !== on) el.setAttribute("aria-pressed", on);
}

/** One pass over the document: returns how many attributes it set. */
export function patchNames(doc: Document): number {
  let n = 0;
  const all = (sel: string): Element[] => Array.from(doc.querySelectorAll(sel));

  // the calculator's Forte rows: the slider and the icon button take the row's skill name
  for (const slider of all("input[data-test-workspace-forte-slider]")) {
    const skill = text(slider.parentElement?.querySelector("button.flex-1"));
    if (label(slider, skill && `${skill} level`)) n++;
  }
  for (const btn of all("button[data-test-workspace-forte-details]")) {
    const skill = text(btn.parentElement?.querySelector("button.flex-1"));
    if (label(btn, skill && `${skill} details`)) n++;
  }
  // Resonance Chain toggles: the node's name
  for (const toggle of all("input[data-test-workspace-rc-toggle]")) {
    if (label(toggle, text(toggle.parentElement?.querySelector("h4")))) n++;
  }
  // the Teams page's enemy section (#775): the checkbox that opens it takes its title, open or closed
  for (const box of all("input[data-test-team-rotation-enemy-collapse-toggle]")) {
    const part = box.parentElement;
    if (label(box, text(part?.querySelector("[data-test-team-rotation-enemy-title]") ?? part?.querySelector("[data-test-team-rotation-enemy-summary] > span")))) n++;
  }
  // the enemy panel (calculator and Teams): the level slider shares its box with the quick-set buttons, so the rule
  // below finds no caption
  for (const slider of all("input[data-test-enemy-workspace-level-input]")) {
    if (label(slider, text(slider.parentElement?.querySelector("span")))) n++;
  }
  // other toggles and sliders in the calculator's screens (a buff's on/off, its stacks): the nearest heading, and the
  // caption just before a slider ("Stacks")
  for (const input of all(":is(.calculations__screens, [data-test-team-rotation-enemy-collapse]) input:is([type=checkbox], [type=range]):not([data-test-workspace-forte-slider], [data-test-workspace-rc-toggle], [data-test-team-rotation-enemy-collapse-toggle], [data-test-enemy-workspace-level-input])")) {
    if (hasName(input)) continue;
    const caption = input.previousElementSibling?.tagName === "SPAN" ? text(input.previousElementSibling) : "";
    // Climb to the nearest box with exactly one heading; stop at a box with several (the heading is another card's).
    // A box that holds only this control and a caption of its own ("Enemy Level", "Tune Strain Interfered Stacks")
    // names it when that box is below the heading: the enemy panel's sliders were all read as "Enemy" (check-a11y).
    let heading = "";
    let boxCaption = "";
    for (let a = input.parentElement, i = 0; a && i < 5; a = a.parentElement, i++) {
      const headings = a.querySelectorAll("h2, h3, h4, h5");
      if (headings.length === 1) heading = text(headings[0]);
      if (headings.length) break;
      if (!boxCaption && a.querySelectorAll("input, select, textarea, button").length === 1) {
        const own = text(a.querySelector("span:not(.range-tick__label, .range-tick *)"));
        if (own && own !== caption) boxCaption = own;
      }
    }
    const name = boxCaption || [heading, caption.toLowerCase()].filter(Boolean).join(" ");
    if (label(input, name)) n++;
  }
  // the inventory's sonata set filters: the set's name from the key in the button's class
  const setLabel = maps?.setLabel;
  for (const btn of all(".echoes__filters__sets > button")) {
    const key = Array.from(btn.classList).find((c) => (setLabel ? c in setLabel : /^[A-Z][a-z]+[A-Z]/.test(c)));
    if (key && label(btn, setLabel?.[key] ?? words(key))) n++;
    pressed(btn);
  }
  // the character picker's element and weapon filters: the name from the icon
  for (const btn of all(".characters__filters__sets > button")) {
    const icon = btn.querySelector("img")?.getAttribute("src");
    const element = icon ? maps?.elementByIcon.get(basename(icon)) : undefined;
    if (element && label(btn, element)) n++;
    pressed(btn);
  }
  for (const btn of all(".characters__filter__weapon > button")) {
    const icon = btn.querySelector("img")?.getAttribute("src");
    const weapon = icon ? basename(icon) : "";
    if (weapon && label(btn, weapon.charAt(0).toUpperCase() + weapon.slice(1).toLowerCase())) n++;
    pressed(btn);
  }
  // a11y-16 (batch 21): the calculator's drawer checkbox (HomeView's #my-drawer-4) is 0 × 0 and invisible but was a
  // Tab stop between the section tabs and the portrait; the drawer opens from the stat and attack buttons
  for (const box of all("input.drawer-toggle#my-drawer-4:not([tabindex])")) {
    box.setAttribute("tabindex", "-1");
    box.setAttribute("aria-hidden", "true");
    box.setAttribute(OURS, "");
    n++;
  }
  // the selection box on each echo and saved team: Ryan's label around it names an echo by its id ("Select echo
  // 8l4lj0p1ac") and a screen reader said only "checkbox" (a11y-12). The echo's own name and cost, the team's own name
  for (const box of all("input[data-test-echo-select]")) {
    const tile = box.closest(".echo__item-wrap");
    const echo = text(tile?.querySelector(".font-bold.truncate"));
    const cost = text(tile?.querySelector(".echo__item__image + .badge"));
    if (own(box, echo && `Select ${echo}${/^[134]$/.test(cost) ? `, cost ${cost}` : ""}`)) n++;
  }
  for (const box of all("input[data-test-team-select]")) {
    const team = box.getAttribute("data-test-team-select")?.trim();
    if (own(box, team ? `Select ${team}` : "")) n++;
  }
  // Settings, Labs: an experiment's switch stands beside its title, which is no label (batch 36, reach-08)
  for (const box of all("input[data-test-lab-toggle]")) {
    if (label(box, text(box.parentElement?.querySelector(".font-bold")))) n++;
  }
  // Updates' search box
  for (const box of all("[data-test-updates-search]")) if (label(box, "Search updates")) n++;
  // the inventory card's equipped-on portraits: the only place the card says who holds the echo (check-a11y, batch 21:
  // the decorative rule below read them as nothing). Refreshed every pass, so a node Ryan re-uses follows its src.
  // (classic: the card's foot; v3: InventoryEchoTile, whose slot holds the same avatar group)
  for (const img of all(":is(.echoes__items__foot__equipped, [data-test-inventory-echo-tile]) .avatar img")) {
    if (img.hasAttribute("alt") && !img.hasAttribute(OURS)) continue;
    const who = basename(img.getAttribute("src") ?? "");
    const alt = who ? `Equipped on ${words(who)}` : "";
    if (img.getAttribute("alt") === alt) continue;
    img.setAttribute("alt", alt);
    img.setAttribute(OURS, "");
    n++;
  }
  // an image with no alt: decorative (alt=""), unless it is the only thing that could name its button or link
  for (const img of all("img:not([alt])")) {
    const control = img.closest("button, a[href], [role=button]");
    if (control && control !== img && !control.getAttribute("aria-label") && !hasName(control)) continue;
    img.setAttribute("alt", "");
    img.setAttribute(OURS, "");
    n++;
  }
  return n;
}

let installed: { doc: Document; observer: MutationObserver | null; onClick: () => void } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function schedule(doc: Document): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    run(doc);
  }, THROTTLE_MS);
}
function run(doc: Document): void {
  if (doc.documentElement.hasAttribute("data-wt-plus")) return;
  if (!maps && doc.querySelector(".echoes__filters__sets > button, .characters__filters__sets > button")) loadMaps(() => schedule(doc));
  patchNames(doc);
  syncRouteHeading(doc, routeTitle);
}

/* a11y-13 / shell-14 (batch 21): the calculator, /inventory and /settings had no h1 (the calculator's six were in
   closed guide dialogs), so a screen reader's "next heading" started at "Forte". A page of Ryan's with no h1 of its own
   gets a visually hidden one with the page's name; it goes when the route changes or when the page shows its own. */
const HIDDEN = "position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0";
let routeTitle: string | null = null;

/** The page's own h1s: not ours, not in a closed dialog, not hidden. */
function ownH1(content: Element): Element | null {
  return (
    Array.from(content.querySelectorAll("h1:not([data-wt-route-h1])")).find(
      (h) => !h.closest("dialog:not([open]), [hidden], [aria-hidden=true]") && !(h instanceof HTMLElement && h.style.display === "none"),
    ) ?? null
  );
}

/** Put (or keep, or take away) the hidden h1 in the page's main box. `title` null: only take it away. */
export function syncRouteHeading(doc: Document, title: string | null): HTMLElement | null {
  const content = doc.querySelector<HTMLElement>("[data-wt-main]");
  const existing = doc.querySelectorAll<HTMLElement>("[data-wt-route-h1]");
  const keep = existing.length === 1 && content?.contains(existing[0]!) && existing[0]!.textContent === title ? existing[0]! : null;
  existing.forEach((h) => h !== keep && h.remove());
  if (!content || !title || ownH1(content)) {
    keep?.remove();
    return null;
  }
  if (keep) return keep;
  const h1 = doc.createElement("h1");
  h1.setAttribute("data-wt-route-h1", "");
  h1.lang = "en"; // the name is English in every language Ryan's page is shown in
  h1.setAttribute("style", HIDDEN);
  h1.tabIndex = -1;
  h1.textContent = title;
  content.prepend(h1);
  return h1;
}

/**
 * Keep Ryan's controls named on his pages. PlusShell's route hook (markMain) calls it on every route change with
 * `active` = not a plus page: on a plus page the observer is disconnected and nothing runs.
 */
export function syncRyanNames(doc: Document, active: boolean, title: string | null = null): void {
  routeTitle = active ? title : null;
  syncRouteHeading(doc, routeTitle);
  const Observer = doc.defaultView?.MutationObserver;
  if (!installed) {
    // a press: one pass as soon as Ryan's handler and Vue's re-render are done (a 0 ms timer runs after both), so a
    // filter's aria-pressed is right when a screen reader reads the pressed button, not up to 250 ms later
    const onClick = (): void => {
      setTimeout(() => {
        if (installed?.doc === doc && !doc.documentElement.hasAttribute("data-wt-plus")) patchNames(doc);
      }, 0);
      schedule(doc);
    };
    installed = { doc, observer: Observer ? new Observer(() => schedule(doc)) : null, onClick };
  }
  const { observer, onClick } = installed;
  observer?.disconnect();
  doc.removeEventListener("click", onClick, true);
  if (!active || !doc.body) return;
  observer?.observe(doc.body, { childList: true, subtree: true });
  doc.addEventListener("click", onClick, true); // a filter's pressed state changes on a click (a class, not a node)
  schedule(doc);
}

/** For tests. */
export function resetRyanNames(): void {
  if (installed) {
    installed.observer?.disconnect();
    installed.doc.removeEventListener("click", installed.onClick, true);
  }
  installed = null;
  if (timer) clearTimeout(timer);
  timer = null;
  maps = null;
  loading = null;
  generation++;
  routeTitle = null;
}
