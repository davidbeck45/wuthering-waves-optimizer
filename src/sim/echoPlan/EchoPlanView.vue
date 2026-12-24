<template>
  <Nav cur-page="echo-plan" :disable-mobile-nav="true"></Nav>
  <div class="echo-plan plus-page plus-page--wide plus-stack" data-test-echo-plan>
    <PlusPageHeader title="Echo plan" intro="Which echo main stats to lock and which to discard in game, for the resonators you own.">
      <template v-if="hasRoster" #actions>
        <button type="button" class="plus-btn" data-test-echo-plan-copy @click="copyPlan">Copy as text</button>
      </template>
    </PlusPageHeader>

    <!-- empty: no roster yet -->
    <div v-if="!hasRoster" data-test-echo-plan-empty>
      <EmptyState account title="Bring your resonators in" text="The plan is made for the resonators you own, from what they wear, their saved builds and the usual builds for each.">
        <template #actions>
          <button type="button" class="plus-btn" data-test-echo-plan-cta="planned" @click="roster?.focusPicker()">Plan for resonators you want</button>
        </template>
      </EmptyState>
    </div>

    <template v-if="hasRoster">
      <Notice v-if="failed.length" tone="warn" role="alert" title="Some usual builds did not load." :summary="`For ${failed.map(characterShortName).join(', ')} the plan uses what they wear and their saved builds.`" data-test-echo-plan-load-error>
        <template #actions><button type="button" class="plus-btn" @click="retrySources">{{ TRY_AGAIN }}</button></template>
      </Notice>
      <Notice v-if="!storageOk" tone="warn" role="alert" title="This browser is not saving the page." summary="Its storage is blocked or full: your ticks and codes last until you close the tab." data-test-echo-plan-storage-error />
      <!-- what changed since the plan was set -->
      <Notice v-if="ready && (progress.changed.length || progress.newSets.length)" tone="warn" data-test-echo-plan-diff>
        <p>
          <template v-if="progress.changed.length">
            <b>{{ progress.changed.length }} Sonata{{ progress.changed.length === 1 ? "" : "s" }} changed</b>
            <span v-if="savedLabel"> since you set the plan ({{ savedLabel }})</span>:
            {{ names(progress.changed) }}.
          </template>
          <template v-if="newToSet.length">
            <b>New in the app:</b> {{ names(newToSet) }}. Set {{ newToSet.length === 1 ? "this card" : `these ${newToSet.length} cards` }} in game.
          </template>
          <template v-if="newIdle.length">
            <b>{{ newToSet.length ? "Also new" : "New in the app" }}:</b> {{ names(newIdle) }}. None of your resonators use
            {{ newIdle.length === 1 ? "it" : "them" }} yet, so {{ newIdle.length === 1 ? "it needs" : "they need" }} no plan.
          </template>
        </p>
        <template #actions>
          <button type="button" class="plus-btn" data-test-echo-plan-diff-show @click="setFilter('changed')">Show {{ progress.changed.length + newOnly.length === 1 ? "it" : "them" }}</button>
          <button v-if="progress.newSets.length" type="button" class="plus-btn plus-btn--ghost" data-test-echo-plan-diff-ack @click="acknowledgeNew">Got it</button>
        </template>
      </Notice>

      <div class="plus-stack plus-stack--item">
        <div class="plus-stats" data-test-echo-plan-kpis>
          <StatTile label="To set in game" :sub="`${progress.done.length} done`" :to="{ path: '/echo-plan', query: { show: 'todo' } }" data-test-echo-plan-kpi-todo @click="toGrid">
            <span data-test-echo-plan-kpi="todo">{{ ready ? progress.toUpdate.length : "–" }}</span>
          </StatTile>
          <StatTile label="Main stats to lock" :sub="ready ? `${plan.summary.discard} to discard` : undefined"><span data-test-echo-plan-kpi="keep">{{ ready ? plan.summary.keep : "–" }}</span></StatTile>
        </div>
        <div class="ep-for">
          <p class="plus-section-sub">For <span data-test-echo-plan-kpi="characters">{{ includedCount }}</span> resonator{{ includedCount === 1 ? "" : "s" }}{{ includedPlanned ? `, ${includedPlanned} of them planned` : "" }}.</p>
          <button type="button" class="plus-btn" data-test-echo-plan-to-setup @click="toSetup">
            <span>Rules<span class="max-md:sr-only">, Plan Code and resonators</span></span>
            <span v-if="rulesOn" class="ep-for__on plus-num" data-test-echo-plan-rules-on>{{ rulesOn }} on</span>
          </button>
        </div>
      </div>
    </template>

    <section v-if="hasRoster" ref="gridTop" class="scroll-mt-24" aria-labelledby="ep-cards">
      <SectionHead id="ep-cards" title="Your Sonatas">
        <template #info>
          <InfoPop id="echo-plan-chips" label="What the colours mean">
            <ul class="space-y-2">
              <li><span class="ep-chip ep-chip--keep pointer-events-none !min-h-0 py-0">Lock</span> one of your resonators wants it</li>
              <li><span class="ep-chip ep-chip--discard pointer-events-none !min-h-0 py-0">Discard</span> none of them do</li>
              <li><span class="inline-block size-2 rounded-full bg-primary"></span> you set it yourself</li>
            </ul>
            <p class="mt-2">Press a main stat for who wants it, or to choose for yourself.</p>
          </InfoPop>
        </template>
        <template #actions>
          <button v-if="progress.toUpdate.length" type="button" class="plus-btn" data-test-echo-plan-mark-all @click="onMarkAll">Mark all {{ progress.toUpdate.length }} done</button>
          <!-- one bulk press is one press back: the ticks and snapshots from before it return (memory only, until the next change) -->
          <button v-else-if="canUndoMarkAll" type="button" class="plus-btn" data-test-echo-plan-undo-mark-all @click="onUndoMarkAll">Undo mark all</button>
          <button v-else-if="progress.done.length" type="button" class="plus-btn" data-test-echo-plan-clear-ticks @click="onClearTicks">Clear ticks</button>
        </template>
      </SectionHead>
      <FilterBar v-model:query="query" label="Filter the Sonatas" placeholder="Sonata or resonator" :search-attrs="{ 'data-test-echo-plan-search': '' }">
        <template #lead><SegControl v-model="filter" label="Which Sonatas" :options="filters" /></template>
      </FilterBar>

      <!-- loading -->
      <div v-if="!ready" class="grid gap-3 md:grid-cols-2" aria-busy="true" data-test-echo-plan-skeleton>
        <div v-for="i in 6" :key="i" class="rounded-box border border-base-300 bg-base-100 p-3">
          <div class="flex items-center gap-3">
            <div class="skeleton size-11 shrink-0 rounded-lg"></div>
            <div class="flex-1 space-y-2">
              <div class="skeleton h-4 w-2/3"></div>
              <div class="skeleton h-3 w-1/3"></div>
            </div>
          </div>
          <div class="mt-4 space-y-2">
            <div class="skeleton h-7 w-full"></div>
            <div class="skeleton h-7 w-5/6"></div>
            <div class="skeleton h-7 w-1/2"></div>
          </div>
        </div>
      </div>

      <template v-else>
        <section v-if="shownTodo.length" class="grid items-start gap-3 md:grid-cols-2" data-test-echo-plan-grid>
          <SonataCard
            v-for="c in shownTodo.slice(0, limit)"
            :key="c.set"
            :card="c"
            :progress="progress.cards[c.set]!"
            @chip="openChip"
            @toggle-done="toggleDone" />
        </section>
        <div v-if="shownTodo.length > limit" class="mt-3 flex flex-wrap items-center justify-center gap-3 text-sm">
          <span class="text-base-content/75" data-test-echo-plan-count>Showing {{ limit }} of {{ shownTodo.length }}</span>
          <button type="button" class="plus-btn" data-test-echo-plan-more @click="limit = Infinity">Show {{ shownTodo.length - limit }} more</button>
        </div>

        <template v-if="shownDone.length">
          <h2 class="mt-6 mb-2 flex items-baseline gap-2 text-sm font-semibold">
            <span class="shrink-0 whitespace-nowrap">Set in game</span> <span class="font-normal text-base-content/75">· {{ shownDone.length }} ticked, and a card comes back up here if its plan changes</span>
          </h2>
          <section class="grid items-start gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-test-echo-plan-done-list>
            <SonataCard v-for="c in shownDone" :key="c.set" :card="c" :progress="progress.cards[c.set]!" @chip="openChip" @toggle-done="toggleDone" />
          </section>
        </template>

        <template v-if="shownOff.length">
          <h2 class="mt-6 mb-2 flex items-baseline gap-2 text-sm font-semibold">
            <span class="shrink-0 whitespace-nowrap">No plan</span> <span class="font-normal text-base-content/75">· nobody on your roster uses these, so leave them off in game</span>
          </h2>
          <section class="grid items-start gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-test-echo-plan-off>
            <SonataCard v-for="c in shownOff" :key="c.set" :card="c" :progress="progress.cards[c.set]!" @chip="openChip" @toggle-done="toggleDone" />
          </section>
        </template>

        <div v-if="!shownTodo.length && !shownDone.length && !shownOff.length" class="mt-3 rounded-box border border-dashed border-base-300 px-4 py-8 text-center text-sm text-base-content/75" data-test-echo-plan-none>
          <template v-if="query">No Sonata or resonator matches “{{ query }}”.</template>
          <template v-else-if="filter === 'todo'">Every Sonata is set in game. </template>
          <template v-else-if="filter === 'changed'">Nothing changed since you set the plan.</template>
          <template v-else>Nothing ticked yet.</template>
          <button type="button" class="plus-btn ml-2" @click="resetFilters">Show all</button>
        </div>
      </template>
    </section>

    <!-- what the plan is made from: set once, so it stands after the cards that are used every time (with no roster
         yet there are no cards, and it follows the empty state) -->
    <div id="ep-setup" ref="setup" class="ep-setup scroll-mt-24" tabindex="-1">
      <Fold v-if="hasRoster" v-model:open="rulesOpen" card title="Rules and Plan Code" :note="rulesOn ? `${rulesOn} on` : undefined" data-test-echo-plan-settings>
        <div class="grid gap-6 pt-1 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section class="min-w-0" aria-label="Plan rules" data-test-echo-plan-options>
          <div class="grid gap-x-5 gap-y-2.5 md:grid-cols-2">
            <label v-for="o in RULES" :key="o.id" class="flex cursor-pointer items-start gap-2.5">
              <input
                v-model="state.options[o.id]"
                type="checkbox"
                class="toggle toggle-primary toggle-sm mt-0.5 shrink-0"
                :data-test-echo-plan-option="o.id" />
              <span class="min-w-0">
                <span class="block text-sm font-medium leading-tight">{{ o.label }}</span>
                <span class="block text-xs leading-snug text-base-content/75">{{ o.hint }}</span>
              </span>
            </label>
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-base-300 pt-2.5">
            <span class="text-xs font-semibold text-base-content/80">Count</span>
            <label v-for="s in SOURCES" :key="s.id" class="flex cursor-pointer items-center gap-1.5 text-sm" :title="s.hint">
              <input v-model="state.options.sources[s.id]" type="checkbox" class="checkbox checkbox-xs" :data-test-echo-plan-source="s.id" />
              {{ s.label }}
            </label>
            <span v-if="loading" class="flex items-center gap-1 text-xs text-base-content/75" data-test-echo-plan-loading>
              <span class="loading loading-spinner loading-xs"></span> loading presets…
            </span>
          </div>
          </section>
          <EchoPlanCodes :codes="state.codes" :server="state.server" @server="(id) => (state.server = id)" @code="setCode" />
        </div>
      </Fold>
      <EchoPlanRoster
        ref="roster"
        :roster="wants.roster"
        :owned-keys="ownedKeys"
        :planned-keys="plannedKeys"
        :unarmed-keys="unarmedKeys"
        :include-planned="state.options.includePlanned"
        @add="addPlanned"
        @remove="removePlanned"
        @toggle-excluded="toggleExcluded" />
    </div>

    <NextLinks v-if="hasRoster" :links="NEXT" />
    <Fold card title="How to use the plan in game" data-test-echo-plan-help>
      <div class="ep-help">
      <ol class="list-decimal space-y-1 pl-5">
        <li>In game, open <b>Echo Management</b> and pick a Sonata Effect. Since 3.2 every new echo is locked or marked for discard by its main stat, per COST 4 / 3 / 1 row of that Sonata.</li>
        <li>Lock the main stats marked <span class="ep-chip ep-chip--keep pointer-events-none !min-h-0 py-0">Lock</span> here and set the rest of the row to discard.</li>
        <li>Tick <b>Done</b> on the card. After a patch, a roster change or a switch flip, the cards you have to redo light up, nothing else.</li>
      </ol>
      <ul class="mt-2 list-disc space-y-1 pl-5 text-xs text-base-content/80">
        <li>Plan Codes live on the game's servers: this app can't create or read one, so you set the grid by hand once. Share your plan in game and keep its code here.</li>
        <li>A Sonata nobody on your roster uses gets <b>no plan</b> (the game leaves its echoes alone) unless you switch on <b>Throw unused Sonatas</b>.</li>
        <li>The game's own <b>Auto-Discard Non-5-Star Echoes</b> switch handles 2–4★ echoes; <b>Manage Owned Echoes</b> applies the plan to echoes you already own: check its discard list before you confirm.</li>
        <li>Since 3.7 un-upgraded echoes of the same type, Sonata and main stat stack: Locked + unmarked stays Locked, Discarded + unmarked stays Discarded, Locked + Discarded becomes Locked. The plan doesn't change for it.</li>
        <li>Each resonator counts what they wear now, every saved build, the curated presets and the wuwa_calc loadouts. A split build (3pc + 2pc) is kept in both Sonatas, and a wanted 4-cost Crit. Rate or Crit. DMG keeps its pair unless you switch that off. Press any chip to see who wants it and to pin it yourself.</li>
      </ul>
        <p class="mt-3 text-xs text-base-content/75">Released content only. wuwa_calc loadouts by Riley31415, curated presets by the Wuthering Tools community.</p>
      </div>
    </Fold>

    <EchoPlanChipSheet :card="sheetCard" :chip="sheetChip" @override="onOverride" @close="sheet = null" />
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ /echo-plan — the Echo Management Plan builder (batch 2). See useEchoPlan.ts for the state and
// plan.ts for the rules; src/sim/README.md § "Echo plan" for the whole picture.
import { computed, nextTick, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useToast } from "../../composables/useToast";
import { useConfirm } from "../../composables/useConfirm";
import type { ChipId } from "./catalog";
import EchoPlanChipSheet from "./EchoPlanChipSheet.vue";
import EchoPlanCodes from "./EchoPlanCodes.vue";
import EchoPlanRoster from "./EchoPlanRoster.vue";
import { characterName, characterShortName } from "./names";
import type { Verdict } from "./plan";
import SonataCard from "./SonataCard.vue";
import type { ServerId } from "./storage";
import { useEchoPlan } from "./useEchoPlan";
import { firstRows } from "../display/pageSize";
import { TRY_AGAIN } from "../display/terms";
import EmptyState from "../ui/EmptyState.vue";
import FilterBar from "../ui/FilterBar.vue";
import Fold from "../ui/Fold.vue";
import InfoPop from "../ui/InfoPop.vue";
import NextLinks from "../ui/NextLinks.vue";
import Notice from "../ui/Notice.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import SectionHead from "../ui/SectionHead.vue";
import SegControl from "../ui/SegControl.vue";
import StatTile from "../ui/StatTile.vue";
import "./echoPlan.css";
import { scrollBehavior } from "../a11y/shellA11y"; // smooth unless the system asks for less motion

