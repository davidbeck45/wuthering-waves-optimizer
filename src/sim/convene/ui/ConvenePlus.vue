<template>
  <!-- Wuthering Tools+: the plus section of /convene — one hook line in upstream's ConveneView.vue. The Simulator tab
       is upstream's page untouched (the rule at the bottom hides it while another tab is open). -->
  <section
    class="wtplus-convene plus-surface w-full px-4 md:px-6 pt-4 text-base-content"
    :class="tab === 'simulator' ? 'pb-0' : 'pb-16'"
    :data-wtplus-convene-tab="tab"
    data-test-convene-plus>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <!-- one switch between the four views: a radio group (arrow keys built in), the same names at every width -->
      <SegControl v-model="tabModel" class="convene-tabs" label="Convene" :options="TAB_OPTIONS" data-test-convene-tabs>
        <template #option="{ option }">
          <svg class="convene-tab__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path :d="TAB_ICON[option.value]" />
          </svg>
          <span>{{ option.label }}</span>
        </template>
      </SegControl>
      <button
        v-if="liveChip"
        type="button"
        class="plus-btn ml-auto max-sm:w-full"
        data-test-convene-live-chip
        @click="setTab('banners')">
        <span class="size-2 rounded-full bg-success" aria-hidden="true"></span>
        <span>{{ liveChip.label }}</span>
        <span class="plus-num font-normal">{{ liveChip.left }} left</span>
      </button>
    </div>

    <div v-if="tab === 'simulator'" class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm max-sm:mt-2 max-sm:text-xs" data-test-convene-sim-strip>
      <template v-if="simPools.length">
        <span class="text-base-content/80">Fill in your pity:</span>
        <button
          v-for="p in simPools"
          :key="p.poolType"
          type="button"
          class="plus-btn"
          :data-test-convene-sim-fill="p.poolType"
          @click="fillFromPool(p)">
          <span class="font-medium">{{ p.pool.short }}</span>
          <span class="tabular-nums">{{ p.pity5 }}{{ p.pity5LowerBound ? "+" : "" }}/{{ p.pool.hardPity5 }}</span>
          <span v-if="p.guaranteed" class="plus-tag plus-tag--ok">guaranteed</span>
        </button>
      </template>
      <button v-else type="button" class="plus-btn" data-test-convene-sim-import @click="setTab('pulls')">Import my pulls to fill in my pity</button>
      <span v-if="amounts.typed.value && !amounts.borrowed.value" class="inline-flex items-center gap-1 text-base-content/70">
        Your amounts are kept in this browser.
        <button type="button" class="plus-btn plus-btn--ghost" data-test-convene-odds-clear @click="amounts.clear()">Clear</button>
      </span>
    </div>
    <Notice v-if="tab === 'simulator' && notice" class="mt-3" tone="ok" :title="notice" :summary="counted" dismissible role="status" data-test-convene-prefill-note @dismiss="notice = null">
      <template v-if="amounts.setAside.value" #actions>
        <button type="button" class="plus-btn" data-test-convene-odds-put-back @click="putBack">Put my own amounts back</button>
      </template>
    </Notice>
    <!-- under the field that was typed past what the odds take (../odds.ts) -->
    <Teleport v-if="limitAt && amounts.limited.value" :to="limitAt">
      <span class="convene-limit" role="status" data-test-convene-odds-limit>{{ amounts.limited.value.text }}</span>
    </Teleport>

    <ConvenePullsTab v-if="tab === 'pulls'" class="mt-6" @prefill="applyPrefill" @go="setTab" />
    <ConveneBannersTab v-else-if="tab === 'banners'" class="mt-6" />
    <ConveneAdvisorTab v-else-if="tab === 'advisor'" class="mt-6" @prefill="applyPrefill" @go="setTab" />
  </section>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useDocumentTitle } from "../../../composables/useDocumentTitle";
