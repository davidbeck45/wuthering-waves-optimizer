<template>
  <!-- Wuthering Tools+ shell: the "Ask" button, the Claude panel, AI settings and the command palette. Mounted once
  from App.vue inside the app (Pinia, router, toasts, useConfirm all work). The panel, the palette and the settings
  dialog are async chunks loaded the first time they open, so the main bundle only carries this file and the light
  assistant state. -->
  <button
    v-if="showAskButton"
    type="button"
    class="wt-ask-button btn btn-primary fixed z-[55] h-12 min-h-12 gap-2 rounded-full pl-4 pr-5 text-base font-semibold normal-case shadow-lg shadow-primary/25"
    :title="`Ask Claude about your account (${modKey}+J)`"
    aria-label="Ask Claude"
    data-test-ai-open
    @click="assistant.open()">
    <span class="relative inline-flex size-5 items-center justify-center">
      <span v-if="assistant.state.busy" class="loading loading-spinner loading-sm" aria-hidden="true"></span>
      <svg v-else viewBox="0 0 24 24" class="size-5" fill="currentColor" aria-hidden="true"><path :d="SPARKLE" /></svg>
    </span>
    <span>Ask</span>
    <kbd class="wt-ask-button__kbd ml-1 hidden rounded border border-primary-content/30 px-1.5 font-mono text-[0.72rem] font-medium leading-5 opacity-80 lg:inline">{{ modKey }} J</kbd>
  </button>

  <!-- a page's code is loading (routeProgress.ts): a thin bar at the top, not over a dialog -->
  <div v-if="(routeBusy || fileBusy) && !modalOpen" class="wt-route-progress" role="progressbar" :aria-label="routeBusy ? 'Loading the page' : 'Loading the resonator'" data-test-route-progress><span></span></div>
  <AssistantPanel v-if="panelMounted" />
  <AiSettingsDialog v-if="assistant.state.settingsOpen" @close="assistant.closeSettings()" />
  <CommandPalette v-if="assistant.state.paletteOpen" @close="assistant.setPaletteOpen(false)" />
  <ShareSheetHost v-if="shareRequest" />
  <AnatomySheetHost v-if="anatomyRequest" />
  <WelcomeCard v-if="showWelcome" @dismiss="hideWelcome" />
  <!-- the loading frame, kept up until the first page's own code has arrived (perf/BootHold.vue) -->
  <BootHold />
  <!-- a page whose code could not be fetched: said out loud, with a way to try again (perf/pageLoad.ts) -->
  <PageLoadError />
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { useInventoryStore } from "../../stores/inventory";
import { useToast } from "../../composables/useToast";
import { installImportGuard } from "../buildHistory/importGuard";
import { installAutoBackup } from "../backup/install";
import { installCrossTabSync, type SyncedStore } from "../storage/crossTabSync";
import { installStarTwins, type StarStore } from "../presets/starredPresets";
import { noticeRefusedWrites } from "../storage/persistGuard";
import { installDeleteWatch } from "../storage/deleteAccount";
import { getCharacterRosterDisplayName } from "../../characters/characters";
import { setAssistantPageProvider, useAssistant } from "../ai/useAssistant";
import { pageTitleOf } from "./paletteItems";
import { noteRecentPage } from "./recentPages";
import { dressConfirmDialog } from "../a11y/confirmDialog";
import { installAskBackGuard, installSheetBackGuard } from "./askBackGuard";
import { installStaleCloseGuard } from "./staleClose";
import { installToastAnnouncer } from "./toastAnnouncer";
import { installRouteFocus } from "./routeFocus";
import { installHashLanding } from "./hashLanding";
import { installDropdownEscape } from "./dropdownEscape";
import { installArriving } from "./arriving";
import { fileBusy, installRouteProgress } from "./routeProgress";
import { closeChromeDropdown, closePlusMenus, openChromeDropdown, openPlusMenu } from "./overlayBack";
import { installConfirmRouteGuard } from "./confirmRouteGuard";
import { anyModalOpen, modKeyLabel } from "./shellDom";
import { askInRail, DOCKED_CLASS, DOCK_MIN_WIDTH, rememberDocked, shouldDock, wasDocked } from "./askDock";
import { TEAMS_ACTIVE_KEY } from "./navigation";
import { shareRequest } from "../share/shareRequest";
import { anatomyRequest } from "../anatomy/anatomyRequest";
import { asksForResonator, openResonatorPicker } from "./resonatorPicker";
import { dismissWelcome, isNewVisitor, welcomeAllowed, welcomeDismissed } from "./welcome";
import { foldPageFilters, installInventoryPagerJump } from "./inventoryPager";
import { useSettingsStore } from "../../stores/settings";
import { isV3UiEnabled } from "../../utils/uiVersion";
import { PLUS_PAGES } from "./plusPages";
import { focusReturn, installSkipLink, isPlusPath, markMain, setPlusScope } from "../a11y/shellA11y";
import { installAnnouncer } from "../a11y/announcer";
import { installEquipFocus } from "../a11y/equipCountdown";
import { installCalculatorPlus } from "../calculator/install";
import BootHold from "../perf/BootHold.vue";
import PageLoadError from "../perf/PageLoadError.vue";
import { failedPage, panelFailureText, shellPanel, watchFailedPages } from "../perf/pageLoad";

