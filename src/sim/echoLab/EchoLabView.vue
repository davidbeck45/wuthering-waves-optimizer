<template>
  <Nav cur-page="echo-lab" :disable-mobile-nav="true"></Nav>
  <div class="echo-lab plus-page" data-test-echo-lab>
    <!-- header: the shared page header (src/sim/ui/PlusPageHeader.vue) -->
    <PlusPageHeader title="Echo Lab" intro="Keep, tune, re-roll or feed: every number is this app's damage engine on each character's best rotation.">
      <template #icon>
        <!-- below 1024 px the app's header names the page and the H1 is for a screen reader: the icon and badge go with it -->
        <div class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary max-lg:hidden" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="size-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 3h6M10 3v6.5L4.6 18.2A2 2 0 0 0 6.3 21h11.4a2 2 0 0 0 1.7-2.8L14 9.5V3" />
            <path d="M7.5 15h9" />
          </svg>
        </div>
      </template>
      <template #badge><span class="badge badge-primary badge-outline badge-sm font-semibold max-lg:hidden" aria-hidden="true">Tools+</span></template>
      <template #actions>
        <EchoLabPopover id="about" label="How the Echo Lab decides">
          <p>Each built character (weapon and five echoes) is scored on their best rotation, picked the way My roster rankings picks it, against a level 100 enemy at 20 % resistance.</p>
          <p>Every inventory echo is tried in every slot it may go into: same cost, a main-echo slot only takes another copy of that echo, a species once per build. Set bonuses that break or complete and the main-echo buff are recomputed exactly as the calculator's swap badges do.</p>
          <p>Swaps keep every active set bonus and any Healing Bonus, and lose at most one Energy Regen roll (12.4), because a damage engine values none of team buffs, healing and Energy Regen.</p>
          <p class="opacity-70">Keep: an upgrade for someone, worn, or worth tuning. Spare: within 2 % of its best owner's echo, a gamble to tune, or good substats with no slot today. Feed: no gain for anyone.</p>
        </EchoLabPopover>
        <span
          v-if="pass && !passStatus.running"
          class="text-xs opacity-60 max-sm:flex-1"
          :data-saved-result="passSavedAt ?? undefined"
          :title="savedNote.title || undefined"
          data-test-echo-lab-meta>
          {{ pass.bestOwner.scorings.toLocaleString("en-US") }} engine runs · {{ savedNote.text ?? (passStatus.cached ? "cached" : `${(pass.ms / 1000).toFixed(1)} s`) }}
        </span>
        <button
          v-if="canRun"
          type="button"
          class="btn btn-sm"
          :class="pass ? 'btn-ghost' : 'btn-primary'"
          :disabled="passStatus.running"
          data-test-echo-lab-run
          @click="lab.refresh({ force: true })">
          {{ pass ? RUN_AGAIN : "Run" }}
        </button>
      </template>
    </PlusPageHeader>

    <!-- empty states: nothing to judge, or nobody to judge it against (a pass with no five-echo build would feed everything) -->
    <div v-if="!canRun || noBuilds" class="mt-4 rounded-box border border-base-300 bg-base-100 p-6" data-test-echo-lab-empty>
      <h2 class="text-lg font-semibold">{{ !lab.echoCount.value ? "Bring your echoes in" : "Build a character to compare echoes against" }}</h2>
      <p class="mt-1 max-w-2xl text-sm opacity-70">
        The Echo Lab judges every echo in your inventory against the characters you have built (a weapon and five echoes).
        <template v-if="!lab.echoCount.value">Your inventory is empty.</template>
        <template v-else-if="noBuilds">No character with a weapon wears five echoes yet, so there is nothing to compare your {{ lab.echoCount.value }} echoes against.</template>
        <template v-else>You have {{ lab.echoCount.value }} echoes but no character with a weapon yet.</template>
      </p>
      <div class="mt-4 grid gap-3 sm:grid-cols-3">
        <RouterLink v-for="c in ctas" :key="c.to" :to="c.to" class="group rounded-box border border-base-300 bg-base-200 p-4 text-base-content no-underline transition-colors hover:border-primary" :data-test-echo-lab-cta="c.id">
          <div class="font-semibold text-primary">{{ c.title }} ›</div>
          <p class="mt-1 text-sm text-base-content/70">{{ c.text }}</p>
        </RouterLink>
      </div>
    </div>

    <template v-else>
      <!-- KPIs -->
      <div class="echo-lab__kpis mt-3 grid grid-cols-3 gap-2 lg:grid-cols-6" :class="tab !== 'verdicts' && 'max-sm:hidden'" data-test-echo-lab-kpis>
        <component
          :is="k.verdict ? 'button' : 'div'"
          v-for="k in kpis"
          :key="k.id"
          :type="k.verdict ? 'button' : undefined"
          class="min-w-0 rounded-box border bg-base-100 px-3 py-2.5 text-left transition-colors max-sm:px-2.5 max-sm:py-2"
          :class="[k.verdict ? 'hover:border-base-content/30' : 'max-sm:hidden', kpiOn(k.verdict) ? 'border-primary ring-2 ring-primary/40' : 'border-base-300']"
          :title="k.verdict ? `Show the ${k.label.toLowerCase()} verdicts` : undefined"
          :aria-pressed="k.verdict ? kpiOn(k.verdict) : undefined"
          :data-test-echo-lab-kpi="k.id"
          @click="k.verdict && showVerdict(k.verdict)">
          <div class="flex items-center gap-1.5 truncate text-[0.65rem] font-semibold uppercase tracking-wide opacity-60">
            <span v-if="k.verdict" class="size-1.5 shrink-0 rounded-full" :class="`el-dot--${k.verdict}`" aria-hidden="true"></span>
            <span class="max-sm:hidden">{{ k.label }}</span><span class="sm:hidden">{{ k.short }}</span>
          </div>
          <div class="mt-0.5 flex min-w-0 items-baseline gap-1.5">
            <span class="font-mono text-2xl font-bold tabular-nums max-sm:text-xl" :class="k.class">{{ k.value }}</span>
            <span v-if="k.sub" class="truncate text-xs opacity-60 max-sm:hidden">{{ k.sub }}</span>
          </div>
        </component>
        <!-- a phone: the three counts that are not buttons, as one line under the Keep / Spare / Feed tiles -->
        <p class="col-span-3 text-xs opacity-70 sm:hidden" data-test-echo-lab-kpi-line>{{ kpiLine }}</p>
      </div>

      <!-- progress -->
      <div v-if="passStatus.running" class="mt-3 rounded-box border border-primary/40 bg-base-100 px-4 py-3" data-test-echo-lab-progress>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="loading loading-spinner loading-sm text-primary"></span>
          <span class="text-sm font-medium" role="status">{{ phaseLabel(passStatus.progress?.phase) }}</span>
          <span v-if="passStatus.progress?.label" class="truncate text-xs opacity-60">{{ progressLabel }}</span>
          <span class="ml-auto font-mono text-xs tabular-nums opacity-60">{{ passStatus.progress ? `${passStatus.progress.done} / ${passStatus.progress.total}` : "" }}</span>
          <button type="button" class="btn btn-ghost btn-xs" data-test-echo-lab-cancel @click="lab.cancel()">Cancel</button>
        </div>
        <div class="mt-2 flex gap-1" aria-hidden="true">
          <div v-for="(p, i) in PASS_PHASES" :key="p" class="h-1.5 flex-1 overflow-hidden rounded-full bg-base-300">
            <div class="h-full rounded-full bg-primary transition-[width] duration-200" :style="{ width: phaseFill(i) }"></div>
          </div>
        </div>
      </div>
      <div v-if="passStatus.error" class="alert alert-error mt-3 text-sm" data-test-echo-lab-error>
        <span>The Echo Lab stopped: {{ passStatus.error }}</span>
        <button type="button" class="btn btn-sm" @click="lab.refresh({ force: true })">{{ TRY_AGAIN }}</button>
      </div>
      <div v-if="!pass && passStatus.cancelled && !passStatus.running" class="mt-3 rounded-box border border-dashed border-base-300 px-4 py-8 text-center text-sm opacity-70" data-test-echo-lab-cancelled>
        Cancelled. <button type="button" class="link link-primary" @click="lab.refresh({ force: true })">Run the Echo Lab</button>
      </div>

      <!-- tabs: two a row on a phone (a short name wraps inside its button rather than run past it at 360 px and 130 % text), three a row below xl (six in one row ran past a 768 px tablet at 130 % text), one row from xl -->
      <div v-if="pass" class="mt-4">
        <nav
          ref="tabStrip"
          class="echo-lab__tabs mb-3 flex gap-1 overflow-x-auto rounded-box bg-base-200 p-1 sm:grid sm:grid-cols-3 sm:overflow-visible xl:flex xl:w-fit"
          :class="{ 'echo-lab__tabs--more-right': stripMore.right, 'echo-lab__tabs--more-left': stripMore.left }"
          :data-test-echo-lab-tabs-more="stripMore.right ? 'right' : stripMore.left ? 'left' : 'none'"
          aria-label="Echo Lab views"
          @scroll.passive="readStrip">
          <button
            v-for="t in tabs"
            :key="t.id"
            type="button"
            class="echo-lab__tab flex min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors max-sm:shrink-0 max-sm:whitespace-nowrap"
            :class="tab === t.id ? 'bg-base-100 shadow-sm text-base-content' : 'opacity-70 hover:opacity-100'"
            :aria-current="tab === t.id ? 'true' : undefined"
            :data-test-echo-lab-tab="t.id"
            @click="tab = t.id">
            <span class="max-sm:hidden">{{ t.label }}</span><span class="sm:hidden">{{ t.short }}</span>
            <span v-if="t.count !== null" class="badge badge-sm" :class="tab === t.id ? 'badge-primary' : 'badge-ghost'">{{ t.count }}</span>
          </button>
        </nav>

        <p v-if="floorsMissing" role="status" class="alert alert-warning mb-3 text-left text-sm" data-test-echo-lab-floors-missing>
          The Energy check did not finish, so these scores leave out the Energy Regen some builds need and can read high. Open this tab again or press {{ RUN_AGAIN }} to ask again.
        </p>
        <p v-if="askedNote" role="status" class="mb-3 rounded-box border border-base-300 bg-base-100 px-3 py-2 text-left text-sm" data-test-echo-lab-left-out>{{ askedNote }}</p>
        <EchoLabVerdicts v-if="tab === 'verdicts'" v-model:filters="filters" :result="pass.bestOwner" />
        <EchoLabTune v-else-if="tab === 'tune'" :result="pass.bestOwner" />
        <EchoLabPlan v-else-if="tab === 'plan'" :result="tunerPlan" :status="tunerStatus" @run="(force) => lab.runTunerPlan({ force })" @farm="tab = 'farm'" />
        <EchoLabFarm
          v-else-if="tab === 'farm'"
          :result="farm"
          :status="farmStatus"
          :team-of="lab.farmTeamOf"
          @run="(force) => lab.runFarm({ force })"
          :focus="farmFocus"
          @team="(characterId, slot) => lab.runFarmTeam(characterId, slot)" />
        <EchoLabSets v-else-if="tab === 'sets'" v-model:character="rerollCharacter" :characters="pass.bestOwner.characters" :preferred="activeCharacter" @farm="showFarm" />
        <EchoLabReroll v-else-if="tab === 'reroll'" v-model:character="rerollCharacter" :result="pass.bestOwner" :benchmarks="benchmarks" :preferred="activeCharacter" @transducers="tab = 'transducers'" />
        <EchoLabTransducers v-else-if="tab === 'transducers'" v-model:view="transducerView" :result="pass.bestOwner" @reroll="showReroll" @tune="tab = 'tune'" />
        <EchoLabBenchmark v-else-if="tab === 'benchmark'" :result="benchmarks" :status="benchStatus" @run="(force) => lab.runBenchmarks({ force })" />

        <p v-if="pass.bestOwner.skipped.length" class="mt-4 text-xs opacity-60" data-test-echo-lab-skipped>
          Left out: <span v-for="(s, i) in pass.bestOwner.skipped" :key="s.id">{{ characterName(s.id) }} ({{ s.reason }}){{ i < pass.bestOwner.skipped.length - 1 ? ", " : "" }}</span>
        </p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — the /echo-lab page: the engine-backed echo decisions (src/sim/echoLab/, run in a Web
// Worker) in eight views — inventory verdicts, Tune or Feed, the Tuner plan, Farm next, the Set lab, the re-roll advisor,
// the Transducer ranking and the build benchmark. Header KPIs, progress with cancel, results cached per account (useEchoLab.ts). Works in the v3 and
// the classic UI.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import type { EchoVerdictKind } from "./bestOwner";
import EchoLabBenchmark from "./EchoLabBenchmark.vue";
import EchoLabFarm from "./EchoLabFarm.vue";
import EchoLabPlan from "./EchoLabPlan.vue";
import EchoLabPopover from "./EchoLabPopover.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import EchoLabReroll from "./EchoLabReroll.vue";
import EchoLabSets from "./EchoLabSets.vue";
import EchoLabTransducers from "./EchoLabTransducers.vue";
import EchoLabTune from "./EchoLabTune.vue";
import EchoLabVerdicts from "./EchoLabVerdicts.vue";
import { DEFAULT_FILTERS, characterName, echoName, leftOutNote, phaseLabel, type VerdictFilters } from "./echoLabView";
import { useEchoLab } from "./useEchoLab";
import { viewFromQuery, viewToQuery, type TransducerView } from "./transducerView";
import { onAccountAdopted } from "../storage/crossTabSync";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { RUN_AGAIN, TRY_AGAIN } from "../display/terms";
import { useSavedNote } from "../persist/useSavedNote";
import "./echoLab.css";

type TabId = "verdicts" | "tune" | "plan" | "farm" | "sets" | "reroll" | "transducers" | "benchmark";
const TAB_IDS: TabId[] = ["verdicts", "tune", "plan", "farm", "sets", "reroll", "transducers", "benchmark"];
const PASS_PHASES = ["characters", "weights", "echoes"] as const;

// each page sets its own tab title (Ryan's #672)
useDocumentTitle(
  "Echo Lab — Wuthering Waves Calculator & Optimizer",
  "Keep, tune, re-roll or feed: every echo in your inventory judged by the calculator's damage engine on your real builds, with Tune-or-Feed odds, a Tuner plan for what you have, which echo to farm next for each slot, which set is truly best for a character, Transducer advice and a build benchmark.",
);

const route = useRoute();
const router = useRouter();
const lab = useEchoLab();
const { pass, passStatus, passSavedAt, benchmarks, benchStatus, tunerPlan, tunerStatus, farm, farmStatus } = lab;
// Wuthering Tools+ saved results: a pass read back from this browser says when it was saved
const savedNote = useSavedNote(() => passSavedAt.value, RUN_AGAIN);
const activeCharacter = computed(() => (useCharacterStore() as unknown as { activeCharacter: string | null }).activeCharacter ?? null);

const canRun = computed(() => lab.echoCount.value > 0 && lab.builtCount.value > 0);
/** this tab's figures were worked out without every ER need (useEchoLab `lookupErNeeds`) */
const floorsMissing = computed(() => (tab.value === "benchmark" ? lab.benchmarksShort.value && !!benchmarks.value && !benchStatus.running : (tab.value === "sets" || tab.value === "reroll" || tab.value === "transducers") && lab.needsShort.value));
/** the pass found no character with a weapon and five echoes: no verdict means anything (every echo would read Feed) */
const noBuilds = computed(() => !!pass.value && !passStatus.running && pass.value.bestOwner.characters.length === 0);

// the tab and the re-roll character live in the URL, so the calculator can link straight to them
// (and `?echo=<id>`, the inventory's Echo Lab chips: that one echo's verdict row, opened)
const queryEcho = (): string => (typeof route.query.echo === "string" ? route.query.echo : "");
const queryTab = (): TabId => (queryEcho() ? "verdicts" : TAB_IDS.includes(route.query.tab as TabId) ? (route.query.tab as TabId) : "verdicts");
const tab = ref<TabId>(queryTab());
const rerollCharacter = ref<string | null>(typeof route.query.character === "string" ? route.query.character : null);
const filters = ref<VerdictFilters>({ ...DEFAULT_FILTERS, echo: queryEcho() });
/** the Transducers tab's filters, budget and switches (all in the address, transducerView.ts) */
const transducerView = ref<TransducerView>(viewFromQuery(queryTab() === "transducers" ? route.query : {}));
/** the Transducers tab's "on the Re-roll tab" link: that resonator, line by line */
function showReroll(characterId: string): void {
  rerollCharacter.value = characterId;
  tab.value = "reroll";
}
/** the character the link asked for: the Set lab and Re-roll tabs move on from one they can't show, and this says so
 *  until the player picks someone themselves */
const askedCharacter = ref(rerollCharacter.value);
watch(rerollCharacter, (_now, was) => {
  if (was !== askedCharacter.value) askedCharacter.value = null;
});
const askedNote = computed(() => {
  const asked = askedCharacter.value;
  const r = pass.value?.bestOwner;
  if (!asked || !r || (tab.value !== "sets" && tab.value !== "reroll") || r.characters.some((c) => c.id === asked)) return null;
  return leftOutNote(asked, rerollCharacter.value === asked ? null : rerollCharacter.value, r.skipped);
});
/** the character the Set lab's "Farm next" link asked Farm next to show */
const farmFocus = ref<string | null>(null);
function showFarm(characterId: string): void {
  farmFocus.value = characterId;
  tab.value = "farm";
}
watch([tab, rerollCharacter, () => filters.value.echo, transducerView], ([t, c, e, v]) => {
  const query: Record<string, string> = {};
  if (t !== "verdicts") query.tab = t;
  if ((t === "reroll" || t === "sets") && c) query.character = c;
  if (t === "verdicts" && e) query.echo = e;
  if (t === "transducers") Object.assign(query, viewToQuery(v));
  const now = Object.fromEntries(Object.entries(route.query).filter(([, x]) => typeof x === "string")) as Record<string, string>;
  const same = Object.keys(query).length === Object.keys(now).length && Object.entries(query).every(([k, x]) => now[k] === x);
  if (!same) void router.replace({ query });
});
// a link to the Transducers tab with filters while the page is open (the palette, What's new) lands on them
watch(
  () => route.query,
  (q) => {
    if (queryTab() !== "transducers") return;
    const asked = viewFromQuery(q);
    if (JSON.stringify(viewToQuery(asked)) !== JSON.stringify(viewToQuery(transducerView.value))) transducerView.value = asked;
  },
);
// another chip tapped while the page is up (the palette, a second link): show that echo
watch(
  () => route.query.echo,
  () => {
    const e = queryEcho();
    if (!e || e === filters.value.echo) return;
    filters.value = { ...DEFAULT_FILTERS, echo: e };
    tab.value = "verdicts";
  },
);
// a link to another tab while the page is open (the palette's "Which echo should I farm next?") moves the tab too
watch(
  () => route.query.tab,
  () => {
    const t = queryTab();
    if (t !== tab.value) tab.value = t;
  },
);
// a phone's tab strip scrolls sideways: the open tab is brought into it (on a link to a later tab, and on a tap)
const tabStrip = ref<HTMLElement | null>(null);
function showOpenTab(): void {
  const strip = tabStrip.value;
  const on = strip?.querySelector<HTMLElement>('[aria-current="true"]');
  if (!strip || !on || strip.scrollWidth <= strip.clientWidth) return;
  const left = on.offsetLeft - strip.offsetLeft;
  if (left < strip.scrollLeft || left + on.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = Math.max(0, left - 8);
}
watch([tab, pass], () => void nextTick(() => (showOpenTab(), readStrip())), { flush: "post" });
/** which ends of the phone's strip hold tabs out of view: that edge fades, the cue that it scrolls (two of eight fit) */
const stripMore = ref({ left: false, right: false });
function readStrip(): void {
  const strip = tabStrip.value;
  const scrolls = !!strip && strip.scrollWidth > strip.clientWidth + 1;
  const left = scrolls && strip!.scrollLeft > 1;
  const right = scrolls && strip!.scrollLeft + strip!.clientWidth < strip!.scrollWidth - 1;
  if (left !== stripMore.value.left || right !== stripMore.value.right) stripMore.value = { left, right };
}
onMounted(() => {
  if (typeof window === "undefined") return;
  window.addEventListener("resize", readStrip, { passive: true });
  void nextTick(readStrip);
});
onBeforeUnmount(() => {
  if (typeof window !== "undefined") window.removeEventListener("resize", readStrip);
});
watch(tab, (t) => {
  if (t === "benchmark") void lab.runBenchmarks();
  if (t === "plan") void lab.runTunerPlan();
  if (t === "farm") void lab.runFarm();
});
// Farm next's team figures follow the team-buff switch (the palette can flip it while the tab is open)
watch(autoTeamBuffs, () => {
  if (tab.value === "farm") void lab.runFarm();
});

/** a Keep / Spare / Feed KPI is on while the verdict list shows that verdict */
const kpiOn = (verdict: EchoVerdictKind | null): boolean => !!verdict && tab.value === "verdicts" && filters.value.verdict === verdict;
async function showVerdict(verdict: EchoVerdictKind): Promise<void> {
  filters.value = { ...DEFAULT_FILTERS, verdict };
  tab.value = "verdicts";
  // the list starts a screen or more below the KPIs on a phone: bring it up so the tap visibly does something
  await nextTick();
  const list = document.querySelector<HTMLElement>("[data-test-echo-lab-verdicts]");
  if (!list) return;
  const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  const top = list.getBoundingClientRect().top;
  if (top > navH && top < window.innerHeight * 0.45) return; // already in view near the top
  const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: Math.max(0, window.scrollY + top - navH - 8), behavior: reduce ? "auto" : "smooth" });
}