import type { ConveneMode } from "../../../convene/simulateConvene";
import type { PoolPity } from "../pity";
import { CONVENE_TABS, type ConveneTab } from "../prefs";
import { useBannerFeed, useConveneHistory, useConvenePrefs, useLiveBanners, useNow } from "./useConvene";
import { fmtDuration } from "../../display/format";
import type { ConvenePrefillRequest } from "./types";
import { poolPrefillRequest } from "./prefill";
import { scrollBehavior } from "../../a11y/shellA11y"; // smooth unless the system asks for less motion
import SegControl from "../../ui/SegControl.vue";
import Notice from "../../ui/Notice.vue";
import { useOddsAmounts } from "./useOddsAmounts";
import type { OddsEvent, OddsTopUp } from "../odds";

// the three plus tabs load on first open — the Simulator tab stays as light as upstream's page
const ConvenePullsTab = defineAsyncComponent(() => import("./ConvenePullsTab.vue"));
const ConveneBannersTab = defineAsyncComponent(() => import("./ConveneBannersTab.vue"));
const ConveneAdvisorTab = defineAsyncComponent(() => import("./ConveneAdvisorTab.vue"));

// upstream's simulator inputs (ConveneView.vue's own refs, bound with v-model in its hook line)
const simMode = defineModel<ConveneMode>("mode", { required: true });
const simPity = defineModel<number>("pity", { required: true });
const simGuaranteed = defineModel<boolean>("guaranteed", { required: true });
/** −1 = no copy yet, S0 / R0 = 0 */
const simOwned = defineModel<number>("owned", { required: true });
/** copies − 1 */
const simTarget = defineModel<number>("target", { required: true });
// what the player types there: held inside what the odds can walk, and kept in this browser
const typedAstrite = defineModel<number>("astrite", { required: true });
const typedLunite = defineModel<number>("lunite", { required: true });
const typedWishes = defineModel<number>("wishes", { required: true });
const typedDays = defineModel<number>("days", { required: true });
const typedSubscription = defineModel<boolean>("subscription", { required: true });
const typedRunsFantasies = defineModel<number>("runsFantasies", { required: true });
const typedRunsTower = defineModel<number>("runsTower", { required: true });
const typedRunsWastes = defineModel<number>("runsWastes", { required: true });
const typedEvents = defineModel<OddsEvent[]>("events", { required: true });
const typedTopUps = defineModel<OddsTopUp[]>("topUps", { required: true });
const amounts = useOddsAmounts({
  astrite: typedAstrite,
  lunite: typedLunite,
  wishes: typedWishes,
  days: typedDays,
  subscription: typedSubscription,
  runsFantasies: typedRunsFantasies,
  runsTower: typedRunsTower,
  runsWastes: typedRunsWastes,
  events: typedEvents,
  topUps: typedTopUps,
});
/** the label of the field `amounts.limited` names, in Ryan's page below */
const LIMIT_INPUT: Record<string, string> = {
  astrite: "[data-test-convene-astrite]",
  lunite: "[data-test-convene-lunite]",
  wishes: "[data-test-convene-wishes]",
  days: "[data-test-convene-days]",
  runsFantasies: "[data-test-convene-runs-fantasies]",
  runsTower: "[data-test-convene-runs-tower]",
  runsWastes: "[data-test-convene-runs-wastes]",
  event: "[data-test-convene-event-astrite]",
  topUp: 'label[class*="sm:w-28"] input[type="number"]',
};
const limitAt = shallowRef<Element | null>(null);
watch(amounts.limited, (l) => {
  limitAt.value = l ? (document.querySelectorAll(`.page-convene ${LIMIT_INPUT[l.field]}`)[l.index]?.closest("label") ?? null) : null;
});