// Each loads when it first opens. One whose file could not be fetched closes again and says so, and the next press
// asks for it afresh (perf/pageLoad.ts).
const panelFailed = (what: string, close: () => void) => (times: number): void => {
  close();
  useToast().showToast(panelFailureText(what, times), "error", 8000);
};
const AssistantPanel = shellPanel(() => import("../ai/ui/AssistantPanel.vue"), panelFailed("Ask", () => {
  panelMounted.value = false;
  assistant.close();
}));
const AiSettingsDialog = shellPanel(() => import("../ai/ui/AiSettingsDialog.vue"), panelFailed("The assistant's settings", () => assistant.closeSettings()));
const CommandPalette = shellPanel(() => import("./CommandPalette.vue"), panelFailed("The search", () => assistant.setPaletteOpen(false)));
const ShareSheetHost = shellPanel(() => import("../share/ShareSheetHost.vue"), panelFailed("The share sheet", () => (shareRequest.value = null)));
const AnatomySheetHost = shellPanel(() => import("../anatomy/AnatomySheetHost.vue"), panelFailed("This breakdown", () => (anatomyRequest.value = null)));
const WelcomeCard = shellPanel(() => import("./WelcomeCard.vue"), () => {}); // a card nobody asked for: nothing to say

const SPARKLE = "M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9L12 2.5zm6.5 11.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6z";