useDocumentTitle(
  "Echo plan — Wuthering Waves Calculator & Optimizer",
  "Build the in-game Echo Management plan from your roster: which COST 4 / 3 / 1 main stats to lock and which to discard for every Sonata, and what changed since the last patch.",
);

const model = useEchoPlan();
const {
  state,
  storageOk,
  plan,
  progress,
  wants,
  ownedKeys,
  unarmedKeys,
  plannedKeys,
  hasRoster,
  loading,
  ready,
  failed,
  retrySources,
  toggleDone,
  markAllDone,
  canUndoMarkAll,
  undoMarkAll,
  clearTicks,
  acknowledgeNew,
  setOverride,
  addPlanned,
  removePlanned,
  toggleExcluded,
} = model;
const { showToast } = useToast();
const { confirm } = useConfirm();

// "Mark all done" ticks every card and takes its grid snapshot in one tap; "Clear ticks" also forgets the snapshots the
// "changed since you set the plan" check compares against (2026-11-02 desktop audit, D20)
function onMarkAll(): void {
  const n = markAllDone();
  showToast(`Marked ${n} Sonata${n === 1 ? "" : "s"} done. "Undo mark all" puts back the ticks you had before.`, "success", 6000);
}
function onUndoMarkAll(): void {
  if (undoMarkAll()) showToast("Ticks put back as they were before Mark all.", "info", 4000);
}
async function onClearTicks(): Promise<void> {
  const n = progress.value.done.length;
  const ok = await confirm(
    `Untick all ${n} Sonata${n === 1 ? "" : "s"}? The plan also forgets what each card looked like when you ticked it, so it can no longer tell you which ones changed since you set the plan.`,
    { title: "Clear ticks", confirmLabel: "Clear ticks", variant: "warning" },
  );
  if (ok) clearTicks();
}