// one name per view at every width (batch 21, ryan-rest-09: the phone said "Odds · Pulls · Banners · Advisor", the
// desktop "Simulator · My pulls · Banners · Pull advisor"); the page under the first is headed "Convene odds"
const TAB_OPTIONS: { value: ConveneTab; label: string }[] = [
  { value: "simulator", label: "Odds" },
  { value: "pulls", label: "My pulls" },
  { value: "banners", label: "Banners" },
  { value: "advisor", label: "Advisor" },
];
const TAB_ICON: Record<ConveneTab, string> = {
  simulator: "M5 19L19 5M7.5 5.5a2 2 0 110 4 2 2 0 010-4zm9 9a2 2 0 110 4 2 2 0 010-4z",
  pulls: "M12 7v5l3 2M3.5 12a8.5 8.5 0 1017 0 8.5 8.5 0 00-17 0",
  banners: "M8 3v3M16 3v3M4 9h16M5.5 5h13A1.5 1.5 0 0120 6.5v12a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 18.5v-12A1.5 1.5 0 015.5 5z",
  advisor: "M12 3l1.9 4.9L19 9.8l-5.1 1.9L12 16.6l-1.9-4.9L5 9.8l5.1-1.9L12 3zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z",
};

const route = useRoute();
const router = useRouter();
const prefs = useConvenePrefs();
const tab = computed<ConveneTab>(() => prefs.value.tab);
const notice = ref<string | null>(null);
/** what the pull advisor counted, after the notice's first sentence */
const counted = ref<string>();

// the tab title follows the open tab (ConveneView's own call sets the Simulator's; this one runs after it)
const TITLES: Record<ConveneTab, [string, string]> = {
  simulator: [
    "Convene odds",
    "Estimate your chance of pulling featured 5★ resonators and weapons in Wuthering Waves from your Astrite, Lunite and wishes.",
  ],
  pulls: [
    "My pulls",
    "Import your Wuthering Waves Convene history from Kuro and see your pity, 50/50 record, guarantee and luck on every banner.",
  ],
  banners: [
    "Convene banners",
    "Every released Wuthering Waves Convene banner from Kuro's official news, with countdowns and rerun gaps for each 5★.",
  ],
  advisor: [
    "Pull advisor",
    "Which featured 5★ on the current Wuthering Waves banners adds the most damage to your own builds per 1,000 Astrite.",
  ],
};
useDocumentTitle(
  () => `${TITLES[tab.value][0]} — Wuthering Waves Calculator & Optimizer`,
  () => TITLES[tab.value][1],
);

const tabModel = computed<ConveneTab>({ get: () => tab.value, set: (t) => setTab(t) });

/** the tabs take each other's place in the history; a step from one into another that a button makes gets an entry of its
 *  own (`step`), so Back returns to where it was pressed */
function setTab(t: ConveneTab, step = false): void {
  if (prefs.value.tab !== t) prefs.value = { ...prefs.value, tab: t };
  const query = { ...route.query };
  if (t === "simulator") delete query.tab;
  else query.tab = t;
  if ((route.query.tab ?? undefined) !== (query.tab ?? undefined)) void (step ? router.push({ query }) : router.replace({ query }));
}

onMounted(() => {
  const q = route.query.tab;
  if (typeof q === "string" && (CONVENE_TABS as readonly string[]).includes(q)) setTab(q as ConveneTab);
  else if (prefs.value.tab !== "simulator") setTab(prefs.value.tab);
  // a glance at what's running, from what this browser already holds (no network on the simulator tab)
  void feed.load();
});
watch(
  () => route.query.tab,
  (q) => {
    if (typeof q === "string" && (CONVENE_TABS as readonly string[]).includes(q) && q !== tab.value) {
      setTab(q as ConveneTab);
      if (left?.tab === q) returnTo(left.y);
    } else if (q === undefined && tab.value !== "simulator") setTab("simulator");
  },
);

// ── the live chip ──
const now = useNow();
const feed = useBannerFeed();
const live = useLiveBanners(now);
const liveChip = computed(() => {
  const b = live.value.find((x) => x.type === "resonator") ?? live.value[0];
  if (!b) return null;
  return { label: b.label ?? b.title ?? "Live banner", left: fmtDuration(b.endMs - now.value) };
});