const counts = computed(() => pass.value?.bestOwner.counts ?? { keep: 0, spare: 0, feed: 0 });
const kpis = computed(() => {
  const r = pass.value?.bestOwner;
  const upgrades = r ? r.echoes.filter((e) => e.reason === "upgrade").length : null;
  const upgradeChars = r ? r.characters.filter((c) => c.upgrades > 0).length : 0;
  const dash = "—";
  return [
    { id: "echoes", label: "Echoes judged", short: "Echoes", value: r ? r.echoes.length : lab.echoCount.value, sub: r && r.echoes.length !== lab.echoCount.value ? `of ${lab.echoCount.value}` : "", class: "", verdict: null },
    { id: "characters", label: "Built characters", short: "Builds", value: r ? r.characters.length : lab.builtCount.value, sub: r?.skipped.length ? `+${r.skipped.length} left out` : "", class: "", verdict: null },
    { id: "upgrades", label: "Upgrades waiting", short: "Upgrades", value: upgrades ?? dash, sub: upgrades ? `for ${upgradeChars}` : "", class: upgrades ? "el-up" : "", verdict: null },
    { id: "keep", label: "Keep", short: "Keep", value: r ? counts.value.keep : dash, sub: "", class: "", verdict: "keep" as const },
    { id: "spare", label: "Spare", short: "Spare", value: r ? counts.value.spare : dash, sub: "", class: "", verdict: "spare" as const },
    { id: "feed", label: "Feed", short: "Feed", value: r ? counts.value.feed : dash, sub: "", class: "", verdict: "feed" as const },
  ];
});

