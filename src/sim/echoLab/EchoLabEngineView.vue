<template>
  <details ref="root" class="echo-lab-engine el-engine mb-4 rounded-lg border border-base-300 bg-base-200/50" :open="OPEN_BY_DEFAULT" data-test-echo-lab-engine>
    <summary class="el-engine__bar" data-test-echo-lab-engine-toggle>
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-1.5">
          <h3 class="text-sm font-semibold"><span class="max-sm:hidden">Engine view for this build</span><span class="sm:hidden">Engine view</span></h3>
          <span class="badge badge-primary badge-outline badge-xs">Tools+</span>
          <span v-if="loading" class="loading loading-spinner loading-xs opacity-60" data-test-echo-lab-engine-loading></span>
        </span>
        <span class="el-engine__summary" data-test-echo-lab-engine-summary>
          <span v-for="part in summary" :key="part.key" class="el-engine__part" :class="{ 'el-er-short': part.warn }" :data-test-echo-lab-engine-summary-part="part.key">
            {{ part.label }}<b v-if="part.value" class="font-semibold" :class="part.key === 'benchmark' && score !== null ? `el-score-text--${scoreBand(score)}` : ''">{{ " " + part.value }}</b>{{ part.note ? " " + part.note : "" }}
          </span>
        </span>
      </span>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="el-engine__chevron size-4 shrink-0 opacity-60" fill="none" stroke="currentColor" aria-hidden="true">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 9l6 6 6-6" />
      </svg>
    </summary>

    <div class="px-3 pb-3">
      <div class="flex items-start justify-between gap-3">
        <p class="min-w-0 text-xs text-base-content/75" data-test-echo-lab-engine-rotation>
          <template v-if="view">On {{ view.rotationName }} · level 100, 20% RES</template>
          <template v-else>Best rotation · level 100, 20% RES</template>
        </p>
        <RouterLink :to="labLink" class="link link-primary shrink-0 text-xs no-underline hover:underline" data-test-echo-lab-engine-link>Echo Lab ›</RouterLink>
      </div>

      <p v-if="error" class="mt-2 text-xs text-base-content/75" data-test-echo-lab-engine-error>{{ error }}</p>

      <div v-else-if="!view" class="mt-3 grid grid-cols-1 gap-3" aria-hidden="true">
        <div class="skeleton h-24 rounded-lg"></div>
        <div class="skeleton h-24 rounded-lg"></div>
        <div class="skeleton h-12 rounded-lg"></div>
      </div>

      <div v-else class="mt-3 grid grid-cols-1 gap-3 transition-opacity" :class="{ 'opacity-60': loading }">
        <!-- benchmark -->
        <div class="rounded-lg bg-base-100 px-3 py-2" data-test-echo-lab-engine-benchmark>
          <div class="flex items-baseline justify-between gap-2">
            <span class="text-xs font-semibold text-base-content/80">Benchmark</span>
            <span v-if="score !== null" class="font-mono text-2xl font-extrabold tabular-nums leading-none" :class="`el-score-text--${scoreBand(score)}`" data-test-echo-lab-engine-score>{{ pct(score, 0) }}</span>
            <span v-else class="text-xs text-base-content/75">—</span>
          </div>
          <div v-if="score !== null" class="el-score-track mt-2" role="meter" :aria-valuenow="Math.round(score * 100)" aria-valuemin="0" aria-valuemax="200" aria-label="Benchmark score">
            <div class="el-score-fill" :class="`el-score-fill--${scoreBand(score)}`" :style="{ width: `${(score / 2) * 100}%` }"></div>
            <div class="el-score-mark" style="left: 50%"></div>
          </div>
          <p class="mt-1 text-[0.7rem] leading-snug text-base-content/75">{{ score !== null ? "100% = a realistic spread, 200% = perfect rolls" : view.benchmarkNote }}</p>
          <p v-if="erLine" class="mt-1 text-[0.7rem] leading-snug" :class="erLine.short ? 'el-er-short' : 'opacity-70'" data-test-echo-lab-engine-er>{{ erLine.text }}</p>
          <p v-if="score !== null" class="mt-1 text-[0.7rem] leading-snug text-base-content/75" data-test-echo-lab-engine-vs-build-score>Not the Build Score above: that rates substats against a weight table, this runs the damage engine on your best rotation.</p>
        </div>

        <!-- re-roll first: the same pick as the Echo Lab's re-roll tab -->
        <div class="rounded-lg bg-base-100 px-3 py-2" data-test-echo-lab-engine-reroll>
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-base-content/80">Re-roll first</span>
            <span v-if="reroll.running" class="flex items-center gap-1.5 text-[0.7rem] tabular-nums text-base-content/75" data-test-echo-lab-engine-reroll-loading>
              <span class="loading loading-spinner loading-xs"></span>Simulating echo {{ Math.min(reroll.done + 1, reroll.total) }} of {{ reroll.total }}
            </span>
          </div>
          <div v-if="first" class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <EchoLabEcho :echo="first.echo" :subtitle="false" :lines="null" />
            <span class="text-xs text-base-content/75">{{ slotLabel(first.slot) }}<template v-if="first.worth !== null"> · substats add {{ signedPct(first.worth, 1) }}</template></span>
            <span v-for="l in first.lines" :key="l.field" class="el-chip el-chip--reroll" data-test-echo-lab-engine-reroll-line>Re-roll {{ lineText(l.key, l.value) }}</span>
            <span v-if="first.plan" class="w-full text-xs tabular-nums opacity-80">
              {{ first.plan.locks ? `Lock ${first.plan.locks}, re-roll ${first.plan.rerolledFields.length}` : `Re-roll all ${first.plan.rerolledFields.length}` }}:
              {{ pct(first.plan.pImprove, 0) }} to improve, <span class="el-up">{{ signedPct(first.plan.expectedGain, 2) }}</span> expected,
              {{ first.plan.cost }} Transducer{{ first.plan.cost === 1 ? "" : "s" }} a try
            </span>
          </div>
          <p v-else-if="!reroll.running" class="mt-1 text-xs text-base-content/75" data-test-echo-lab-engine-reroll-none>{{ rerollNote }}</p>
          <div v-else class="skeleton mt-1 h-10 rounded-lg" aria-hidden="true"></div>
        </div>

        <!-- Why this number: the damage this panel's figures stand on, opened up (src/sim/anatomy/) -->
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-base-100 px-3 py-2" data-test-echo-lab-engine-why>
          <span class="text-xs tabular-nums opacity-80"><b class="font-mono font-semibold">{{ compact(view.base) }}</b> average damage on this rotation, level 100, 20% RES</span>
          <WhyNumberButton :character-id="character" :rotation-name="view.rotationName" size="sm" />
        </div>
      </div>
    </div>
  </details>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — "Engine view for this build" inside the v3 calculator's Echo Insights: the benchmark
