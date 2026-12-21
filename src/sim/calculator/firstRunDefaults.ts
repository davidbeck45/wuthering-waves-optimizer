// Wuthering Tools+ — two first-run defaults for Ryan's calculator pickers (audit calc-08, calc-09; batch 21).
//
// 1. On a phone his pickers open with the filter panel expanded (useFilterPanelOpen: `?? true`): half the dialog is
//    filters and the first echo sits below the fold. When a phone opens a picker and the player never toggled that
//    panel, the panel starts closed. That closed state is a default, not a choice: it is written only while the
//    picker is open and taken out again when the picker closes (or the page goes away), so a desktop, or the same
//    browser at desktop width, still opens with Ryan's open panel. Only the player's own press on "Filters" stays.
// 2. The echo picker (Browse on an echo slot) opens in "Inventory order"; "Sort: Damage impact" exists but nobody
//    finds it. On a desktop, when a character has no saved echo-picker filters at all, it starts on damage impact.
//    Not on a phone: scoring 258 echoes takes about 8 s there (412 px, CPU slowed 4x), and the list would re-order
//    under the finger when the scores land. While the impact sort is still being worked out the list is held
//    (calculator.css § 7), wherever it was chosen.
//
// Both write through the settings store only where nothing is saved, so a choice the player made always wins, and
// both run on the press that opens a picker (a capture-phase listener on the document), so nothing loads on other
// pages. Ryan's files are not touched: the stores and keys used here are the ones his composables read.

/** The filter panels of the calculator's pickers (AppFilterPanel `panel-key`s). */
export const PHONE_CLOSED_PANELS = [
  "calculator-characters",
  "workspace-echoes",
  "workspace-weapons",
  "calculator-echoes",
  "calculator-weapons",
] as const;

/** Presses that open one of those pickers. */
export const PICKER_OPENERS = [
  "[data-test-echo-item-browse]",
  "[data-test-workspace-avatar]", // the command bar's portrait; its title follows the chosen language
  "[data-test-workspace-weapon-browse]",
  "[data-test-workspace-weapon-open-browser]",
  "[data-test-workspace-weapon-open-browser-empty]",
].join(", ");

const ECHO_BROWSE = "[data-test-echo-item-browse]";

/** Below this width a picker is a full-screen sheet and its filter panel takes half of it. */
export const PHONE_QUERY = "(max-width: 767px)";

type Config = {
  filterPanelsOpen?: Record<string, unknown>;
  characterFilters?: Record<string, Record<string, unknown> | undefined>;
} | null | undefined;

/** The filterPanelsOpen entries to write: every listed panel the player never toggled, closed. Null when none. */
export function closedPanelsPatch(config: Config): Record<string, boolean> | null {
  const saved = config?.filterPanelsOpen;
  const patch: Record<string, boolean> = {};
  for (const key of PHONE_CLOSED_PANELS) {
    if (typeof saved?.[key] !== "boolean") patch[key] = false;
  }
  return Object.keys(patch).length ? patch : null;
}

/** True when this character has no saved echo-picker filters, so the impact sort may be the starting point. */
export function wantsImpactSort(config: Config, character: string | null | undefined): boolean {
  if (!character) return false;
  return config?.characterFilters?.[character]?.echoBrowser === undefined;
}

export type FirstRunStores = {
  config: () => Config;
  addToConfig: (data: Record<string, unknown>) => void;
  setCharacterFilters: (character: string, surface: "echoBrowser", filters: Record<string, unknown>) => void;
  activeCharacter: () => string | null | undefined;
  emptyEchoFilters: () => Record<string, unknown>;
  /** Takes the listed panels' entries out again where they still hold the default `false`. */
  removePanels: (keys: string[]) => void;
};

/** What one press on an opener writes. Returns the panel keys it closed as a default (to take out again). */
export function applyFirstRunDefaults(target: Element, stores: FirstRunStores, isPhone: boolean): string[] {
  let closed: string[] = [];
  if (isPhone) {
    const patch = closedPanelsPatch(stores.config());
    if (patch) {
      stores.addToConfig({ filterPanelsOpen: patch });
      closed = Object.keys(patch);
    }
  }
  if (!isPhone && target.closest(ECHO_BROWSE)) {
    const character = stores.activeCharacter();
    if (character && wantsImpactSort(stores.config(), character)) {
      stores.setCharacterFilters(character, "echoBrowser", { ...stores.emptyEchoFilters(), sortBy: "impact" });
    }
  }
  return closed;
}