// a Delete your data pressed in another tab reaches this one: its own copies go before any page reads them
installDeleteWatch();
const assistant = useAssistant();
const route = useRoute();
const characterStore = useCharacterStore();
const teamStore = useTeamRotationsStore();
const inventoryStore = useInventoryStore();
// build history: a version of every build a Settings import is about to replace (src/sim/buildHistory/importGuard.ts)
installImportGuard({ character: characterStore as never, inventory: inventoryStore as never });
// automatic backups: one a day when something changed, kept in this browser (src/sim/backup/); the code loads later
const stopAutoBackup = installAutoBackup();
// two tabs on one account stay one account, and a write the browser refused is said out loud (src/sim/storage/)
installCrossTabSync([characterStore, inventoryStore, teamStore] as unknown as SyncedStore[]);
// a starred stock team is kept under its old and new name, and both move together (src/sim/presets/starredPresets.ts)
installStarTwins(teamStore as unknown as StarStore);
noticeRefusedWrites((text) => useToast().showToast(text, "error", 12000));
installConfirmRouteGuard(useRouter());
if (typeof document !== "undefined") installStaleCloseGuard();
// the sheet's width rule is AssistantPanel.vue's `phoneQuery`
installAskBackGuard(useRouter(), { sheetOpen: () => assistant.state.open && window.matchMedia("(max-width: 767px)").matches, close: () => assistant.close() });
const routeBusy = ref(false);
// Back closes the palette, the Tools+ menu and Ryan's dropdowns in the chrome, and any route change closes them too:
// none of them stays open over the next page (overlayBack.ts)
{
  const router = useRouter();
  installSheetBackGuard(router, { sheetOpen: () => assistant.state.paletteOpen, close: () => assistant.setPaletteOpen(false) });
  // The menu and the dropdowns are DOM state: a tick on every <details> toggle and focus move lets the guard's watch see
  // them open, so the tap that opens one pads the history on the visit's first page too (sheetHistory.ts), and Back
  // there closes it instead of leaving the site.
  const domTick = ref(0);
  if (typeof document !== "undefined") {
    const bump = (): void => {
      domTick.value++;
    };
    document.addEventListener("toggle", bump, true);
    document.addEventListener("focusin", bump);
    document.addEventListener("focusout", bump);
  }
  installSheetBackGuard(router, { sheetOpen: () => domTick.value >= 0 && typeof document !== "undefined" && openPlusMenu(document) !== null, close: () => closePlusMenus(document) });
  installSheetBackGuard(router, {
    sheetOpen: () => domTick.value >= 0 && typeof document !== "undefined" && openChromeDropdown(document) !== null,
    close: () => closeChromeDropdown(document),
  });
  router.afterEach((to, from) => {
    // not the visit's first page (no `from`): Ctrl+K pressed while that page's code loads must not be undone by its arrival
    if (!from.matched.length || to.path === from.path || typeof document === "undefined") return;
    if (assistant.state.paletteOpen) assistant.setPaletteOpen(false);
    closePlusMenus(document);
  });
  // the bottom bar does not slide in over the page that arrives (arriving.ts)
  if (typeof document !== "undefined") installArriving(router, document.documentElement);
  // the pages opened last lead the empty search list (recentPages.ts): the ones it can name, by their route
  router.afterEach((to) => {
    const path = to.matched[0]?.path;
    if (path && pageTitleOf(path)) noteRecentPage(path);
  });
  // a move to another page focuses its heading and says its name (routeFocus.ts)
  installRouteFocus(router, { title: pageTitleOf });
  // a #hash target lands under the fixed header, not behind it (hashLanding.ts)
  installHashLanding(router);
  // a thin bar while a page's code loads (routeProgress.ts)
  installRouteProgress(router, (on) => (routeBusy.value = on));
  // a page whose code never arrived (perf/pageLoad.ts)
  watchFailedPages(router, { titleOf: pageTitleOf });
}
const modKey = modKeyLabel();

// "New here?" on the calculator for a browser with nothing of its own yet (welcome.ts); gone for good once dismissed.
// Not before the first navigation has ended: until then the route is the router's start location, whose path is "/"
// whatever address was opened, so the card mounted for a new visitor on every first address, under the loading frame
// (same layer, earlier in the template): unseen, its three links in the Tab order and read out, and the Ask button
// lifted over a card nobody saw until the page landed. A real route has at least one matched record.
const welcomeHidden = ref(welcomeDismissed() || !welcomeAllowed());
const showWelcome = computed(
  () =>
    !welcomeHidden.value &&
    route.matched.length > 0 &&
    route.path === "/" &&
    !assistant.state.open &&
    isNewVisitor(characterStore.characters as Record<string, { weapon?: unknown }>, inventoryStore.echoes as unknown[]),
);
function hideWelcome(): void {
  welcomeHidden.value = true;
  dismissWelcome();
}
// "Build your first resonator" (resonatorPicker.ts): the word goes off the address, so neither a reload nor Back opens the
// picker again, and the card that offers the same step does not stand over it
{
  const router = useRouter();
  watch(
    () => route.fullPath,
    () => {
      if (!asksForResonator(route)) return;
      hideWelcome();
      const { choose: _, ...query } = route.query;
      void router.replace({ path: "/", query, hash: route.hash });
      openResonatorPicker();
    },
    { immediate: true },
  );
}