// score and the echo (and line) to re-roll first. What one more roll of a substat adds is Ryan's table on that panel
// since his #693, so the view no longer lists it (plus's own list is /my-rankings › Substats and `cli weights`). The
// view sits above his table as a bar that says its two findings (engineSummary.ts) and opens to the rest: open, it is
// 400 px tall on a desktop and 900 px on a phone at 130 % text, which put his table off the first screen.
// Two steps in the worker: one `engineView` job (engineView.ts, without its re-roll part) for the first
// numbers, then one `reroll` job per full echo — the very jobs the /echo-lab re-roll tab runs, so the worker's cache
// answers the tab at once — picked with `pickRerollFirst`, the tab's rule. Re-run a moment after the build changes,
// and only in the displayed panel (upstream renders a hidden twin of Echo Insights for the other breakpoint).
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { CANCELLED } from "./core";
import { erFreeOf, erNeedsOf } from "../energy/energySubstats";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import EchoLabEcho from "./EchoLabEcho.vue";
import WhyNumberButton from "../anatomy/WhyNumberButton.vue";
import { compact } from "../myRankings/format";
import { getEchoLabClient, labAccountOf } from "./echoLabClient";
import { echoName, erFloorLine, lineText, pct, scoreBand, signedPct, slotLabel } from "./echoLabView";
import { engineSummary } from "./engineSummary";
import type { EngineViewResult } from "./engineView";
import type { LineAdvice, LockPlan, RerollAdviceResult } from "./rerollAdvice";
import { pickRerollFirst, rerolledLines, rerollOptionsFor } from "./rerollPick";
import "./echoLab.css";

