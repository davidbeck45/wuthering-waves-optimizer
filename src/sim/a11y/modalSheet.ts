// Wuthering Tools+ — a sheet or panel that behaves as a modal for the keyboard and screen readers
// (src/sim/README.md, "Contrast, focus and keyboard").
//
//   const panel = ref<HTMLElement | null>(null);
//   const open = ref(false);
//   useModalSheet(panel, open, () => (open.value = false));
//
// While `open` is true and the panel is on the page: focus moves into the panel (its first control, or the panel
// itself), everything outside the panel is `inert` (a mouse, a finger, Tab and a screen reader all stay inside), Tab
// and Shift+Tab wrap inside the panel, and Escape from anywhere calls `close`. When it closes, or the component
// unmounts while open, all of it is undone and focus goes back to the element that opened it, if that is still on
// the page and the reader has not put focus somewhere else meanwhile.
//
// The panel may sit anywhere in the DOM (also teleported to <body>). What opens on top of it is left alone: an
// InfoPop inside the panel (a `popover="auto"` in the top layer) opens, takes a tap and closes on Escape without
// closing the sheet; a native <dialog> or a popover that opens after the sheet, outside it, is lifted out of the
// inert part of the page while it is open, and its Escape is its own. Two sheets open at once (one opened from the
// other) form a stack: only the top one is live, and closing it brings the one below back with its focus. The
// screen-reader announcer's two regions (a11y/announcer.ts) are never made inert, so announcements still speak. A sheet
// that the window's new width hides (the calculator's, on a phone turned on its side) is closed: it was gone from view,
// and the page behind it answered no press (2026-12-24). A native modal <dialog> that was open before the sheet lies over
// it all the same and stays live: Ask is a side panel on a phone held sideways and a sheet again once it is turned back,
// and its settings, open meanwhile, took no press.
//
// The DOM part is framework-free (`openModalSheet`) and unit tested on jsdom; `useModalSheet` is its Vue wiring.
import { getCurrentInstance, onBeforeUnmount, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue";

export interface ModalSheetOptions {
  /** where focus goes first; default: an `[autofocus]` / `[data-autofocus]` element, else the first control, else the panel */
  initialFocus?: () => HTMLElement | null;
  /** false: leave focus where it is on close (default true: back to the opener) */
  restoreFocus?: boolean;
  /** where focus goes on close when the opener has left the page (a re-rendered button) */
  fallbackFocus?: () => HTMLElement | null;
}

export interface ModalSheetHandle {
  /** undo inert, listeners and focus; safe to call twice */
  release(): void;
  readonly panel: HTMLElement;
}

/** Elements that are never made inert: the announcer's live regions (announcer.ts ids). */
const ALWAYS_KEEP = ["wt-announce-polite", "wt-announce-urgent"];
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "LINK", "META", "TEMPLATE", "NOSCRIPT"]);

const FOCUSABLE = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "audio[controls]",
  "video[controls]",
  "summary",
  "[contenteditable]:not([contenteditable=false])",
  "[tabindex]",
].join(",");

interface Entry {
  panel: HTMLElement;
  close: () => void;
  opts: ModalSheetOptions;
  opener: HTMLElement | null;
  /** top-layer things already open when this sheet opened and under it, not on top of it (`openUnder`) */
  before: Set<Element>;
  /** we gave the panel tabindex=-1 so it could take focus */
  addedTabindex: boolean;
  /** stops looking whether the panel is still there to see */
  unwatch: () => void;
}

const stack: Entry[] = [];
/** elements this module made inert (an element that was inert already is never touched) */
const ours = new Set<Element>();
let teardown: (() => void) | null = null;

function docOf(el: Element): Document {
  return el.ownerDocument;
}

function safeAll(root: ParentNode, selector: string): Element[] {
  try {
    return Array.from(root.querySelectorAll(selector));
  } catch {
    return []; // a selector this browser (or jsdom) does not know: `:popover-open`
  }
}

/** Open things in the top layer: native dialogs and shown popovers. */
function openTopLayer(doc: Document): Element[] {
  return [...safeAll(doc, "dialog[open]"), ...safeAll(doc, ":popover-open")];
}

/** What lies under a sheet that opens now. Not a dialog opened with showModal(): the browser draws it over everything
 *  outside the top layer, whichever came first. */
function openUnder(panel: HTMLElement): Set<Element> {
  const doc = docOf(panel);
  const open = openTopLayer(doc);
  const over = open.some((el) => el.contains(panel)) ? [] : safeAll(doc, "dialog:modal");
  return new Set(open.filter((el) => !over.includes(el)));
}

/** The open dialogs and popovers that are on top of the top sheet: opened after it, and not inside it. */
function onTop(entry: Entry): Element[] {
  return openTopLayer(docOf(entry.panel)).filter((el) => !entry.before.has(el) && !entry.panel.contains(el) && !el.contains(entry.panel));
}