// the panel stays mounted once opened (its scroll position and open tool rows survive a close)
const panelMounted = ref(false);
watch(
  () => assistant.state.open,
  (open) => {
    if (open) panelMounted.value = true;
  },
  { immediate: true },
);

// the Ask button steps aside while any modal dialog or bottom sheet is open, and on the v3 desktop rail, which has its
// own Ask item (askDock.ts)
const modalOpen = ref(false);
// In the v3 screens it also waits for the first page. Each page draws the nav itself, and v3's nav carries Ask
// (askDock.ts): drawn at once, the floating button stood over the loading frame and left again when the header or the
// rail arrived. That was every page with its own chunk, on a desktop since the rail's Ask (2026-11-03) and on a phone
// since the header's (2026-11-23), and "/" too since the calculator became a chunk (batch 21). Measured per frame on
// the production build after the push (2026-12-06): on all 38 addresses in each of the four v3 windows whose nav has
// an Ask, on screen for 0.03 to 0.3 s on this machine; 0.3 to 0.7 s with the CPU slowed four times ("/" and /teams at
// 412 px); 2.4 s on /teams in one load with a slow network as well.
// The router's first navigation is what perf/BootHold.vue waits for; a tick later the page's nav has mounted and
// raised askInRail, so with a header or a rail the floating button is never drawn, and in a short v3 window, whose
// rail has no room for Ask, it arrives with the page. A first navigation that fails counts too.
// The cost: while the first page's code is still on its way, the v3 screens have no Ask to press (Ctrl/Cmd+J still
// opens the panel). Before, the floating one stood there for that wait, and left.
// The classic screens have no Ask in the nav: there the floating button is drawn at once, as before.
const firstPageIn = ref(false);
const markFirstPage = (): void => void nextTick(() => (firstPageIn.value = true));
void useRouter().isReady().then(markFirstPage, markFirstPage);
const settingsStore = useSettingsStore();
const awaitsNav = computed(() => !firstPageIn.value && isV3UiEnabled(settingsStore));
const showAskButton = computed(() => !awaitsNav.value && !failedPage.value?.first && !assistant.state.open && !modalOpen.value && !askInRail.value);
let observer: MutationObserver | null = null;
// a timer, not requestAnimationFrame: rAF never fires in a background tab or headless Electron (Cypress)
let pendingSync: ReturnType<typeof setTimeout> | null = null;
function syncModal(): void {
  if (pendingSync) return;
  pendingSync = setTimeout(() => {
    pendingSync = null;
    modalOpen.value = anyModalOpen(document);
    dressConfirmDialog(document);
  }, 30);
}

function openTeamName(): string | null {
  // /build-team?team=<id>: the saved team the plan is for
  if (route.path === "/build-team" && typeof route.query.team === "string") {
    const team = (teamStore.teams as Array<{ id: string; name?: string }>).find((t) => t.id === route.query.team);
    return team ? team.name || "(unnamed team)" : null;
  }
  if (route.path !== "/teams") return null;
  try {
    const id = sessionStorage.getItem(TEAMS_ACTIVE_KEY);
    const team = id ? (teamStore.teams as Array<{ id: string; name?: string }>).find((t) => t.id === id) : null;
    return team ? team.name || "(unnamed team)" : null;
  } catch {
    return null;
  }
}

setAssistantPageProvider(() => {
  const key = (characterStore.activeCharacter as string) || null;
  return {
    path: route.fullPath,
    title: pageTitleOf(route.path),
    activeCharacterKey: route.path === "/" ? key : null,
    activeCharacterName: key ? getCharacterRosterDisplayName(key) : null,
    openTeam: openTeamName(),
  };
});