const props = defineProps<{ character: string }>();

/** The view starts closed, as a bar with its two findings. `true` opens it on arrival instead (it then stands about
 *  400 px tall above Ryan's roll table on a desktop, 900 px on a phone at 130 % text). */
const OPEN_BY_DEFAULT = false;

interface PanelResult {
  view: EngineViewResult;
  /** re-roll advice of each full echo (weakest first), filled in as the jobs finish */
  advices: RerollAdviceResult[];
}

/** the last answer per character, so a re-run after an edit dims the old numbers instead of blanking them */
const lastByCharacter = new Map<string, PanelResult>();

const characterStore = useCharacterStore() as unknown as { characters: Record<string, any> };
const inventoryStore = useInventoryStore() as unknown as { echoes: any[]; equipped: Record<string, Record<string, number>> };
const teamStore = useTeamRotationsStore() as unknown as { teams: any[] };

const root = ref<HTMLElement | null>(null);
const result = shallowRef<PanelResult | null>(lastByCharacter.get(props.character) ?? null);
const view = computed(() => result.value?.view ?? null);
const loading = ref(false);
const error = ref<string | null>(null);
const visible = ref(false);
const reroll = reactive({ running: false, done: 0, total: 0 });

const score = computed(() => view.value?.benchmark?.score ?? null);
/** the build's ER against the need the score respects (the Echo Lab benchmark tab's need, same numbers) */
const erLine = computed(() => erFloorLine(view.value?.benchmark?.erNeed, view.value?.benchmark?.erHave));
const labLink = computed(() => ({ path: "/echo-lab", query: { tab: "reroll", character: props.character } }));

/** the echo to re-roll first, once every full echo has its advice (never a half-done pick) */
const first = computed<{ slot: number; echo: string | null; worth: number | null; lines: LineAdvice[]; plan: LockPlan | null } | null>(() => {
  const r = result.value;
  if (!r || reroll.running) return null;
  const pick = pickRerollFirst(r.advices);
  if (!pick) return null;
  return {
    slot: pick.slot,
    echo: pick.echo,
    worth: r.view.echoes.find((e) => e.slot === pick.slot)?.worth ?? null,
    // every line the plan re-rolls (the Re-roll tab's chips), not only the one most worth replacing
    lines: rerolledLines(pick.lines, pick.recommended),
    plan: pick.recommended,
  };
});
const fullEchoes = computed(() => (view.value?.echoes ?? []).filter((e) => e.lines >= 5));
/** the closed bar's line: the benchmark, an Energy Regen shortfall, the echo to re-roll first */
const summary = computed(() =>
  engineSummary({
    error: error.value,
    ready: !!view.value,
    score: score.value,
    erShort: !!erLine.value?.short,
    reroll,
    pick: first.value ? echoName(first.value.echo) : null,
    fullEchoes: fullEchoes.value.length,
  }),
);
const rerollNote = computed(() => {
  const v = view.value;
  if (!v) return "";
  if (v.rerollNote) return v.rerollNote;
  if (!fullEchoes.value.length) return "No echo has all five lines yet: finish tuning first";
  return "No re-roll is expected to gain even 0.05% on any echo: every line is worth keeping.";
});

let controller: AbortController | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
/** the build changed since the last run (runs wait until the panel is displayed) */
let dirty = true;