function isVisible(el: HTMLElement): boolean {
  if (el.closest("[hidden], [inert]")) return false;
  const check = (el as HTMLElement & { checkVisibility?: (o?: object) => boolean }).checkVisibility;
  return typeof check === "function" ? check.call(el, { visibilityProperty: true }) : true;
}

/** The panel's controls in Tab order (positive tabindex first, as the browser does). */
export function tabbables(panel: HTMLElement): HTMLElement[] {
  const all = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && isVisible(el));
  // radio groups: only the checked one (or the first) is a Tab stop
  const isRadio = (el: HTMLElement): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === "radio" && !!el.name;
  const stop = new Map<string, HTMLInputElement>();
  for (const el of all) {
    if (!isRadio(el)) continue;
    const seen = stop.get(el.name);
    if (!seen || (el.checked && !seen.checked)) stop.set(el.name, el);
  }
  const out = all.filter((el) => !isRadio(el) || stop.get(el.name) === el);
  const pos = out.filter((el) => el.tabIndex > 0).sort((a, b) => a.tabIndex - b.tabIndex);
  return [...pos, ...out.filter((el) => el.tabIndex === 0)];
}

/** Everything under <body> that holds none of `keep`: the smallest set of elements whose inert hides the rest. */
export function outside(doc: Document, keep: Element[]): Element[] {
  const result: Element[] = [];
  const walk = (node: Element): void => {
    for (const child of Array.from(node.children)) {
      if (SKIP_TAGS.has(child.tagName)) continue;
      if (keep.includes(child)) continue;
      if (keep.some((k) => child.contains(k))) walk(child);
      else result.push(child);
    }
  };
  if (doc.body) walk(doc.body);
  return result;
}

/** Make the page outside the top sheet (and what is on top of it) inert; give back what no longer needs it. */
function apply(): void {
  const top = stack[stack.length - 1];
  const want = new Set<Element>();
  if (top && top.panel.isConnected) {
    const doc = docOf(top.panel);
    const keep = [top.panel, ...onTop(top), ...ALWAYS_KEEP.map((id) => doc.getElementById(id)).filter((el): el is HTMLElement => !!el)];
    for (const el of outside(doc, keep)) want.add(el);
  }
  for (const el of Array.from(ours)) {
    if (!want.has(el)) {
      el.removeAttribute("inert");
      ours.delete(el);
    }
  }
  for (const el of want) {
    if (ours.has(el) || el.hasAttribute("inert")) continue;
    el.setAttribute("inert", "");
    ours.add(el);
  }
}

/** Something is open on top of the sheet (a dialog or popover outside it), or the event happened in a popover inside
 *  it (an InfoPop): that thing handles its own keys. */
function inTopLayerAbove(entry: Entry, target: EventTarget | null): boolean {
  if (onTop(entry).length) return true;
  if (!(target instanceof Element)) return false;
  return safeAll(entry.panel, ":popover-open").some((el) => el !== entry.panel && el.contains(target));
}