const RULES = [
  {
    id: "pairCrit",
    label: "Pair the crit 4-costs",
    hint: "Where someone wants a 4-cost Crit. Rate, lock Crit. DMG too (and the other way): a build takes whichever its substats need.",
  },
  { id: "keepAll4", label: "Keep every 4-cost", hint: "Lock all six 4-cost main stats of a planned Sonata, to re-roll the main stat later." },
  { id: "throwUnused", label: "Throw unused Sonatas", hint: "Discard every echo of a Sonata nobody on your roster uses. Off: those get no plan." },
  { id: "includePlanned", label: "Count planned resonators", hint: "Add the resonators you plan to pull or build (under Resonators)." },
] as const;
const SOURCES = [
  { id: "builds", label: "What they wear & saved builds", hint: "Each owned resonator's equipped echoes and every saved build" },
  { id: "presets", label: "Curated presets", hint: "The echo presets shipped with each resonator" },
  { id: "engine", label: "wuwa_calc loadouts", hint: "Riley31415's engine: the sets and main stats it runs each resonator with" },
] as const;

const NEXT = [
  { title: "See which echo to farm next", text: "The slot that gains your builds the most", to: "/echo-lab?tab=farm" },
  { title: "Sort the echoes you have", text: "Keep, level or feed", to: "/echo-lab" },
  { title: "Open your inventory", text: "Add, scan or edit echoes", to: "/inventory" },
];
const rulesOn = computed(() => RULES.filter((r) => state.options[r.id]).length);
const roster = ref<InstanceType<typeof EchoPlanRoster> | null>(null);
const setup = ref<HTMLElement | null>(null);
const rulesOpen = ref(false);
async function toSetup(): Promise<void> {
  rulesOpen.value = true; // the button says "Rules": they are what stands there, not one more press
  await nextTick();
  setup.value?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  setup.value?.focus({ preventScroll: true });
}
const gridTop = ref<HTMLElement | null>(null);
type Filter = "all" | "todo" | "changed" | "done";
/** `?show=todo`: what the "To set" tile opens, so Back and a reload keep it */
const route = useRoute();
const router = useRouter();
const queryShow = (): Filter => (["todo", "changed", "done"].includes(route.query.show as string) ? (route.query.show as Filter) : "all");
const filter = ref<Filter>(queryShow());
watch(() => route.query.show, () => (filter.value = queryShow()));
watch(filter, (f) => {
  if (f !== queryShow()) void router.replace({ query: f === "all" ? {} : { show: f } });
});
const query = ref("");
/** a phone shows the first cards to set and the rest on a press; a ticked card makes room for the next one */
const limit = ref(firstRows(Infinity, 8));

