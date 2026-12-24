<template>
  <Nav :cur-page="kind === 'tierlist' ? 'tier-list' : 'roster-value'" :disable-mobile-nav="true"></Nav>
  <div class="plus-page plus-page--wide wt-riley-page" :class="{ 'wt-riley-page--board': boardOn, 'wt-riley-page--options': optionsOpen, 'wt-riley-page--keyed': $slots['table-key'] && !boardOn }" :data-test-riley-page="kind">
    <PlusPageHeader :title="title" class="wt-riley-head">
      <span data-test-riley-lead><slot name="lead" /></span>
      <template #actions>
        <!-- without an account there is nothing of the reader's to be up to date with -->
        <RunStatus v-if="hasAccount || run.state !== 'fresh'" :state="run.state" busy-verb="Working out teams" :done="run.done" :total="run.total" :text="run.state === 'fresh' ? 'Up to date' : null" />
      </template>
    </PlusPageHeader>
    <WorkStatus :busy="run.state === 'working'" busy-text="Working out the teams" :done-text="run.state === 'failed' ? '' : `${title} is ready`" />

    <WorkFailed v-if="failed" class="mb-3" :what="title" :error="failed" data-test-riley-failed @again="open()" />

    <div class="wt-riley-controls">
      <SegControl
        v-if="hasAccount"
        :model-value="isMine"
        :options="whose"
        label="Whose sequences and weapons"
        data-test-riley-mine
        @update:model-value="chooseMine($event)">
        <!-- the narrowest phones at 130 % text: short words, as on Team rankings, so Options stays on the row -->
        <template #option="{ option }">
          <span class="max-[389px]:hidden">{{ option.label }}</span><span class="min-[390px]:hidden">{{ option.value ? "Mine" : "Riley" }}</span>
        </template>
      </SegControl>
      <!-- the settings: in the row on a wide screen, under Options on a phone -->
      <button v-if="kind === 'tierlist' || !isMine" ref="optionsButton" type="button" class="plus-btn wt-riley-options" :aria-expanded="optionsOpen" aria-controls="wt-riley-settings" data-test-riley-options @click="optionsOpen = !optionsOpen">Options</button>
      <div v-if="kind === 'tierlist' || !isMine" id="wt-riley-settings" class="wt-riley-settings" @keydown.esc="closeOptions()">
        <label v-if="!isMine" class="wt-riley-setting">
          <span>Investment</span>
          <select class="select select-bordered select-sm" :value="tier.code" :title="tier.title" :disabled="!cost" data-test-riley-tier @change="chooseTier(($event.target as HTMLSelectElement).value)">
            <option v-for="t in RILEY_TIERS" :key="t.code" :value="t.code" :title="t.title">{{ t.label }}</option>
          </select>
        </label>
        <template v-if="kind === 'tierlist'">
          <div class="wt-riley-setting">
            <span aria-hidden="true">Numbers</span>
            <SegControl :model-value="numbers" :options="off(NUMBERS)" label="Numbers" data-test-riley-numbers @update:model-value="chooseNumbers($event)" />
          </div>
          <div class="wt-riley-setting">
            <span aria-hidden="true">Matrix Buffs</span>
            <SegControl :model-value="matrix" :options="off(MATRIX)" label="Matrix Buffs" data-test-riley-matrix @update:model-value="chooseMatrix($event)" />
          </div>
        </template>
        <div v-if="$slots.board" class="wt-riley-setting wt-riley-switch">
          <span aria-hidden="true">Show as</span>
          <SegControl :model-value="boardOn ? 'board' : 'table'" :options="SHOW_AS" label="Show the tier list as" data-test-riley-switch @update:model-value="showAs($event)" />
        </div>
      </div>
    </div>
    <p v-if="hasAccount && isMine" class="wt-riley-note" data-test-riley-mine-on>
      Your own sequences, weapons and refinements. Anyone not set up runs at S0 with R1, except 4-stars and Rover forms at
      S6<template v-if="cost?.freeS2.length"> and {{ cost.freeS2.join(", ") }} at S2</template>.
    </p>
    <p v-else-if="account.summary.owned > 0 && kind === 'value'" class="wt-riley-note" data-test-riley-tier-note>
      Everyone at the same investment, not your own builds. For those, press <span class="max-[389px]:hidden">My account</span><span class="min-[390px]:hidden">Mine</span>.
    </p>
    <slot v-if="!failed" name="extra" />
    <SegControl v-if="views.length" v-model="view" block class="wt-riley-views" :options="viewOptions" :label="viewsLabel" data-test-riley-views />
    <slot v-if="!failed" name="answer" :view="view" :busy="run.state === 'working'" />
    <!-- the table's cards carry a figure and a tag and no word: what they are, read where the table is -->
    <p v-if="$slots['table-key'] && !boardOn" class="wt-riley-note wt-riley-table-key" data-test-riley-table-key><slot name="table-key" /></p>
    <div ref="host" class="wt-riley-host" :class="{ 'is-working': run.state === 'working' }" :data-wt-view="view"></div>
    <slot v-if="boardOn && !failed" name="board" :view="view" />
    <div class="wt-riley-credit">
      <NextLinks :links="next" />
      <Fold card data-test-riley-about>
        <slot name="about" />
        <p>
          The page, the engine and the solves are Riley31415's
          <a href="https://github.com/Riley31415/wuwa_calc" target="_blank" rel="noopener" class="plus-link">wuwa_calc</a> (ISC).
        </p>
      </Fold>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { accountKeyOf, accountStateOf, rileyAccountEntries } from "../account/accountState";