function onKeydown(event: KeyboardEvent): void {
  const top = stack[stack.length - 1];
  if (!top || event.isComposing) return;
  if (event.key === "Escape") {
    if (event.defaultPrevented || inTopLayerAbove(top, event.target)) return;
    // a shown popover inside the panel (an InfoPop) takes this Escape, wherever focus is: the browser closes it
    if (safeAll(top.panel, ":popover-open").some((el) => el !== top.panel)) return;
    event.preventDefault();
    event.stopPropagation();
    top.close();
    return;
  }
  if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
  if (inTopLayerAbove(top, event.target)) return;
  const items = tabbables(top.panel);
  const doc = docOf(top.panel);
  const active = doc.activeElement as HTMLElement | null;
  if (!items.length) {
    event.preventDefault();
    top.panel.focus({ preventScroll: true });
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const inside = !!active && top.panel.contains(active);
  if (!inside) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && (active === first || active === top.panel)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/** A dialog or popover opened or closed somewhere: lift it out of the inert page while it is open, or put it back.
 *  A modal dialog that opened while it was still inert could not take focus (showModal left it on <body>): give it
 *  its first control now. */
function onTopLayerChange(): void {
  const top = stack[stack.length - 1];
  if (!top) return;
  apply();
  const doc = docOf(top.panel);
  const active = doc.activeElement;
  if (active && active !== doc.body && !active.closest("[inert]")) return;
  const above = onTop(top).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.closest("[inert]"));
  const target = above[above.length - 1];
  if (target) (target.querySelector<HTMLElement>("[autofocus]") ?? tabbables(target)[0] ?? target).focus({ preventScroll: true });
}

function install(doc: Document): () => void {
  doc.addEventListener("keydown", onKeydown);
  // popovers fire `toggle` (it does not bubble: listen in the capture phase); dialogs change their `open` attribute
  doc.addEventListener("toggle", onTopLayerChange, true);
  const Observer = doc.defaultView?.MutationObserver;
  const observer = Observer ? new Observer(onTopLayerChange) : null;
  observer?.observe(doc.body, { attributes: true, attributeFilter: ["open"], subtree: true });
  return () => {
    doc.removeEventListener("keydown", onKeydown);
    doc.removeEventListener("toggle", onTopLayerChange, true);
    observer?.disconnect();
  };
}

function firstFocus(entry: Entry): HTMLElement {
  const chosen = entry.opts.initialFocus?.();
  if (chosen && entry.panel.contains(chosen)) return chosen;
  const auto = entry.panel.querySelector<HTMLElement>("[autofocus], [data-autofocus]");
  if (auto && isVisible(auto)) return auto;
  return tabbables(entry.panel)[0] ?? entry.panel;
}

/** Closes the sheet once it has been seen and is no more: a media query took it off the page. */
function closeUnseen(panel: HTMLElement, close: () => void): () => void {
  const Observer = docOf(panel).defaultView?.ResizeObserver;
  if (!Observer) return () => {};
  let seen = false;
  const observer = new Observer(() => {
    if (panel.getClientRects().length) seen = true;
    else if (seen && panel.isConnected) close();
  });
  observer.observe(panel);
  return () => observer.disconnect();
}

/** Open a modal sheet on `panel`. `close` is what Escape calls (it should end with `handle.release()`). */
export function openModalSheet(panel: HTMLElement, close: () => void, opts: ModalSheetOptions = {}): ModalSheetHandle {
  const doc = docOf(panel);
  const existing = stack.find((e) => e.panel === panel);
  if (existing) return handleFor(existing);
  const active = doc.activeElement as HTMLElement | null;
  const entry: Entry = {
    panel,
    close,
    opts,
    opener: active && active !== doc.body && !panel.contains(active) ? active : null,
    before: openUnder(panel),
    addedTabindex: false,
    unwatch: closeUnseen(panel, close),
  };
  if (!stack.length) teardown = install(doc);
  stack.push(entry);
  apply();
  const target = firstFocus(entry);
  if (target === panel && !panel.hasAttribute("tabindex")) {
    panel.tabIndex = -1;
    entry.addedTabindex = true;
  }
  target.focus({ preventScroll: true });
  return handleFor(entry);
}

function handleFor(entry: Entry): ModalSheetHandle {
  return {
    panel: entry.panel,
    release: () => release(entry),
  };
}

function release(entry: Entry): void {
  const at = stack.indexOf(entry);
  if (at < 0) return;
  stack.splice(at, 1);
  entry.unwatch();
  apply();
  if (!stack.length) {
    teardown?.();
    teardown = null;
  }
  if (entry.addedTabindex) entry.panel.removeAttribute("tabindex");
  if (entry.opts.restoreFocus === false) return;
  const doc = docOf(entry.panel);
  const now = doc.activeElement;
  // only when focus is nowhere in particular, still in the closed panel, or in something now hidden
  const lost = !now || now === doc.body || entry.panel.contains(now) || !!now.closest("[inert]");
  if (!lost) return;
  const usable = (el: HTMLElement | null | undefined): el is HTMLElement => !!el && el.isConnected && !el.closest("[inert]");
  const target = usable(entry.opener) ? entry.opener : entry.opts.fallbackFocus?.();
  if (usable(target)) target.focus({ preventScroll: true });
}

/** For tests: how many sheets are open. */
export function openSheetCount(): number {
  return stack.length;
}

/**
 * Vue wiring: the sheet is modal while `open` is true and `panel` is mounted. `close` is called on Escape; it must
 * set `open` to false. Returns nothing: the composable releases itself when `open` turns false, the panel leaves the
 * page, or the component unmounts.
 */
export function useModalSheet(
  panel: Ref<HTMLElement | null | undefined> | MaybeRefOrGetter<HTMLElement | null | undefined>,
  open: MaybeRefOrGetter<boolean>,
  close: () => void,
  opts: ModalSheetOptions = {},
): void {
  let handle: ModalSheetHandle | null = null;
  const stop = watch(
    () => [toValue(open), toValue(panel)] as const,
    ([isOpen, el]) => {
      if (handle && (!isOpen || el !== handle.panel)) {
        handle.release();
        handle = null;
      }
      if (isOpen && el && !handle) handle = openModalSheet(el, close, opts);
    },
    { flush: "post", immediate: true },
  );
  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      stop();
      handle?.release();
      handle = null;
    });
  }
}