const includedCount = computed(() => wants.value.roster.filter((r) => !r.excluded).length);
/** planned ones among them: none while the "Count planned resonators" rule is off, nor one left out by hand */
const includedPlanned = computed(() => wants.value.roster.filter((r) => r.planned && !r.excluded).length);
const newOnly = computed(() => progress.value.newSets.filter((s) => !progress.value.changed.includes(s)));
/** a patch's new Sonatas: the ones the roster wants (a card to set in game) and the ones nobody uses (no plan needed) */
const newToSet = computed(() => newOnly.value.filter((s) => progress.value.cards[s]?.status === "todo"));
const newIdle = computed(() => newOnly.value.filter((s) => progress.value.cards[s]?.status !== "todo"));
const filters = computed(() => [
  { value: "all" as Filter, label: "All", attrs: { "data-test-echo-plan-filter": "all" }, count: plan.value.cards.length },
  { value: "todo" as Filter, label: "To set", attrs: { "data-test-echo-plan-filter": "todo" }, count: progress.value.toUpdate.length },
  { value: "changed" as Filter, label: "Changed", attrs: { "data-test-echo-plan-filter": "changed" }, count: progress.value.changed.length + newOnly.value.length },
  { value: "done" as Filter, label: "Done", attrs: { "data-test-echo-plan-filter": "done" }, count: progress.value.done.length },
]);

