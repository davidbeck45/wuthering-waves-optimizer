<template>
  <Nav cur-page="echo-lab" :disable-mobile-nav="true"></Nav>
  <div class="echo-lab plus-page plus-stack" data-test-echo-lab>
    <PlusPageHeader title="Echo Lab" intro="What to equip, level, keep or feed, by what each echo does for your builds.">
      <template v-if="canRun" #actions>
        <RunStatus
          :state="runState"
          verb="Judged"
          busy-verb="Judging"
          :at="judgedAt"
          :text="passStatus.running && passStatus.progress?.phase !== 'echoes' ? 'Judging' : null"
          :done="passStatus.progress?.done"
          :total="passStatus.progress?.total"
          :again="pass ? RUN_AGAIN : 'Run'"
          :title="savedNote.title || undefined"
          stop="Stop"
          :state-attrs="pass && !passStatus.running ? { 'data-test-echo-lab-meta': '', 'data-saved-result': passSavedAt ?? undefined } : {}"
          :again-attrs="{ 'data-test-echo-lab-run': '' }"
          :stop-attrs="{ 'data-test-echo-lab-cancel': '' }"
          @again="lab.refresh({ force: true })"
          @stop="lab.cancel()" />
      </template>
    </PlusPageHeader>
    <WorkStatus :busy="passStatus.running" busy-text="Judging your echoes" :done-text="doneText" />

    <!-- empty states: nothing to judge, or nobody to judge it against (a pass with no five-echo build would feed everything) -->
    <!-- the standard first steps (ui/EmptyState.vue ACCOUNT_WAYS), as on every other empty page (journeys J2) -->
    <div v-if="!canRun || noBuilds" data-test-echo-lab-empty>
      <EmptyState account :title="!lab.echoCount.value ? 'Bring your echoes in' : 'Build a resonator to compare echoes against'">
        Echo Lab judges every echo in your inventory against the resonators you have built (a weapon and five echoes).
        <template v-if="!lab.echoCount.value">Your inventory is empty.</template>
        <template v-else-if="noBuilds">No resonator with a weapon wears five echoes yet, so there is nothing to compare your {{ echoCountText(lab.echoCount.value) }} against.</template>
        <template v-else>You have {{ echoCountText(lab.echoCount.value) }} but no resonator with a weapon yet.</template>
      </EmptyState>
    </div>

    <template v-else>
      <WorkFailed v-if="passStatus.error" what="Echo Lab" :error="passStatus.error" data-test-echo-lab-error @again="lab.refresh({ force: true })" />

      <!-- the first pass: its progress, and the shape of the list it fills (later ones run behind the last answer) -->
      <template v-if="!pass && passStatus.running">
        <ProgressCard
          :title="phaseLabel(passStatus.progress?.phase)"
          :done="passStatus.progress?.done"
          :total="passStatus.progress?.total"
          :title-attrs="{ role: 'status' }"
          data-test-echo-lab-progress />
        <SkelRows :rows="6" avatar />
      </template>
      <Notice v-else-if="!pass && passStatus.cancelled" title="Stopped before your echoes were judged." data-test-echo-lab-cancelled>
        <template #actions><button type="button" class="plus-btn plus-btn--primary" @click="lab.refresh({ force: true })">{{ RUN_AGAIN }}</button></template>
      </Notice>

      <!-- the answer: each figure opens the echoes it counts -->
      <div v-if="pass" class="plus-stats" :class="tab !== 'verdicts' && 'echo-lab__kpis--off'" data-test-echo-lab-kpis>
        <StatTile v-for="k in kpis" :key="k.id" :label="k.label" :value="k.value" :sub="k.sub" :to="k.to" :data-test-echo-lab-kpi="k.id" :data-on="k.on || undefined" @click="k.show && showList(k.show)" />
      </div>

      <div v-if="judged" class="plus-stack plus-stack--item">
        <!-- one row of eight, each group under the question it answers; a phone scrolls it sideways -->
        <nav
          ref="tabStrip"
          class="echo-lab__tabs"
          :class="{ 'echo-lab__tabs--more-right': stripMore.right, 'echo-lab__tabs--more-left': stripMore.left }"
          :data-test-echo-lab-tabs-more="stripMore.right ? 'right' : stripMore.left ? 'left' : 'none'"
          aria-label="Echo Lab views"
          @scroll.passive="readStrip">
          <span v-for="g in TAB_GROUPS" :key="g.label" class="echo-lab__group" :style="{ gridColumn: `${g.from} / span ${g.span}` }" aria-hidden="true">{{ g.label }}</span>
          <button
            v-for="t in tabs"
            :key="t.id"
            type="button"
            class="plus-seg__item echo-lab__tab"
            :class="tab === t.id && 'plus-seg__item--on'"
            :aria-current="tab === t.id ? 'true' : undefined"
            :data-test-echo-lab-tab="t.id"
            @click="tab = t.id">
            {{ t.label }}<span v-if="t.count !== null" class="plus-seg__count">{{ t.count }}</span>
          </button>
        </nav>

        <Notice v-if="floorsMissing" tone="warn" role="status" title="These scores can read high." :summary="`The Energy check did not finish, so the Energy Regen some builds need is left out. Press ${RUN_AGAIN}.`" data-test-echo-lab-floors-missing />
        <Notice v-if="askedNote" role="status" :summary="askedNote" data-test-echo-lab-left-out />
        <EchoLabVerdicts v-if="tab === 'verdicts'" v-model:filters="filters" :result="judged" />
        <EchoLabTune v-else-if="tab === 'tune'" :result="judged" />
        <EchoLabPlan v-else-if="tab === 'plan'" :result="tunerPlan" :status="tunerStatus" @run="(force) => lab.runTunerPlan({ force })" @farm="tab = 'farm'" />
        <EchoLabFarm
          v-else-if="tab === 'farm'"
          :result="farm"
          :status="farmStatus"
          :team-of="lab.farmTeamOf"
          @run="(force) => lab.runFarm({ force })"
          :focus="farmFocus"
          @team="(characterId, slot) => lab.runFarmTeam(characterId, slot)" />
        <EchoLabSets v-else-if="tab === 'sets'" v-model:character="rerollCharacter" :characters="judged.characters" :preferred="activeCharacter" @farm="showFarm" />
        <EchoLabReroll v-else-if="tab === 'reroll'" v-model:character="rerollCharacter" :result="judged" :benchmarks="benchmarks" :preferred="activeCharacter" @transducers="tab = 'transducers'" />
        <EchoLabTransducers v-else-if="tab === 'transducers'" v-model:view="transducerView" :result="judged" @reroll="showReroll" @tune="tab = 'tune'" />
        <EchoLabBenchmark v-else-if="tab === 'benchmark'" :result="benchmarks" :status="benchStatus" @run="(force) => lab.runBenchmarks({ force })" />

        <p v-if="judged.skipped.length" class="plus-section-sub" data-test-echo-lab-skipped>
          Not compared: <span v-for="(s, i) in judged.skipped" :key="s.id">{{ characterName(s.id) }} ({{ s.reason }}){{ i < judged.skipped.length - 1 ? ", " : "" }}</span>
        </p>
        <p v-if="blanks" class="plus-section-sub" data-test-echo-lab-blanks>
          Not counted: {{ blanks }} empty entr{{ blanks === 1 ? "y" : "ies" }} in <RouterLink to="/inventory" class="plus-link">your inventory</RouterLink>.
        </p>
      </div>

      <NextLinks v-if="pass" :links="NEXT" />
      <Fold card>
        <div class="echo-lab__method" data-test-echo-lab-method>
          <p>Every echo is tried in every slot it can take on every resonator you have built: same cost, and each echo once per build. A main-echo slot only takes another copy of the echo that is there. The gain is the damage of the resonator's best rotation against a level 100 enemy with 20% resistance, set bonuses and main-echo buff included.</p>
          <p>A swap keeps every set bonus the build has and any Healing Bonus, and loses at most one Energy Regen roll (12.4%), because damage alone counts none of them.</p>
          <p><b>Keep:</b> a build gains from it, someone wears it, a saved build holds it, or it is worth levelling. <b>Spare:</b> nobody needs it now, but it is close to what a build wears, a gamble to level, or has good substats. <b>Feed:</b> no build you have gains from it.</p>
          <p v-if="judged">{{ echoCountText(judged.echoes.length) }} on {{ judged.characters.length }} built resonator{{ judged.characters.length === 1 ? "" : "s" }}, {{ fmtInt(judged.scorings) }} swaps scored.</p>
        </div>
      </Fold>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — the /echo-lab page: the engine-backed echo decisions (src/sim/echoLab/, run in a Web
// Worker) in eight views — inventory verdicts, Tune or Feed, the Tuner plan, Farm next, the Set lab, the re-roll advisor,
// the Transducer ranking and the build benchmark. The answer first (four tiles that open their echoes), then the tabs
// under the question each group answers; results kept per account (useEchoLab.ts). Works in the v3 and the classic UI.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import EmptyState from "../ui/EmptyState.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import EchoLabBenchmark from "./EchoLabBenchmark.vue";
import EchoLabFarm from "./EchoLabFarm.vue";
import EchoLabPlan from "./EchoLabPlan.vue";
import Fold from "../ui/Fold.vue";
import NextLinks from "../ui/NextLinks.vue";
import Notice from "../ui/Notice.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import ProgressCard from "../ui/ProgressCard.vue";
import RunStatus from "../ui/RunStatus.vue";
import SkelRows from "../ui/SkelRows.vue";
import StatTile from "../ui/StatTile.vue";
import { fmtInt } from "../display/format";
import WorkStatus from "../display/WorkStatus.vue";
import EchoLabReroll from "./EchoLabReroll.vue";
import EchoLabSets from "./EchoLabSets.vue";
import EchoLabTransducers from "./EchoLabTransducers.vue";
import EchoLabTune from "./EchoLabTune.vue";
import EchoLabVerdicts from "./EchoLabVerdicts.vue";
import { DEFAULT_FILTERS, VERDICT_SHOWS, activeFilterCount, characterName, echoCountText, leftOutNote, phaseLabel, showsVerdict, withoutBlanks, type VerdictFilters, type VerdictShow } from "./echoLabView";
import { useEchoLab } from "./useEchoLab";
import { viewFromQuery, viewToQuery, type TransducerView } from "./transducerView";
import { onAccountAdopted } from "../storage/crossTabSync";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { RUN_AGAIN } from "../display/terms";
import WorkFailed from "../ui/WorkFailed.vue";
import { useSavedNote } from "../persist/useSavedNote";
import "./echoLab.css";

type TabId = "verdicts" | "tune" | "plan" | "farm" | "sets" | "reroll" | "transducers" | "benchmark";
const TAB_IDS: TabId[] = ["verdicts", "tune", "plan", "farm", "sets", "reroll", "transducers", "benchmark"];
/** the strip's groups, a question each; `from` and `span` count the tabs */
const TAB_GROUPS = [
  { label: "The echoes you have", from: 1, span: 2 },
  { label: "What to get next", from: 3, span: 2 },
  { label: "One build at a time", from: 5, span: 4 },
];
const NEXT = [
  { title: "See which main stats to farm", text: "Per Sonata, for your roster", to: "/echo-plan" },
  { title: "Gear a whole team", text: "From the echoes you own", to: "/build-team" },
  { title: "Open your inventory", text: "Add, scan or sort echoes", to: "/inventory" },
];

// each page sets its own tab title (Ryan's #672)
useDocumentTitle(
  "Echo Lab — Wuthering Waves Calculator & Optimizer",
  "Keep, tune, re-roll or feed: every echo in your inventory judged by the calculator on your real builds, with Tune-or-Feed odds, a Tuner plan for what you have, which echo to farm next for each slot, which set is truly best for a resonator, Transducer advice and a build benchmark.",
);

const route = useRoute();
const router = useRouter();
const lab = useEchoLab();
const { pass, passStatus, passSavedAt, benchmarks, benchStatus, tunerPlan, tunerStatus, farm, farmStatus } = lab;
// Wuthering Tools+ saved results: a pass read back from this browser says when it was saved
const savedNote = useSavedNote(() => passSavedAt.value, RUN_AGAIN);
const activeCharacter = computed(() => (useCharacterStore() as unknown as { activeCharacter: string | null }).activeCharacter ?? null);

const canRun = computed(() => lab.echoCount.value > 0 && lab.builtCount.value > 0);
/** the pass as the page shows and counts it: an empty inventory entry is no echo (it read "partly tuned" and "Feed") */
const judged = computed(() => (pass.value ? withoutBlanks(pass.value.bestOwner) : null));
const blanks = computed(() => (pass.value ? pass.value.bestOwner.echoes.length - judged.value!.echoes.length : 0));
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
/** `?show=feed`: the list a tile opens, so Back and a reload keep it */
const queryShow = (): VerdictShow => (VERDICT_SHOWS.includes(route.query.show as VerdictShow) ? (route.query.show as VerdictShow) : "all");
const filters = ref<VerdictFilters>({ ...DEFAULT_FILTERS, echo: queryEcho(), verdict: queryEcho() ? "all" : queryShow() });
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
watch([tab, rerollCharacter, () => filters.value.echo, transducerView, () => filters.value.verdict], ([t, c, e, v, show]) => {
  const query: Record<string, string> = {};
  if (t !== "verdicts") query.tab = t;
  if ((t === "reroll" || t === "sets") && c) query.character = c;
  if (t === "verdicts" && e) query.echo = e;
  if (t === "verdicts" && show !== "all") query.show = show;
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
// a tile, or Back from the list it opened
watch(
  () => route.query.show,
  () => {
    if (queryTab() !== "verdicts" || queryShow() === filters.value.verdict) return;
    filters.value = { ...DEFAULT_FILTERS, echo: queryEcho(), verdict: queryShow() };
  },
);
// a link to another character while the page is open (a second Re-roll advisor link) shows that character: it was read
// once at setup, so the tab moved and the character stayed (journeys J9)
watch(
  () => route.query.character,
  (c) => {
    if (typeof c === "string" && c && c !== rerollCharacter.value) rerollCharacter.value = c;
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
  // clear of the faded edges, which are 3 rem wide
  const FADE = 3.25 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  if (left - FADE < strip.scrollLeft || left + on.offsetWidth + FADE > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = Math.max(0, left - Math.max(8, (strip.clientWidth - on.offsetWidth) / 2));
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

/** a tile was pressed: its list starts under the tabs, a screen down on a phone, so it is brought up */
async function showList(show: VerdictShow): Promise<void> {
  // the tile counts every such echo: a search or filter left on would show fewer than it says (the address stays the
  // same when that list is already the open one, so its watcher does not hear of this press)
  if (filters.value.verdict === show && activeFilterCount({ ...filters.value, verdict: "all" })) filters.value = { ...DEFAULT_FILTERS, verdict: show };
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0)); // the address, then the list
  const list = document.querySelector<HTMLElement>("[data-test-echo-lab-verdicts]");
  if (!list) return;
  const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  const top = list.getBoundingClientRect().top;
  if (top > navH && top < window.innerHeight * 0.45) return; // already in view near the top
  const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: Math.max(0, window.scrollY + top - navH - 8), behavior: reduce ? "auto" : "smooth" });
}

const kpis = computed(() => {
  const r = judged.value!;
  const tile = (show: VerdictShow, id: string, label: string, sub: string) => ({
    id,
    label,
    value: r.echoes.filter((e) => showsVerdict(e, show)).length,
    sub,
    show,
    on: tab.value === "verdicts" && filters.value.verdict === show,
    to: { path: "/echo-lab", query: { show } },
  });
  const stronger = r.characters.filter((c) => c.upgrades > 0).length;
  const toLevel = r.echoes.filter((e) => e.lines < 5).length;
  return [
    tile("upgrade", "upgrades", "Worth equipping", stronger ? `${stronger} build${stronger === 1 ? " gets" : "s get"} better` : "nothing better owned"),
    { id: "tune", label: "Still to level", value: toLevel, sub: toLevel ? "substats to open" : "all substats open", show: null, on: false, to: { path: "/echo-lab", query: { tab: "tune" } } },
    tile("spare", "spare", "Spare", "not needed now"),
    tile("feed", "feed", "Can be fed", "no build gains"),
  ];
});

const tabs = computed(() => {
  const r = judged.value;
  return [
    { id: "verdicts" as const, label: "Inventory verdicts", count: r ? r.echoes.length : null },
    { id: "tune" as const, label: "Tune or Feed", count: r ? r.echoes.filter((e) => e.lines < 5).length : null },
    { id: "plan" as const, label: "Tuner plan", count: null },
    { id: "farm" as const, label: "Farm next", count: farm.value ? farm.value.rows.length : null },
    { id: "sets" as const, label: "Set lab", count: null },
    { id: "reroll" as const, label: "Re-roll advisor", count: null },
    { id: "transducers" as const, label: "Transducers", count: null },
    { id: "benchmark" as const, label: "Build benchmark", count: null },
  ];
});

/** when the figures on screen were worked out: a saved pass knows, one from this visit is timed as it lands */
const landedAt = ref<number | null>(null);
watch(pass, (now, was) => {
  if (now && now !== was) landedAt.value = Date.now();
});
const judgedAt = computed(() => passSavedAt.value ?? landedAt.value);
const runState = computed(() => (passStatus.running ? "working" : passStatus.error ? "failed" : pass.value ? "fresh" : "idle"));
const doneText = computed(() => (passStatus.error || !pass.value || passStatus.cancelled ? "" : `${echoCountText(judged.value!.echoes.length)} judged`));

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