import WorkStatus from "../display/WorkStatus.vue";
import Fold from "../ui/Fold.vue";
import NextLinks, { type NextLink } from "../ui/NextLinks.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import RunStatus from "../ui/RunStatus.vue";
import SegControl from "../ui/SegControl.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import {
  chooseMatrix, chooseMine, chooseNumbers, chooseTier, mountRileyPage, onCostState, onRileyPageLocation, rileyFailed, rileyRun, unmountRileyPage, updateRileyPageAccount, type CostState, type RileyPageKind,
} from "./controller";
import { COST_CODE } from "../kits/kits";
import { RILEY_TIERS } from "../rankings/filterChips";
import { startHash } from "./startTier";
import "../skittle.css";
import "../skittle-theme.css";
import "./rileyPages.css";

const props = withDefaults(defineProps<{ kind: RileyPageKind; title: string; views?: string[]; viewsLabel?: string; /** where a reader goes next, the page's own */ next?: readonly NextLink[] }>(), { next: () => [], views: () => [], viewsLabel: "" });
const slots = useSlots();
const host = ref<HTMLElement | null>(null);
/** phones: which of his side-by-side blocks shows (rileyPages.css); a desktop shows them all */
const view = ref(0);
/** the Team Cost as it stands, for the My account switch and its line */
const cost = ref<CostState | null>(null);
onCostState((s) => { cost.value = s; });
const run = rileyRun;
const failed = rileyFailed;
/** both read before Riley's engine is in, so the switch and its line stand in their place from the first draw and nothing
 *  under them moves (perf-09, perf-12); the switch waits until there is something to switch */
