// Wuthering Tools+ — two first-run defaults for Ryan's calculator pickers (audit calc-08, calc-09; batch 21).
//
// 1. On a phone his pickers open with the filter panel expanded (useFilterPanelOpen: `?? true`): half the dialog is
//    filters and the first echo sits below the fold. When a phone opens a picker and the player never toggled that
//    panel, the panel starts closed. The "Filters" button shows the active count, and opening it is remembered.
// 2. The echo picker (Browse on an echo slot) opens in "Inventory order"; "Sort: Damage impact" exists but nobody
//    finds it. When a character has no saved echo-picker filters at all, it starts on damage impact.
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
  '[title="Choose a different character"]',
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
};

/** What one press on an opener writes. Exported for the test. */
export function applyFirstRunDefaults(target: Element, stores: FirstRunStores, isPhone: boolean): void {
  if (isPhone) {
    const patch = closedPanelsPatch(stores.config());
    if (patch) stores.addToConfig({ filterPanelsOpen: patch });
  }
  if (target.closest(ECHO_BROWSE)) {
    const character = stores.activeCharacter();
    if (character && wantsImpactSort(stores.config(), character)) {
      stores.setCharacterFilters(character, "echoBrowser", { ...stores.emptyEchoFilters(), sortBy: "impact" });
    }
  }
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
  };
}

/** Installed once from installCalculatorPlus(). Returns its undo. */
export function installFirstRunDefaults(
  doc: Document | undefined = typeof document === "undefined" ? undefined : document,
  stores: () => Promise<FirstRunStores> = realStores,
): () => void {
  if (!doc) return () => {};
  const onPress = (event: Event) => {
    const target = event.target instanceof Element ? event.target.closest(PICKER_OPENERS) : null;
    if (!target) return;
    const view = doc.defaultView;
    const isPhone = !!view?.matchMedia?.(PHONE_QUERY).matches;
    stores()
      .then((s) => applyFirstRunDefaults(target, s, isPhone))
      .catch(() => {});
  };
  doc.addEventListener("click", onPress, true);
  return () => doc.removeEventListener("click", onPress, true);
}
