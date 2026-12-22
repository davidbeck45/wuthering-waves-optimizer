// Wuthering Tools+ — a link to one calculator section: `/?screen=optimizer` opens the calculator on its Optimizer.
// Ryan's Calculator.vue keeps the open section in `curScreen` (it starts on "character", no deep link) and /optimizer
// redirects to `/` (main.ts), so the palette's "optimizer" landed on Character (2026-11-02 core audit L8). Calculator.vue
// calls `useCalculatorScreenLink(changeScreen, …)` (one hook line); the palette's section rows (paletteItems.ts
// SECTION_PAGES) link here. The query is dropped once applied, so switching sections afterwards leaves a clean `/`.
// With no section in the address the calculator reopens where this tab left it (calculatorPlace.ts), and the same hook
// line starts the wait for the headline damage (../calculator/heroSettling.ts) and what plus does to the screen while
// it shows (../calculator/onScreen.ts).
import { onBeforeUnmount, onMounted, watch, type Ref } from "vue";
import { useRoute, useRouter, type LocationQuery } from "vue-router";
import { resolveLiveResultBarTarget, type LiveResultBarDamageType } from "../../calculator/liveResultBar";
import { useToast } from "../../composables/useToast";
import { useCharacterStore } from "../../stores/character";
import { useHeroSettling } from "../calculator/heroSettling";
import { closeSheet, sheetUp } from "../calculator/damageSheet";
import { startCalculatorScreen } from "../calculator/onScreen";
import { installSheetBackGuard } from "./askBackGuard";
import { useCalculatorPlace } from "./calculatorPlace";

/** Calculator.vue's section keys (Ryan's CALCULATOR_SECTIONS) a link may open, in both UIs. Not "results" (Stats &
 *  Damages is a phone-only section in v3; on a desktop the stats sit beside every section) nor classic's
 *  "constellations" (v3 hides it). */
export const CALCULATOR_SCREENS = ["character", "weapon", "echoes", "party", "enemy", "optimizer", "rotations", "custom-buffs", "build-card"] as const;
export type CalculatorScreen = (typeof CALCULATOR_SCREENS)[number];

const ALIASES: Record<string, CalculatorScreen> = {
  team: "party",
  "team-buffs": "party",
  buildcard: "build-card",
  card: "build-card",
  "custom-buff": "custom-buffs",
  rotation: "rotations",
};

/** The section a `?screen=` value names, or null for anything else (an unknown value opens nothing). */
export function calculatorScreenOf(value: unknown): CalculatorScreen | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase();
  if ((CALCULATOR_SCREENS as readonly string[]).includes(key)) return key as CalculatorScreen;
  return ALIASES[key] ?? null;
}

/** What a calculator route asks for: its `?screen=`, else the optimizer when the address was the old /optimizer. */
export function requestedScreen(query: LocationQuery, redirectedFromPath?: string | null): CalculatorScreen | null {
  return calculatorScreenOf(query.screen) ?? (redirectedFromPath === "/optimizer" ? "optimizer" : null);
}

/** What Calculator.vue's setup hands over to have its headline damage wait until it is final. */
export interface CalculatorHero {
  character: Ref<string>;
  isLoading: Ref<boolean>;
  weaponIn: Ref<boolean>;
  target: Ref<string | null>;
  damageType: Ref<string>;
  /** Ryan's `reactive({})` with the figures under `.value` */
  damages: { value?: Record<string, unknown> };
  stats: Ref<Record<string, number>>;
}

export function useCalculatorScreenLink(changeScreen: (screen: string) => void, curScreen?: Ref<string>, hero?: CalculatorHero): void {
  if (hero) {
    const characters = useCharacterStore();
    const { showToast } = useToast();
    useHeroSettling({
      character: hero.character,
      isLoading: hero.isLoading,
      weaponIn: hero.weaponIn,
      weaponHeld: () => !!(characters.characters as Record<string, { weapon?: string } | undefined>)[hero.character.value]?.weapon,
      figure: () =>
        resolveLiveResultBarTarget(hero.target.value, hero.damages.value, hero.stats.value, hero.damageType.value as LiveResultBarDamageType)?.value ?? null,
      withoutWeapon: () => showToast("This damage is without the weapon: its data has not loaded. If it stays like this, reload the page.", "warning", 15000),
    });
    let stop = (): void => {};
    onMounted(() => {
      stop = startCalculatorScreen(() => ({
        minStats: (characters.characters as Record<string, { optimizer?: { minStats?: unknown } } | undefined>)[hero.character.value]?.optimizer?.minStats,
        stats: hero.stats.value,
      }));
    });
    onBeforeUnmount(() => stop());
  }
  const route = useRoute();
  const router = useRouter();
  if (!route || !router) return; // mounted without a router (a unit test of Ryan's component): nothing to read
  if (hero) onBeforeUnmount(installSheetBackGuard(router, { sheetOpen: () => sheetUp.value, close: closeSheet }));
  if (curScreen) {
    // Ryan's own ?section= links are read (and dropped) right after this line in his setup
    const addressed = !!requestedScreen(route.query, route.redirectedFrom?.path) || route.query.section !== undefined;
    useCalculatorPlace(changeScreen, curScreen, CALCULATOR_SCREENS, addressed);
  }
  const apply = (): void => {
    const screen = requestedScreen(route.query, route.redirectedFrom?.path);
    if (screen) changeScreen(screen);
    if (route.query.screen === undefined) return;
    const query = { ...route.query };
    delete query.screen;
    void router.replace({ path: route.path, query, hash: route.hash });
  };
  onMounted(apply);
  // the palette on the calculator itself: the same page, a new query
  watch(
    () => route.query.screen,
    (value) => {
      if (value !== undefined) apply();
    },
  );
}