const savedLabel = computed(() =>
  state.savedAt ? new Date(state.savedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "",
);

function matches(set: string): boolean {
  const card = plan.value.cards.find((c) => c.set === set)!;
  const q = query.value.trim().toLowerCase();
  if (q) {
    const hay = [card.name, card.appName ?? "", ...card.characters.map(characterName)].join(" ").toLowerCase();
    if (!hay.includes(q)) return false;
  }
  const p = progress.value.cards[set]!;
  switch (filter.value) {
    case "todo":
      return p.status === "todo" || p.status === "changed";
    case "changed":
      return p.status === "changed" || p.isNew;
    case "done":
      return p.status === "done";
    default:
      return true;
  }
}

const statusOf = (set: string) => progress.value.cards[set]?.status;
/** the working list (still to set, or changed since ticked), then the ticked ones, then the Sonatas with no plan */
const shownTodo = computed(() => plan.value.cards.filter((c) => (statusOf(c.set) === "todo" || statusOf(c.set) === "changed") && matches(c.set)));
const shownDone = computed(() => plan.value.cards.filter((c) => statusOf(c.set) === "done" && matches(c.set)));
const shownOff = computed(() => plan.value.cards.filter((c) => statusOf(c.set) === "idle" && matches(c.set)));

function setFilter(f: Filter): void {
  filter.value = f;
  toGrid();
}
function toGrid(): void {
  gridTop.value?.scrollIntoView({ block: "start", behavior: scrollBehavior() });
}
function resetFilters(): void {
  filter.value = "all";
  query.value = "";
}

const names = (sets: string[]): string => {
  const list = sets.map((s) => plan.value.cards.find((c) => c.set === s)?.name ?? s);
  return list.length > 4 ? `${list.slice(0, 4).join(", ")} and ${list.length - 4} more` : list.join(", ");
};

// chip sheet
const sheet = ref<{ set: string; chip: ChipId } | null>(null);
const sheetCard = computed(() => (sheet.value ? (plan.value.cards.find((c) => c.set === sheet.value!.set) ?? null) : null));
const sheetChip = computed(() => sheetCard.value?.rows.flatMap((r) => r.chips).find((c) => c.id === sheet.value!.chip) ?? null);
const openChip = (set: string, chip: ChipId): void => {
  sheet.value = { set, chip };
};
const onOverride = (verdict: Verdict | null): void => {
  if (sheet.value) setOverride(sheet.value.set, sheet.value.chip, verdict);
};

function setCode(server: ServerId, code: string): void {
  model.setCode(server, code);
}

async function copyPlan(): Promise<void> {
  try {
    await navigator.clipboard.writeText(model.text());
    showToast("Plan copied as text", "success", 2500);
  } catch {
    showToast("Couldn't reach the clipboard", "warning");
  }
}
</script>