// ── the simulator strip ──
const { pity } = useConveneHistory();
const SIM_POOLS = [1, 2, 8, 9, 10, 11, 12, 13];
const simPools = computed(() => (pity.value?.pools ?? []).filter((p) => SIM_POOLS.includes(p.poolType) && p.pulls > 0));

function fillFromPool(p: PoolPity): void {
  const req = poolPrefillRequest(p);
  if (req) void applyPrefill(req);
}

/** where the button of the last step was: Back shows the tab there again. The router puts the scroll back before the tab
 *  has drawn its rows, and ended at the top */
let left: { tab: ConveneTab; y: number } | null = null;
let stopReturning = (): void => {};
function returnTo(y: number): void {
  stopReturning();
  const since = Date.now();
  const timer = setInterval(() => {
    const room = document.documentElement.scrollHeight - window.innerHeight >= y;
    if (room) window.scrollTo({ top: y, behavior: "instant" });
    if (room || Date.now() - since > 5_000) stopReturning();
  }, 50);
  const hands = ["wheel", "touchstart", "pointerdown", "keydown"];
  stopReturning = () => {
    clearInterval(timer);
    for (const type of hands) window.removeEventListener(type, stopReturning, true);
    stopReturning = () => {};
  };
  for (const type of hands) window.addEventListener(type, stopReturning, { capture: true, passive: true });
}
onBeforeUnmount(() => stopReturning());

async function applyPrefill(req: ConvenePrefillRequest): Promise<void> {
  if (tab.value !== "simulator") left = { tab: tab.value, y: window.scrollY };
  const p = req.prefill;
  simMode.value = p.mode;
  simPity.value = p.startingPity;
  simGuaranteed.value = p.mode === "character" && p.guaranteedNextFeatured;
  if (p.currentOwnedIndex != null) simOwned.value = p.currentOwnedIndex;
  if (p.targetIndex != null) simTarget.value = p.targetIndex;
  if (req.amounts) amounts.take(req.amounts);
  setTab("simulator", true);
  notice.value = req.note;
  counted.value = req.counted;
  await nextTick();
  const details = document.querySelector<HTMLDetailsElement>(".page-convene details");
  if (details) details.open = true;
  // with the amounts there is an answer: what is simulated goes on top, and the chance is in sight from there: beside the
  // form on a wide window, over the bottom bar on a phone (convene.css). A pity alone has none yet: its field is what changed
  if (req.amounts) {
    const note = window.innerWidth < 1024 ? document.querySelector("[data-test-convene-prefill-note]") : null;
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
    window.scrollTo({ top: note ? Math.max(0, window.scrollY + note.getBoundingClientRect().top - navH - 12) : 0, behavior: "instant" });
  } else details?.scrollIntoView?.({ behavior: scrollBehavior(), block: "center" });
}
function putBack(): void {
  amounts.putBack();
  notice.value = "Your own amounts are back.";
  counted.value = undefined;
}
</script>

<style scoped>
.convene-tab__icon {
  width: 1.05rem;
  height: 1.05rem;
  flex-shrink: 0;
}
/* phones: four equal columns, the icon over the name, so the four names fit 360 px at 130 % text */
@media (max-width: 639px) {
  .convene-tabs {
    display: flex;
    width: 100%;
  }
  .convene-tabs :deep(.plus-seg__item) {
    flex: 1 1 0;
    min-width: min-content; /* at 200 % text the names ran into each other: the strip scrolls */
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.4rem 0.2rem;
  }
}
</style>

<style>
/* Wuthering Tools+: upstream's simulator page (its root is .page-convene, right after this section) shows only on the
   Simulator tab — the one rule that keeps ConveneView.vue's own markup untouched. */
[data-wtplus-convene-tab]:not([data-wtplus-convene-tab="simulator"]) + .page-convene {
  display: none !important;
}
</style>
