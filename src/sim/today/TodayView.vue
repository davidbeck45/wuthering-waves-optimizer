<template>
  <Nav cur-page="today" :disable-mobile-nav="true"></Nav>
  <div class="plus-page today" data-test-today>
    <PlusPageHeader title="Today" intro="Resets, Waveplates and what ends soon.">
      <template #actions>
        <!-- the shared radio group (batch 21): the chosen clock is marked, arrow keys move, 44 px on a touch screen -->
        <SegControl v-if="layout >= 2" v-model="today.timeMode.value" label="Show times in" :options="TIME_MODES" class="td-mode" data-test-today-time-mode />
        <RunStatus
          :state="feedState"
          :text="feedText"
          again="Check news"
          again-title="Check Kuro's news now"
          :disabled="today.newsLoading.value"
          :state-attrs="{ 'data-test-today-feed': '' }"
          :again-attrs="{ 'data-test-today-refresh': '', 'aria-label': 'Check Kuro\'s news now' }"
          @again="today.refresh(true)" />
      </template>
    </PlusPageHeader>

    <div v-if="today.regionGuessed.value || today.newsError.value" class="plus-notices td-notices">
      <!-- the region, when it was only guessed -->
      <Notice v-if="today.regionGuessed.value" tone="info" :title="`Server: ${guessedLabel}`" summary="A guess from this device's time zone. Every time here depends on it." data-test-today-region-guess>
        <template #actions>
          <select
            class="select select-bordered select-sm"
            aria-label="Your server"
            :value="today.serverId.value"
            data-test-today-region-pick
            @change="today.setRegion(($event.target as HTMLSelectElement).value as ServerRegionId)">
            <option v-for="r in SERVER_REGIONS" :key="r.id" :value="r.id">{{ r.label }} ({{ utcLabel(r.offsetHours) }})</option>
          </select>
          <button type="button" class="plus-btn" data-test-today-region-confirm @click="today.setRegion(today.serverId.value)">That's right</button>
        </template>
      </Notice>

      <!-- the feed couldn't be read -->
      <Notice v-if="today.newsError.value" tone="warn" role="status" :title="today.newsError.value" :summary="feedErrorText" data-test-today-feed-error>
        <template #actions><button type="button" class="plus-btn" @click="today.refresh(true)">Try again</button></template>
      </Notice>
    </div>

    <TodayNowCard :clock="layout >= 2" />

    <TodayDoubleDrop :part="layout === 1 ? 'live' : 'both'" />

    <div class="td-grid" :data-columns="layout">
      <div v-for="(col, i) in columns" :key="i" class="td-col">
        <component :is="CARDS[id]" v-for="id in col" :key="id" />
      </div>
    </div>

    <TodayTimeline v-if="layout >= 2" class="mt-4" />

    <!-- a phone: the clock and the two choices made once stand under the page, not over what to tick (batch 36, account-07) -->
    <section v-if="layout === 1" class="td-card td-clocks" aria-labelledby="td-clocks-title" data-test-today-clocks>
      <h2 id="td-clocks-title" class="td-eyebrow">Clock and server</h2>
      <SegControl v-model="today.timeMode.value" label="Show times in" :options="TIME_MODES" class="td-mode" data-test-today-time-mode />
      <TodayClock />
    </section>

    <Fold card class="td-foot">
      <p>
        Event dates are read from
        <a :href="NEWS_URL" target="_blank" rel="noopener noreferrer" class="plus-link">Kuro's official news</a>
        (the version's patch notes and event notices), at most once a day; when a source disagrees, Kuro's text wins. Rows
        marked "check in game" come from the community's schedule, not an official date. Reset rules checked {{ fmtDate(RULES.checked + "T12:00:00") }}.
      </p>
    </Fold>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /today: the daily page. The server clock and resets, a Waveplate "full at" clock, events
// ending soon / live / starting soon from Kuro's own notices, the endgame cycles, the live Convene banners and a
// caps checklist that resets itself. First on every size: four tiles (the two resets, when Waveplates are full, what
// ends next). Under them one column of cards on a phone; two from 768 px (with a 14-day timeline), three from 1280 px.
// `/today#waveplates` (the strip on My account) lands on the count's field with the cursor in it. State and data: useToday.ts; the cards read it through provide/inject.
import { computed, h, nextTick, onBeforeUnmount, onMounted, provide, ref, watch, type Component } from "vue";
import { useRoute } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import Fold from "../ui/Fold.vue";
import Notice from "../ui/Notice.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import RunStatus, { type RunState } from "../ui/RunStatus.vue";
import SegControl, { type SegOption } from "../ui/SegControl.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { SERVER_REGIONS } from "../convene/banners";
import type { ServerRegionId } from "../convene/prefs";
import { fmtAgo, fmtDate } from "../display/format";
import { fmtWhen } from "./format";
import { utcLabel } from "./resets";
import { RULES } from "./rules";
import { TODAY_KEY, useToday, useWaveplateReminder } from "./useToday";
import TodayClock from "./ui/TodayClock.vue";
import TodayNowCard from "./ui/TodayNowCard.vue";
import TodayWaveplatesCard from "./ui/TodayWaveplatesCard.vue";
import TodayEndingCard from "./ui/TodayEndingCard.vue";
import TodayLiveCard from "./ui/TodayLiveCard.vue";
import TodayEndgameCard from "./ui/TodayEndgameCard.vue";
import TodayBannersCard from "./ui/TodayBannersCard.vue";
import TodayChecklistCard from "./ui/TodayChecklistCard.vue";
import TodayDoubleDrop from "./ui/TodayDoubleDrop.vue";
import TodayTimeline from "./ui/TodayTimeline.vue";
import TodayAccountCard from "./ui/TodayAccountCard.vue";
import "./today.css";

useDocumentTitle(
  "Today — Wuthering Waves Calculator & Optimizer",
  "Wuthering Waves daily and weekly resets on your server's clock, when your Waveplates are full, events ending soon from Kuro's patch notes, endgame cycles and a weekly caps checklist.",
);

const NEWS_URL = "https://wutheringwaves.kurogames.com/en/main/news/";
const TIME_MODES: ReadonlyArray<SegOption<"local" | "server">> = [
  { value: "local", label: "Your time" },
  { value: "server", label: "Server time" },
];

const today = useToday({ network: true });
provide(TODAY_KEY, today);
useWaveplateReminder(today);

const guessedLabel = computed(() => {
  const r = SERVER_REGIONS.find((x) => x.id === today.serverId.value);
  return r ? `${r.label} (${utcLabel(r.offsetHours)})` : "";
});
const feedState = computed<RunState>(() => (today.newsLoading.value ? "working" : today.newsError.value ? "failed" : today.fetchedAt.value ? "fresh" : "idle"));
const feedText = computed(() => {
  if (today.newsLoading.value) return "Checking Kuro's news";
  return today.fetchedAt.value ? `Kuro's news, ${fmtAgo(today.fetchedAt.value, today.now.value)}` : "Kuro's news not read yet";
});
const feedErrorText = computed(() =>
  today.hasNews.value && today.fetchedAt.value
    ? `The events shown were read ${fmtWhen(today.fetchedAt.value, today.now.value, today.timeMode.value, today.offsetHours.value)}.`
    : "Resets, Waveplates and the checklist still work.",
);

// ── /today#waveplates: the field itself, not the top of the page (batch 31, journeys-12) ──
const route = useRoute();
async function openWaveplates(): Promise<void> {
  if (route.hash !== "#waveplates") return;
  await nextTick();
  // after the layout has read the window's width and the router has made its own jump
  await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  const card = document.getElementById("waveplates");
  card?.scrollIntoView({ block: "start" });
  card?.querySelector<HTMLInputElement>("[data-test-today-wp-input]")?.focus({ preventScroll: true });
}
onMounted(() => void openWaveplates());
watch(() => route.fullPath, () => void openWaveplates());

// ── layout: one column on a phone, two from 768 px, three from 1280 px ──
type CardId = "soon" | "waveplates" | "account" | "ending" | "live" | "endgame" | "banners" | "checklist";
const CARDS: Record<CardId, Component> = {
  waveplates: TodayWaveplatesCard,
  // what /account saved for this account (batch 21, ideas-05): under Waveplates, below the first screen on a phone
  account: TodayAccountCard,
  ending: TodayEndingCard,
  live: TodayLiveCard,
  endgame: TodayEndgameCard,
  banners: TodayBannersCard,
  checklist: TodayChecklistCard,
  // a double drop that has not started: on a phone it stood over the checklist and pushed it off the first screen
  soon: () => h(TodayDoubleDrop, { part: "soon" }),
};
const LAYOUTS: Record<1 | 2 | 3, CardId[][]> = {
  // a phone: what is used every day right under the tiles (the checklist sat 3.8 screens down: batch 21 audit,
  // gear-more-06), then Waveplates and what ends; the long lists last
  1: [["checklist", "soon", "waveplates", "ending", "endgame", "live", "account", "banners"]],
  2: [
    ["waveplates", "checklist", "account"],
    ["ending", "endgame", "live", "banners"],
  ],
  // the two short lists share a column with the endgame's: on a quiet week they left the middle one empty
  3: [
    ["waveplates", "checklist"],
    ["ending", "endgame", "live"],
    ["account", "banners"],
  ],
};
const layout = ref<1 | 2 | 3>(1);
let queries: MediaQueryList[] = [];
function readLayout(): void {
  layout.value = queries[1]?.matches ? 3 : queries[0]?.matches ? 2 : 1;
}
onMounted(() => {
  if (typeof window === "undefined" || !window.matchMedia) return;
  queries = [window.matchMedia("(min-width: 768px)"), window.matchMedia("(min-width: 1280px)")];
  for (const q of queries) q.addEventListener("change", readLayout);
  readLayout();
});
onBeforeUnmount(() => {
  for (const q of queries) q.removeEventListener("change", readLayout);
});
const columns = computed(() => LAYOUTS[layout.value]);
</script>

<style scoped>
.td-notices {
  margin-bottom: var(--plus-gap-item, 0.6rem);
}
/* the choice and its button on one line, on a phone too */
.td-notices select {
  flex: 1 1 9rem;
  min-width: 0;
  max-width: 16rem;
}
.td-grid {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
}
.td-grid[data-columns="2"] {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.td-grid[data-columns="3"] {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr) minmax(0, 1fr);
}
.td-col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}
.td-clocks {
  display: grid;
  gap: 0.6rem;
  justify-items: start;
  margin-top: 0.8rem;
}
.td-foot {
  margin-top: 1.25rem;
}
@media (max-width: 767px) {
  /* the time switch a finger's height on any phone, touch or not (phone.css gave the old .td-seg buttons 40 px) */
  .td-mode :deep(.plus-seg__item) {
    min-height: max(40px, 2rem);
  }
  .td-grid,
  .td-col {
    gap: 0.8rem;
  }
}
</style>