async function run(): Promise<void> {
  controller?.abort();
  const mine = new AbortController();
  controller = mine;
  const id = props.character;
  dirty = false;
  loading.value = true;
  const client = getEchoLabClient();
  try {
    const account = labAccountOf({ characters: characterStore.characters, echoes: inventoryStore.echoes, equipped: inventoryStore.equipped, teams: teamStore.teams });
    // Wuthering Tools+ energy check: the same ER floor the Echo Lab tabs respect, so the panel and the tabs agree
    const needs = await erNeedsOf(useEnergyNeeds()).catch(() => ({}) as Record<string, number>);
    // and the same answer of "no need" (a saved or played team asks no Energy Regen of them): their lines are free here too
    const free = await erFreeOf(useEnergyNeeds()).catch(() => [] as string[]);
    if (controller !== mine || id !== props.character) return;
    const erNeed = rerollOptionsFor(needs, id).erNeed;
    const engine = await client.run({ kind: "engineView", characterId: id, options: { reroll: false, erNeeds: erNeed != null ? { [id]: erNeed } : undefined } }, account, { signal: mine.signal });
    if (controller !== mine || id !== props.character) return;
    const next: PanelResult = { view: engine, advices: [] };
    const full = engine.echoes.filter((e) => e.lines >= 5).sort((a, b) => a.worth - b.worth || a.slot - b.slot);
    Object.assign(reroll, { running: full.length > 0, done: 0, total: full.length });
    result.value = next;
    error.value = null;
    loading.value = false;
    for (const e of full) {
      const advice = await client.run({ kind: "reroll", characterId: id, slot: e.slot, options: rerollOptionsFor(needs, id, free) }, account, { signal: mine.signal });
      if (controller !== mine) return;
      next.advices = [...next.advices, advice];
      reroll.done += 1;
    }
    reroll.running = false;
    result.value = { ...next };
    lastByCharacter.set(id, next);
  } catch (err) {
    if (controller !== mine || (err instanceof Error && err.name === CANCELLED)) return;
    const message = err instanceof Error ? err.message : String(err);
    error.value = /no weapon/.test(message) ? "Equip a weapon to see the engine view." : /no rotation/.test(message) ? "No rotation scores on this build yet." : message;
    result.value = null;
    reroll.running = false;
  } finally {
    if (controller === mine) {
      loading.value = false;
      controller = null;
    }
  }
}

function schedule(delay: number): void {
  dirty = true;
  if (!visible.value) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void run(), delay);
}

watch(
  () => props.character,
  (id) => {
    result.value = lastByCharacter.get(id) ?? null;
    reroll.running = false;
    error.value = null;
    schedule(0);
  },
);
// any build or inventory edit: run again once the edits settle
watch(
  () => [characterStore.characters?.[props.character], inventoryStore.echoes, inventoryStore.equipped],
  () => schedule(900),
  { deep: true },
);
// the Energy Regen needs moved while the account did not (a team marked as played, here or in another tab): run again
watch(
  () => {
    try {
      return useEnergyNeeds().needsEpoch?.value ?? "";
    } catch {
      return "";
    }
  },
  () => schedule(0),
);

// Upstream renders two Echo Insights panels and hides one with CSS per breakpoint, and mounts the calculator's
// screens hidden (v-show): only the displayed panel runs, from the moment it shows. An IntersectionObserver answers
// at once in a browser; a 1 s check of the panel's boxes backs it up (the observer never fires in headless
// Electron, like rAF — Cypress) and catches a resize across the breakpoint.
const displayed = (): boolean => !!root.value && root.value.getClientRects().length > 0;
function checkDisplayed(): void {
  const was = visible.value;
  visible.value = displayed();
  if (visible.value && !was && dirty) schedule(0);
}
let observer: IntersectionObserver | null = null;
let poll: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  checkDisplayed();
  poll = setInterval(checkDisplayed, 1000);
  window.addEventListener("resize", checkDisplayed, { passive: true });
  if (typeof IntersectionObserver !== "undefined" && root.value) {
    observer = new IntersectionObserver(() => checkDisplayed());
    observer.observe(root.value);
  }
});
onBeforeUnmount(() => {
  observer?.disconnect();
  if (poll) clearInterval(poll);
  window.removeEventListener("resize", checkDisplayed);
  if (timer) clearTimeout(timer);
  controller?.abort();
});
</script>