async function realStores(): Promise<FirstRunStores> {
  const [{ useSettingsStore }, { useCharacterStore }, { EMPTY_ECHO_BROWSER_FILTERS }] = await Promise.all([
    import("../../stores/settings"),
    import("../../stores/character"),
    import("../../composables/useEchoBrowserFilters"),
  ]);
  const settings = useSettingsStore();
  const characters = useCharacterStore();
  return {
    config: () => settings.config as Config,
    addToConfig: (data) => settings.addToConfig(data),
    setCharacterFilters: (character, surface, filters) => settings.setCharacterFilters(character, surface, filters),
    activeCharacter: () => characters.activeCharacter as string,
    emptyEchoFilters: () => structuredClone(EMPTY_ECHO_BROWSER_FILTERS) as unknown as Record<string, unknown>,
    removePanels: (keys) => {
      const panels = (settings.config as Config)?.filterPanelsOpen;
      if (!panels) return;
      for (const key of keys) if (panels[key] === false) delete panels[key];
    },
  };
}

/** On <html> from an echo picker press on a desktop until its first-run sort is written. */
export const SORT_PENDING = "data-plus-echo-sort-pending";
/** A filter panel's toggle inside an open dialog: what the defaults wait for, to know the picker is up or gone. */
const OPEN_PANEL = "dialog[open] [data-test-filter-panel-toggle]";
/** If no picker shows up after the press, the default is taken out after this long. */
export const UNUSED_DEFAULT_MS = 15_000;

/** Installed once from installCalculatorPlus(). Returns its undo. */
export function installFirstRunDefaults(
  doc: Document | undefined = typeof document === "undefined" ? undefined : document,
  stores: () => Promise<FirstRunStores> = realStores,
): () => void {
  if (!doc) return () => {};
  const view = doc.defaultView;
  // The panel keys this device closed as a default and has not yet taken out, and the stores that wrote them.
  const pending = new Set<string>();
  let held: FirstRunStores | null = null;
  let observer: MutationObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shown = false;

  const settle = () => {
    observer?.disconnect();
    observer = null;
    clearTimeout(timer);
    shown = false;
    if (held && pending.size) held.removePanels([...pending]);
    pending.clear();
  };

  const watchPicker = () => {
    if (observer || !view?.MutationObserver) return;
    observer = new view.MutationObserver(() => {
      const open = doc.querySelector(OPEN_PANEL) !== null;
      if (open) {
        shown = true;
        clearTimeout(timer);
      } else if (shown) settle();
    });
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
    timer = setTimeout(() => {
      if (!shown) settle();
    }, UNUSED_DEFAULT_MS);
  };

  const onPress = (event: Event) => {
    const el = event.target instanceof Element ? event.target : null;
    // The player's own press on a "Filters" toggle: whatever it writes for its panel is a choice and stays.
    if (el?.closest("[data-test-filter-panel-toggle]") && pending.size && held) {
      const s = held;
      setTimeout(() => {
        const saved = s.config()?.filterPanelsOpen;
        for (const key of [...pending]) if (saved?.[key] !== false) pending.delete(key);
      }, 0);
      return;
    }
    const target = el?.closest(PICKER_OPENERS);
    if (!target) return;
    const isPhone = !!view?.matchMedia?.(PHONE_QUERY).matches;
    // On a desktop the echo picker may switch to the impact sort once the stores answer, which can be after it is
    // on screen: hold its list until then (calculator.css § 12), so it never re-orders under a press.
    const root = doc.documentElement;
    const holdSort = !isPhone && !!target.closest(ECHO_BROWSE);
    if (holdSort) root.setAttribute(SORT_PENDING, "");
    stores()
      .then((s) => {
        const closed = applyFirstRunDefaults(target, s, isPhone);
        if (!closed.length) return;
        held = s;
        for (const key of closed) pending.add(key);
        watchPicker();
      })
      .catch(() => {})
      .finally(() => {
        if (holdSort) root.removeAttribute(SORT_PENDING);
      });
  };
  const onHide = () => settle();
  doc.addEventListener("click", onPress, true);
  view?.addEventListener("pagehide", onHide);
  return () => {
    settle();
    doc.removeEventListener("click", onPress, true);
    view?.removeEventListener("pagehide", onHide);
  };
}