/** a phone's line under the Keep / Spare / Feed tiles: the three counts that are not filters */
const kpiLine = computed(() =>
  kpis.value
    .filter((k) => !k.verdict)
    .map((k) => `${k.value} ${k.short.toLowerCase()}${k.sub ? ` (${k.sub})` : ""}`)
    .join(" · "),
);

const tabs = computed(() => {
  const r = pass.value?.bestOwner;
  return [
    { id: "verdicts" as const, label: "Inventory verdicts", short: "Verdicts", count: r ? r.echoes.length : null },
    { id: "tune" as const, label: "Tune or Feed", short: "Tune or Feed", count: r ? r.echoes.filter((e) => e.lines < 5).length : null },
    { id: "plan" as const, label: "Tuner plan", short: "Tuner plan", count: null },
    { id: "farm" as const, label: "Farm next", short: "Farm next", count: farm.value ? farm.value.rows.length : null },
    { id: "sets" as const, label: "Set lab", short: "Set lab", count: null },
    { id: "reroll" as const, label: "Re-roll advisor", short: "Re-roll", count: null },
    { id: "transducers" as const, label: "Transducers", short: "Transducers", count: null },
    { id: "benchmark" as const, label: "Build benchmark", short: "Benchmark", count: null },
  ];
});

const progressLabel = computed(() => {
  const p = passStatus.progress;
  if (!p?.label) return "";
  return p.phase === "echoes" ? echoName(p.label) : p.label;
});
/** the three pass phases as one segmented bar: done phases full, the current one by its count */
function phaseFill(i: number): string {
  const p = passStatus.progress;
  const at = p ? PASS_PHASES.indexOf(p.phase as (typeof PASS_PHASES)[number]) : -1;
  if (!p || at < 0 || i > at) return "0%";
  if (i < at) return "100%";
  return `${Math.round((p.done / (p.total || 1)) * 100)}%`;
}

const ctas = [
  { id: "import", to: "/settings?section=backup-restore", title: "Import your data", text: "Restore a Wuthering Tools export under Settings › Backup & Restore." },
  { id: "scan", to: "/inventory?open=import", title: "Scan or add echoes", text: "Inventory › Import echoes: PC screenshots, phone screenshots or a shared album." },
  { id: "build", to: "/", title: "Build a character", text: "Pick a weapon and equip five echoes in the calculator." },
];

function bringUpToDate(): void {
  void lab.refresh().then(() => {
    if (tab.value === "benchmark") void lab.runBenchmarks();
    if (tab.value === "plan") void lab.runTunerPlan();
    if (tab.value === "farm") void lab.runFarm();
  });
}
onMounted(bringUpToDate);
onAccountAdopted(bringUpToDate);
</script>