function onKeydown(event: KeyboardEvent): void {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (mod && !event.altKey && !event.shiftKey && key === "k") {
    event.preventDefault();
    event.stopPropagation();
    assistant.setPaletteOpen(!assistant.state.paletteOpen);
    return;
  }
  if (mod && !event.altKey && !event.shiftKey && key === "j") {
    event.preventDefault();
    event.stopPropagation();
    if (assistant.state.paletteOpen) assistant.setPaletteOpen(false);
    assistant.toggle();
    return;
  }
  if (event.key === "Escape" && assistant.state.open && !anyModalOpen(document)) {
    // from inside the panel, or from nowhere in particular — an Esc meant for something on the page stays there
    const target = event.target as HTMLElement | null;
    const inPanel = !!target?.closest?.("[data-test-ai-panel]");
    if (inPanel || !target || target === document.body) {
      event.stopPropagation();
      assistant.close();
    }
  }
}

// plus pages get a11y.css's contrast floor (html[data-wt-plus]); every page's RouterView box is its main landmark.
// The matched record's path, not route.path: the router also serves /account/ and /Account, which lost the scope
// (and /rankings/ got a second main landmark around Riley's).
const PLUS_PATHS = PLUS_PAGES.map((p) => p.path);
watch(
  () => [route.matched[0]?.path ?? route.path, route.name] as const,
  ([path, name]) => {
    if (typeof document === "undefined") return;
    setPlusScope(document, isPlusPath(path, PLUS_PATHS, name === "NotFoundView"));
    void nextTick(() => markMain(document, path));
  },
  { immediate: true },
);

// the Ask panel gives focus back (a11y audit M5): to what had it when the panel opened, else the Ask button, which is
// re-rendered once the panel closes. `sync`: read the opener before the panel's own focus watcher moves it.
const askFocus = focusReturn();
const inAskPanel = (el: Element): boolean => !!el.closest("[data-test-ai-panel]");
watch(
  () => assistant.state.open,
  (open) => {
    if (typeof document === "undefined") return;
    if (open) askFocus.remember(document, inAskPanel);
    else void nextTick(() => setTimeout(() => askFocus.restore(document, inAskPanel, () => document.querySelector<HTMLElement>("[data-test-ai-open]")), 40));
  },
  { flush: "sync" },
);

// the Filters panels of /inventory (echoes and presets) and (on a phone) /teams start folded until the player toggles them (inventoryPager.ts)
watch(
  () => route.path,
  (path) => {
    if (typeof document === "undefined") return;
    foldPageFilters(path, useSettingsStore() as never);
  },
  { immediate: true },
);

let stopBodyObserver: (() => void) | null = null;
let removeSkipLink: (() => void) | null = null;

// the open panel docks beside the page on a wide screen instead of covering its right side (askDock.ts)
const wideQuery = typeof window !== "undefined" && window.matchMedia ? window.matchMedia(`(min-width: ${DOCK_MIN_WIDTH}px)`) : null;
const wide = ref(wideQuery?.matches ?? false);
const onWideChange = (): void => {
  wide.value = wideQuery?.matches ?? false;
};
if (!assistant.takeBackQuestion() && wide.value && wasDocked()) assistant.reopen(); // it was open beside the page before the reload
watch(
  () => shouldDock(assistant.state, wide.value ? DOCK_MIN_WIDTH : 0),
  (docked) => {
    if (typeof document !== "undefined") document.documentElement.classList.toggle(DOCKED_CLASS, docked);
    rememberDocked(docked);
  },
  { immediate: true },
);