const hasAccount = computed(() => (cost.value ? cost.value.hasAccount : !!registration.value.key));
const isMine = computed(() => (cost.value ? cost.value.cost === "mine" : /(^#|&)tc=mine(&|$)/.test(route.hash)));
/** a switch waits for Riley's engine: nothing answers a press before it */
const off = <T extends object>(options: readonly T[]) => options.map((o) => ({ ...o, disabled: !cost.value }));
const whose = computed(() => off(WHOSE));
const inHash = (name: string): string => new URLSearchParams(route.hash.slice(1)).get(name) ?? "";
const tier = computed(() => RILEY_TIERS.find((t) => t.code === (cost.value ? COST_CODE[cost.value.cost] : inHash("tc"))) ?? RILEY_TIERS.find((t) => !t.code)!);
const numbers = computed(() => cost.value?.mode ?? (inHash("dps") ? "dps" : "dpr"));
const matrix = computed(() => cost.value?.matrix ?? !!inHash("mx"));
const NUMBERS = [
  { value: "dpr" as const, label: "DPR", title: "Damage per rotation", attrs: { "data-test-riley-numbers-to": "dpr" } },
  { value: "dps" as const, label: "DPS", title: "Damage per second", attrs: { "data-test-riley-numbers-to": "dps" } },
];
const MATRIX = [
  { value: false, label: "Off", attrs: { "data-test-riley-matrix-to": "off" } },
  { value: true, label: "On", attrs: { "data-test-riley-matrix-to": "on" } },
];
const WHOSE = [
  { value: true, label: "My account", title: "Your own sequences, weapons and refinements. The first time takes a while", attrs: { "data-test-riley-mine-button": "" } },
  { value: false, label: "Riley's tiers", title: "Everyone at the same investment", attrs: { "data-test-riley-tiers-button": "" } },
];
const SHOW_AS = [
  { value: "board" as const, label: "Board", attrs: { "data-test-riley-switch-to": "board" } },
  { value: "table" as const, label: "Table", attrs: { "data-test-riley-switch-to": "table" } },
];
const viewOptions = computed(() => props.views.map((label, value) => ({ value, label, attrs: { "data-test-riley-view": value } })));
/** phones: the settings are a panel under this button */
const optionsOpen = ref(false);
const optionsButton = ref<HTMLButtonElement | null>(null);
function closeOptions(): void {
  if (!optionsOpen.value) return;
  optionsOpen.value = false;
  optionsButton.value?.focus();
}
const router = useRouter();
const route = useRoute();
/** a page with a board (the Tier list) opens on it; `?view=table` in the address shows his table instead */
const boardOn = computed(() => !!slots.board && route.query.view !== "table");
// Board then Table on a window too narrow for his boxes beside the table: his sidefit.ts measured the hidden table at
// 0 px and kept the aside that wide, and the Settings and Tierlist boxes stood 22 px wide, a word a line, over the
// table. His resize handler (table.ts) runs fitSide again: sent once the table is back on screen, it measures the table
// as a Table view loaded directly does (622 px at 820).
watch(boardOn, (on) => {
  if (!on) void nextTick(() => window.dispatchEvent(new Event("resize")));
});
function showAs(v: "board" | "table"): void {
  if ((v === "board") === boardOn.value) return;
  const { view: _v, who: _w, in: _i, ...rest } = route.query;
  void router.push({ query: v === "table" ? { ...rest, view: "table" } : rest, hash: location.hash });
}
const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const teamStore = useTeamRotationsStore();
const { characters } = storeToRefs(characterStore) as unknown as { characters: { value: Record<string, Record<string, unknown>> } };
const { teams } = storeToRefs(teamStore) as unknown as { teams: { value: Array<Record<string, unknown>> } };
const account = computed(() =>
  accountStateOf(characters.value ?? {}, { echoes: inventoryStore.echoes ?? [], equipped: inventoryStore.equipped ?? {} }, teams.value ?? []),
);
const registration = computed(() => {
  const entries = rileyAccountEntries(account.value);
  // nobody set up: no account (a hash of nothing is still a key, and My account then showed Riley's defaults as yours)
  return { entries, key: account.value.summary.owned ? accountKeyOf(entries) : "" };
});

function startingHash(): string | null {
  let solves: string | null = null;
  try {
    solves = localStorage.getItem("wuwa.solves.v1");
  } catch { /* no storage: nothing kept */ }
  return startHash(props.kind, route.hash, registration.value.key, solves);
}
async function open(): Promise<void> {
  const hash = startingHash();
  if (hash !== null) await router.replace({ query: route.query, hash });
  if (host.value) void mountRileyPage(props.kind, host.value, router, registration.value);
}
onMounted(open);
watch(() => registration.value.key, () => updateRileyPageAccount(registration.value));
watch(() => route.fullPath, (_now, was) => {
  if (was.split(/[?#]/)[0] !== route.path) return; // the page is being left
  // the page's own link pressed in a menu while it is open (a push that drops the hash): it opens as from anywhere else, as
  // Team rankings does (RankingsView.vue). An empty address alone is Riley's S0R1, so the press took My account away
  const hash = !route.hash && was.includes("#") && window.history.state?.back === was ? startingHash() : null;
  if (hash !== null) void router.replace({ query: route.query, hash });
  else onRileyPageLocation(props.kind);
});
onBeforeUnmount(() => {
  onCostState(null);
  unmountRileyPage(props.kind);
});
</script>

<style>
.wt-riley-page {
  position: relative;
}
.wt-riley-page .wt-riley-head {
  margin-bottom: 0.75rem;
}
.wt-riley-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin-bottom: 0.6rem;
}
.wt-riley-note {
  max-width: 110ch;
  margin-bottom: 0.6rem;
  font-size: var(--plus-fs-small);
  line-height: 1.45;
  color: oklch(var(--bc) / 0.8);
}
.wt-riley-options,
.wt-riley-views {
  display: none;
}
.wt-riley-settings {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
}
.wt-riley-setting {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: var(--plus-fs-small);
}
.wt-riley-setting > span {
  color: oklch(var(--bc) / 0.75);
}
.wt-riley-switch {
  margin-inline-start: auto;
}
.wt-riley-credit {
  display: flow-root;
}
.wt-riley-credit .plus-fold {
  margin-top: 1rem;
}
/* the whole page scrolls, the table with it: no window inside the window. Riley's own page is a fixed screen whose
   <main> scrolls */
.wt-riley-host > .skittle-root,
.wt-riley-host > .skittle-root > .wt-riley-body,
.wt-riley-host > .skittle-root #app,
.wt-riley-host > .skittle-root main {
  position: static !important;
  width: auto !important;
  height: auto !important;
  margin: 0 !important;
  overflow: visible !important;
}
/* the page has its own gutter; Riley's <main> keeps 420 px of room under the table for its pop-ups, a blank band here */
.wt-riley-host > .skittle-root main {
  padding: 0 0 0.5rem !important;
}
/* a new setting is being worked out: the last one's figures stay, faded */
.wt-riley-host.is-working > .skittle-root .tcbody {
  opacity: 0.5;
}
/* the Board view: Riley's table is hidden, the whole page scrolls */
.wt-riley-page--board .wt-riley-host > .skittle-root .tcbody {
  display: none !important;
}
/* a page's short Board lead (TierListView): on a phone's Board it stands in for the long lead and the board's own line */
.wt-tlead-board {
  display: none;
}
@media (max-width: 767px) {
  .wt-riley-page--board .wt-tlead-long {
    display: none;
  }
  .wt-riley-page--board .wt-tlead-board {
    display: inline;
  }
}
/* a phone's Table: its key stands in for the page's lead, so the first row stays on the first screen */
@media (max-width: 767px) {
  .wt-riley-page--keyed [data-test-riley-lead] {
    display: none;
  }
  .wt-riley-table-key {
    font-size: 0.75rem;
    line-height: 1.3;
  }
}
@media (max-width: 767px) {
  .wt-riley-page .wt-riley-head {
    margin-bottom: 0.5rem;
  }
  .wt-riley-views {
    display: flex;
    margin-bottom: 0.6rem;
  }
  /* a finger's height at this width whatever the pointer says it is */
  .wt-riley-page :is(.wt-riley-views, .wt-riley-controls) :is(.plus-seg__item, .plus-btn) {
    min-height: var(--plus-tap);
  }
  .wt-riley-options {
    display: inline-flex;
    margin-inline-start: auto;
  }
  .wt-riley-settings {
    display: grid;
    flex-basis: 100%;
    gap: 0.6rem;
    padding: 0.75rem;
    border-radius: var(--plus-r-card);
    background: oklch(var(--b2));
  }
  .wt-riley-page:not(.wt-riley-page--options) .wt-riley-settings {
    display: none;
  }
  .wt-riley-setting {
    flex-wrap: wrap;
    justify-content: space-between;
  }
  .wt-riley-setting > .select {
    flex: 1 1 11rem;
    min-width: 0;
  }
  .wt-riley-settings .plus-seg {
    background: oklch(var(--b1));
  }
  .wt-riley-switch {
    margin: 0;
  }
}
</style>
