// Wuthering Tools+ — the calculator reopens on the section and the scroll you left (batch 31, audit ryan-02).
//
// Ryan's Calculator.vue starts on Character every time: Echoes → Inventory → back, or a reload, cost two presses on a
// phone and the scroll. This tab remembers the section and how far it was scrolled (sessionStorage, so two tabs do not
// fight and a new tab starts clean) and puts them back when the calculator opens with no section in its address. With
// another character chosen meanwhile the section comes back, at its top.
import { onBeforeUnmount, onMounted, watch, type Ref } from "vue";
import { useCharacterStore } from "../../stores/character";

export const PLACE_KEY = "wtplus:calculator:place";
/** The scroll is put back as soon as the page is long enough again; the sections fill in over a moment. */
export const RESTORE_LIMIT_MS = 3000;
const PANEL = ".calculations__screens";
/** Stats & Damages is a section of its own on a phone only. */
const PHONE_ONLY = "results";

export interface CalculatorPlace {
  screen: string;
  character: string;
  /** the page's scroll (a phone) */
  page: number;
  /** the section panel's own scroll (a desktop) */
  panel: number;
}

export function readPlace(raw: string | null): CalculatorPlace | null {
  try {
    const p = JSON.parse(raw ?? "null") as Partial<CalculatorPlace> | null;
    if (!p || typeof p.screen !== "string") return null;
    const px = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);
    return { screen: p.screen, character: typeof p.character === "string" ? p.character : "", page: px(p.page), panel: px(p.panel) };
  } catch {
    return null;
  }
}

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null; // storage switched off: the calculator opens on Character, as before
  }
}

/** `addressed`: the address names a section, which wins over the remembered one. */
export function useCalculatorPlace(changeScreen: (screen: string) => void, curScreen: Ref<string>, known: readonly string[], addressed: boolean): void {
  const store = storage();
  if (!store) return;
  const characters = useCharacterStore();
  const place: CalculatorPlace = { screen: curScreen.value, character: "", page: 0, panel: 0 };
  let restoring: ReturnType<typeof setInterval> | undefined;
  let saving: ReturnType<typeof setTimeout> | undefined;

  const save = (): void => {
    clearTimeout(saving);
    saving = undefined;
    try {
      store.setItem(PLACE_KEY, JSON.stringify({ ...place, character: String(characters.activeCharacter ?? "") }));
    } catch {
      // a full browser: nothing to remember it with
    }
  };
  const onScroll = (event: Event): void => {
    if (restoring !== undefined) return;
    const el = event.target;
    if (el === document) place.page = window.scrollY;
    else if (el instanceof Element && el.matches(PANEL)) place.panel = el.scrollTop;
    else return;
    saving ??= setTimeout(save, 200);
  };
  const HANDS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  const endRestore = (): void => {
    clearInterval(restoring);
    restoring = undefined;
    for (const type of HANDS) window.removeEventListener(type, endRestore, true);
  };
  const restoreScroll = (to: CalculatorPlace): void => {
    if (!to.page && !to.panel) return;
    const since = Date.now();
    // kept on record while it is put back: the calculator mounts twice after a visit, and the second one reads it too
    Object.assign(place, { page: to.page, panel: to.panel });
    save();
    restoring = setInterval(() => {
      const panel = document.querySelector(PANEL);
      if (to.page) window.scrollTo({ top: to.page, behavior: "instant" });
      if (panel && to.panel) panel.scrollTop = to.panel;
      const there = Math.abs(window.scrollY - to.page) < 2 && Math.abs((panel?.scrollTop ?? 0) - to.panel) < 2;
      // a little longer once there: a block above may still grow
      if (Date.now() - since > (there ? 600 : RESTORE_LIMIT_MS)) endRestore();
    }, 50);
    // the player's own hand always wins
    for (const type of HANDS) window.addEventListener(type, endRestore, { capture: true, passive: true });
  };

  // the section changed: a new one starts at its top (Calculator.vue scrolls it there)
  watch(curScreen, (screen) => {
    endRestore();
    Object.assign(place, { screen, page: 0, panel: 0 });
    save();
  }, { flush: "sync" });

  onMounted(() => {
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    if (addressed) {
      // Character is the section he starts on, so nothing changes for the watcher above: without this a reload (or the
      // second mount, the address already cleaned) went back to the section of the visit before
      save();
      return;
    }
    const saved = readPlace(store.getItem(PLACE_KEY));
    if (!saved) return;
    const phone = window.matchMedia?.("(max-width: 767px)").matches === true;
    if (!known.includes(saved.screen) && !(saved.screen === PHONE_ONLY && phone)) return;
    if (saved.screen !== curScreen.value) changeScreen(saved.screen);
    if (saved.character === String(characters.activeCharacter ?? "")) restoreScroll(saved);
  });
  onBeforeUnmount(() => {
    document.removeEventListener("scroll", onScroll, true);
    if (saving !== undefined) save();
    endRestore();
  });
}