let stopCalculatorPlus: (() => void) | null = null;
let stopToastAnnouncer: (() => void) | null = null;
let stopDropdownEscape: (() => void) | null = null;
onMounted(() => {
  installAnnouncer(); // the two screen-reader regions every page speaks through (a11y/announcer.ts)
  installEquipFocus(); // Ryan's 3-second Equip: focus to its Cancel and back, said aloud (a11y/equipCountdown.ts)
  stopToastAnnouncer = installToastAnnouncer(useToast().toasts); // every toast is read out (toastAnnouncer.ts)
  stopDropdownEscape = installDropdownEscape(document); // Escape closes the chrome's dropdowns (dropdownEscape.ts)
  stopCalculatorPlus = installCalculatorPlus();
  wideQuery?.addEventListener?.("change", onWideChange);
  installInventoryPagerJump();
  removeSkipLink = installSkipLink(document);
  window.addEventListener("keydown", onKeydown, true);
  observer = new MutationObserver(syncModal);
  // dialogs anywhere toggle `open`; bottom sheets are teleported straight into <body>
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open", "aria-modal"], childList: false });
  const bodyChildren = new MutationObserver(syncModal);
  bodyChildren.observe(document.body, { childList: true });
  stopBodyObserver = () => bodyChildren.disconnect();
  syncModal();
});

onBeforeUnmount(() => {
  wideQuery?.removeEventListener?.("change", onWideChange);
  document.documentElement.classList.remove(DOCKED_CLASS);
  window.removeEventListener("keydown", onKeydown, true);
  observer?.disconnect();
  stopBodyObserver?.();
  removeSkipLink?.();
  stopCalculatorPlus?.();
  stopToastAnnouncer?.();
  stopDropdownEscape?.();
  stopAutoBackup();
  if (pendingSync) clearTimeout(pendingSync);
});
</script>

<style scoped>
/* above Ryan's v3 phone bottom bar (--nav-bottom-h; 0 without it) and a plus page's own pinned bar (--plus-bar-h,
   src/sim/shell/plusBar.ts: the Echo plan's "Show", Build my team's run / save). phone.css § 16 keeps the page's end
   clear of it and slides it away with Ryan's bar on a scroll down. */
.wt-ask-button {
  right: max(1.25rem, env(safe-area-inset-right));
  bottom: max(calc(1.25rem + var(--nav-bottom-h) + var(--plus-bar-h, 0px)), env(safe-area-inset-bottom));
}
@media (max-width: 767px) {
  .wt-ask-button {
    right: max(1rem, env(safe-area-inset-right));
    bottom: max(calc(1rem + var(--nav-bottom-h) + var(--plus-bar-h, 0px)), env(safe-area-inset-bottom));
    height: 2.75rem;
    min-height: 2.75rem;
    padding-left: 0.9rem;
    padding-right: 1.05rem;
  }
}
/* A transform-only CSS animation, not <Transition>: in headless Electron (Cypress) frames never advance — Vue's
   transitions wait on requestAnimationFrame and an opacity animation would sit at 0 — so nothing here may start
   hidden. A small offset that never completes still leaves the button visible and clickable. */
.wt-ask-button {
  animation: wt-ask-in 0.18s ease-out;
}
@keyframes wt-ask-in {
  from {
    transform: translateY(6px) scale(0.96);
  }
}
@media (prefers-reduced-motion: reduce) {
  .wt-ask-button {
    animation: none;
  }
}
/* the page-load bar: the top edge of the screen, beside the v3 rail; a band that runs across, or a still bar under
   reduced motion */
.wt-route-progress {
  position: fixed;
  z-index: 70;
  top: 0;
  left: var(--nav-rail-w, 0px);
  right: 0;
  height: 3px;
  overflow: hidden;
  pointer-events: none;
  background: oklch(var(--p) / 0.25);
}
.wt-route-progress > span {
  position: absolute;
  inset: 0 auto 0 0;
  width: 40%;
  background: oklch(var(--p));
  animation: wt-route-progress 1.1s ease-in-out infinite;
}
@keyframes wt-route-progress {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(250%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .wt-route-progress > span {
    width: 100%;
    animation: none;
    opacity: 0.6;
  }
}
</style>
