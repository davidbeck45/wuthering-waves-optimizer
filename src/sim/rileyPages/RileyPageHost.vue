<template>
  <Nav :cur-page="kind === 'tierlist' ? 'tier-list' : 'roster-value'" :disable-mobile-nav="true"></Nav>
  <div ref="pageEl" class="plus-page plus-page--wide wt-riley-page" :class="{ 'wt-riley-page--board': boardOn, 'wt-riley-page--options': optionsOpen }" :data-test-riley-page="kind">
    <PlusPageHeader :title="title" class="wt-riley-head">
      <span data-test-riley-lead><slot name="lead" /></span>
      <template #actions>
        <RunStatus :state="run.state" busy-verb="Working out teams" :done="run.done" :total="run.total" :text="run.state === 'fresh' ? 'Up to date' : null" />
      </template>
    </PlusPageHeader>
    <WorkStatus :busy="run.state === 'working'" busy-text="Working out the teams" :done-text="run.state === 'failed' ? '' : `${title} is ready`" />

    <WorkFailed v-if="failed" class="mb-3" :what="title" :error="failed" data-test-riley-failed @again="open()" />

    <div ref="controls" class="wt-riley-controls">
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
      <button type="button" class="plus-btn wt-riley-options" :aria-expanded="optionsOpen" data-test-riley-options @click="toggleOptions()">Options</button>
      <SegControl
        v-if="$slots.board"
        class="wt-riley-switch"
        :model-value="boardOn ? 'board' : 'table'"
        :options="SHOW_AS"
        label="Show the tier list as"
        data-test-riley-switch
        @update:model-value="showAs($event)" />
    </div>
    <p v-if="hasAccount && isMine" class="wt-riley-note" data-test-riley-mine-on>
      Your own sequences, weapons and refinements. Anyone not set up runs at S0 with R1, except 4-stars and Rover forms at
      S6<template v-if="cost?.freeS2.length"> and {{ cost.freeS2.join(", ") }} at S2</template>.
    </p>
    <p v-else-if="account.summary.owned > 0 && kind === 'value'" class="wt-riley-note" data-test-riley-tier-note>
      Everyone at the same investment, not your own builds. For those, press My account.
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
  chooseMine, mountRileyPage, onCostState, onRileyPageLocation, rileyFailed, rileyRun, unmountRileyPage, updateRileyPageAccount, type CostState, type RileyPageKind,
} from "./controller";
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
const whose = computed(() => WHOSE.map((o) => ({ ...o, disabled: !cost.value })));
const WHOSE = [
  { value: true, label: "My account", title: "Your own sequences, weapons and refinements. The first time takes a while", attrs: { "data-test-riley-mine-button": "" } },
  { value: false, label: "Riley's tiers", title: "Everyone at the same investment, picked under Cost", attrs: { "data-test-riley-tiers-button": "" } },
];
const SHOW_AS = [
  { value: "board" as const, label: "Board", attrs: { "data-test-riley-switch-to": "board" } },
  { value: "table" as const, label: "Table", attrs: { "data-test-riley-switch-to": "table" } },
];
const viewOptions = computed(() => props.views.map((label, value) => ({ value, label, attrs: { "data-test-riley-view": value } })));
/** phones: Riley's Settings box (Numbers, Matrix, Cost) is a panel under this button, dropped from the control row; it
 *  had no way to be opened there, so a phone could not pick a Team Cost */
const optionsOpen = ref(false);
const pageEl = ref<HTMLElement | null>(null);
const controls = ref<HTMLElement | null>(null);
async function toggleOptions(): Promise<void> {
  optionsOpen.value = !optionsOpen.value;
  await nextTick();
  if (!optionsOpen.value || !controls.value || !pageEl.value) return;
  const top = controls.value.getBoundingClientRect().bottom - pageEl.value.getBoundingClientRect().top;
  pageEl.value.style.setProperty("--wt-options-top", `${Math.round(top) + 4}px`);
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
  return { entries, key: accountKeyOf(entries) };
});

function open(): void {
  if (host.value) void mountRileyPage(props.kind, host.value, router, registration.value);
}
onMounted(open);
watch(() => registration.value.key, () => updateRileyPageAccount(registration.value));
watch(() => route.hash, () => onRileyPageLocation(props.kind));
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
  max-width: 75ch;
  margin-bottom: 0.6rem;
  font-size: var(--plus-fs-small);
  line-height: 1.45;
  color: oklch(var(--bc) / 0.8);
}
.wt-riley-options,
.wt-riley-views {
  display: none;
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
.wt-riley-host > .skittle-root .tclayout.stack > .tcside {
  margin-inline: 0 !important;
}
.wt-riley-host > .skittle-root .tclayout.stack > .tcbody {
  align-self: flex-start;
}
/* a new setting is being worked out: the last one's figures stay, faded */
.wt-riley-host.is-working > .skittle-root .tcbody {
  opacity: 0.5;
}
/* the Board view: his option boxes stay (the board follows them), his table is hidden, the whole page scrolls */
.wt-riley-page--board .wt-riley-host > .skittle-root .tcbody {
  display: none !important;
}
/* his sidefit.ts (87afee7) stands the aside beside the table with its own height taken back as a negative bottom margin
   and a max-height off <main>'s, both inline: with the table hidden, the boxes covered the board under them */
.wt-riley-page--board .wt-riley-host > .skittle-root .tcside {
  margin-bottom: 0 !important;
  max-height: none !important;
}
/* stacked above the table (a window too narrow to fit the boxes beside it: 820 px), his sidefit.ts sets the aside's
   width inline to the table's, measured off its heading cells; the table is hidden here, so the aside was 0 px wide and
   centred, and the Settings and Tierlist boxes came out 22 px wide, a word a line. The aside takes its boxes' own width
   (513 px at 820), at the page's left */
.wt-riley-page--board .wt-riley-host > .skittle-root .tclayout.stack > .tcside {
  width: auto !important;
  margin-inline: 0 !important;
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
/* the Table's key (TierListView #table-key): the long one on a wide screen; on a phone the short one stands in for the
   page's lead, so the table view is no taller than before it had a key */
.wt-tkey-short {
  display: none;
}
@media (max-width: 767px) {
  .wt-tkey-long,
  .wt-riley-page:not(.wt-riley-page--board):has(.wt-tkey-short) .wt-tlead-long {
    display: none;
  }
  .wt-tkey-short {
    display: inline;
  }
  .wt-riley-table-key {
    font-size: 0.75rem;
    line-height: 1.3;
  }
  .wt-riley-page:not(.wt-riley-page--board):has(.wt-tkey-short) [data-test-riley-lead] {
    display: none;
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
  .wt-riley-page:not(.wt-riley-page--options) .wt-riley-switch {
    display: none;
  }
  .wt-riley-page--options .wt-riley-host > .skittle-root.wt-riley-pages .tclayout.stack > .tcside {
    display: block;
    position: absolute !important;
    top: var(--wt-options-top, 10rem);
    right: var(--plus-gutter);
    left: var(--plus-gutter);
    max-height: none !important;
    padding: 0;
    border: 0;
    border-radius: var(--plus-r-card);
  }
}
</style>
