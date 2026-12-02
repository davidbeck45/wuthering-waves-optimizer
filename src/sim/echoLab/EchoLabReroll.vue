<template>
  <section class="reroll grid grid-cols-1 gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]" data-test-echo-lab-reroll>
    <!-- character picker: a rail on desktop, a wrapping grid of portraits on a phone -->
    <nav class="min-w-0" aria-label="Characters">
      <div class="mb-2 text-xs font-semibold uppercase tracking-wide opacity-60">Built characters <span class="font-normal normal-case tracking-normal lg:hidden">· swipe for more</span></div>
      <ul ref="rail" class="reroll__rail flex gap-1.5 max-lg:-mx-1 max-lg:snap-x max-lg:overflow-x-auto max-lg:px-1 max-lg:py-1 lg:flex-col lg:gap-1">
        <li v-for="c in characters" :key="c.id" class="shrink-0 snap-start">
          <button
            type="button"
            class="flex items-center gap-2 rounded-lg text-left transition-colors lg:w-full lg:px-2 lg:py-1.5"
            :class="c.id === selected ? 'bg-primary/15 ring-2 ring-primary lg:ring-1' : 'hover:bg-base-200'"
            :aria-pressed="c.id === selected"
            :title="characterName(c.id)"
            :data-test-echo-lab-reroll-character="c.id"
            @click="selected = c.id">
            <img :src="portrait(c.id)" :alt="characterName(c.id)" class="el-portrait size-10 lg:size-8" loading="lazy" />
            <span class="hidden min-w-0 flex-1 truncate text-sm lg:block">{{ characterName(c.id) }}</span>
            <span v-if="scoreOf(c.id) !== null" class="hidden font-mono text-xs tabular-nums lg:block" :class="`el-score-text--${scoreBand(scoreOf(c.id))}`">{{ pct(scoreOf(c.id) ?? 0, 0) }}</span>
          </button>
        </li>
      </ul>
    </nav>

    <div v-if="current" class="min-w-0 space-y-3">
      <header class="flex flex-wrap items-center gap-3 rounded-box border border-base-300 bg-base-100 px-4 py-3">
        <img :src="portrait(current.id)" alt="" class="el-portrait size-11" />
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-semibold leading-tight">{{ characterName(current.id) }}</h2>
          <p class="text-xs opacity-60 max-sm:line-clamp-2 sm:truncate" :title="current.rotationName">{{ compact(current.base) }} avg per rotation · {{ current.rotationName }}</p>
        </div>
        <div v-if="loadingCount" class="flex items-center gap-2 text-xs opacity-70" data-test-echo-lab-reroll-loading>
          <span class="loading loading-spinner loading-xs"></span> Simulating {{ loadingCount }} echo{{ loadingCount === 1 ? "" : "es" }}…
        </div>
        <EchoLabPopover id="reroll" label="How the re-roll advice is worked out">
          <p>Each line's <b>worth</b> is the damage the build loses without it. <b>Fresh</b> is what a brand-new random line in its place is worth on average: every open stat at every tier, weighted by Kuro's published tier odds, scored by the damage engine.</p>
          <p>A line worth less than a fresh roll is worth re-rolling. The plans lock the most valuable lines and re-roll the rest; you keep the old lines when the new ones are worse.</p>
          <ul class="list-disc space-y-1 pl-4 opacity-80">
            <li v-for="a in REROLL_ASSUMPTIONS" :key="a">{{ a }}</li>
          </ul>
        </EchoLabPopover>
        <p v-if="erLine" class="w-full text-xs leading-snug" :class="erLine.short ? 'el-er-short' : 'opacity-70'" data-test-echo-lab-reroll-er>
          {{ erLine.text }}<template v-if="erLine.short"> An Energy Regen line the build needs is never re-rolled.</template>
        </p>
        <p class="w-full text-xs leading-snug opacity-70" data-test-echo-lab-reroll-legend>
          <b>Worth</b> = the damage the build loses without that line. <b>Fresh</b> = what a new random line in its place adds on average. The chips follow the plan under each echo: <b>Re-roll</b> marks the lines it replaces, <b>Lock</b> the ones it keeps. A plan can re-roll a line worth a little more than a fresh roll when locking it too would cost another Transducer.
        </p>
        <p class="w-full text-xs leading-snug">
          Which echo of your whole account gets the next Transducer?
          <a href="/echo-lab?tab=transducers" class="link link-primary inline-block py-1" data-test-echo-lab-reroll-to-transducers @click.prevent="emit('transducers')">All echoes ranked ›</a>
        </p>
      </header>

      <div class="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
        <article
          v-for="slot in slots"
          :key="slot.slot"
          class="flex min-w-0 flex-col rounded-box border bg-base-100 p-3"
          :class="slot.slot === firstSlot ? 'border-primary/60' : 'border-base-300'"
          :data-test-echo-lab-reroll-echo="slot.slot">
          <div class="mb-2 flex items-start justify-between gap-2">
            <EchoLabEcho :echo="slot.echo" :set="slot.set" :cost="slot.cost" :main="slot.main" :rank="slot.rank" :lines="slot.lines.length" />
            <div class="flex shrink-0 flex-col items-end gap-1">
              <span class="text-[0.65rem] uppercase tracking-wide opacity-60">{{ slotLabel(slot.slot) }}</span>
              <span v-if="slot.slot === firstSlot" class="el-chip el-chip--reroll" data-test-echo-lab-reroll-first>Re-roll first</span>
            </div>
          </div>

          <EchoLabRerollAdvice :lines="slot.lines" :advice="adviceOf(slot.slot)" />
        </article>
        <article v-for="n in emptySlots" :key="`empty-${n}`" class="grid place-items-center rounded-box border border-dashed border-base-300 p-6 text-sm opacity-60">Empty slot</article>
      </div>

      <!-- (2026-12-01) the echoes nobody wears, judged on this resonator: filter by sonata set, read, re-roll -->
      <EchoLabRerollSpares :key="current.id" :result="result" :character="current" />
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — the "Re-roll advisor" tab: a built character's five echoes, each line marked lock or
// re-roll against the expected worth of a fresh line, with the lock plan that pays best per Transducer
// (rerollAdvice.ts, one worker job per echo, run when the character is picked and cached per account state).
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import type { BestOwnerResult, LabCharacterSummary, LabSlotSummary } from "./bestOwner";
import type { BenchmarkBatchResult } from "./pass";
import { REROLL_ASSUMPTIONS, type RerollAdviceResult } from "./rerollAdvice";
import { pickRerollFirst } from "./rerollPick";
import EchoLabEcho from "./EchoLabEcho.vue";
import EchoLabPopover from "./EchoLabPopover.vue";
import EchoLabRerollAdvice from "./EchoLabRerollAdvice.vue";
import EchoLabRerollSpares from "./EchoLabRerollSpares.vue";
import { characterName, compact, erFloorLine, pct, portrait, scoreBand, slotLabel } from "./echoLabView";
import { useEchoLab } from "./useEchoLab";

const props = defineProps<{ result: BestOwnerResult; benchmarks: BenchmarkBatchResult | null; preferred?: string | null }>();
const selected = defineModel<string | null>("character", { default: null });
const emit = defineEmits<{ transducers: [] }>();
const lab = useEchoLab();

const characters = computed<LabCharacterSummary[]>(() => [...props.result.characters].sort((a, b) => b.base - a.base));
const current = computed(() => characters.value.find((c) => c.id === selected.value) ?? null);
const slots = computed(() => (current.value?.slots ?? []).filter((s): s is LabSlotSummary => s !== null));
const emptySlots = computed(() => 5 - slots.value.length);

// pick a character: the one asked for (link / calculator), else the strongest build
watch(
  characters,
  (list) => {
    if (selected.value && list.some((c) => c.id === selected.value)) return;
    const wanted = props.preferred && list.some((c) => c.id === props.preferred) ? props.preferred : null;
    selected.value = wanted ?? list[0]?.id ?? null;
  },
  { immediate: true },
);

// on a phone the picker is a swipe strip: keep the picked portrait in view (horizontally only, never the page)
const rail = ref<HTMLElement | null>(null);
watch(
  selected,
  async (id) => {
    await nextTick();
    const strip = rail.value;
    if (!strip || strip.scrollWidth <= strip.clientWidth || !id) return;
    const button = strip.querySelector<HTMLElement>(`[data-test-echo-lab-reroll-character="${id}"]`);
    if (button) strip.scrollLeft = button.offsetLeft - strip.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2;
  },
  { immediate: true },
);

const scoreOf = (id: string): number | null => props.benchmarks?.results.find((r) => r.characterId === id)?.score ?? null;
void lab.checkBenchmarks();

const adviceOf = (slot: number): RerollAdviceResult | { error: string } | null => (current.value ? lab.rerollOf(current.value.id, slot) : null);
const resultOf = (slot: number): RerollAdviceResult | null => {
  const a = adviceOf(slot);
  return a && !("error" in a) ? a : null;
};

const loadingCount = computed(() => slots.value.filter((s) => s.lines.length >= 5 && !adviceOf(s.slot)).length);

/** the echo whose best plan pays most per Transducer (pickRerollFirst, the calculator panel's rule), once all are in */
const firstSlot = computed<number | null>(() => {
  if (loadingCount.value) return null;
  const advices = slots.value.map((s) => resultOf(s.slot)).filter((r): r is RerollAdviceResult => r !== null);
  return pickRerollFirst(advices)?.slot ?? null;
});

/** the character's ER against the need the advice respects (every echo's advice carries the same pair) */
const erLine = computed(() => {
  for (const s of slots.value) {
    const r = resultOf(s.slot);
    if (r && r.erNeed != null) return erFloorLine(r.erNeed, r.erHave);
  }
  return null;
});

// run the advice for the picked character's full echoes, one job at a time; a new pick cancels the rest
let controller: AbortController | null = null;
watch(
  () => current.value?.id,
  async (id) => {
    controller?.abort();
    if (!id) return;
    const mine = new AbortController();
    controller = mine;
    for (const s of slots.value) {
      if (mine.signal.aborted) return;
      if (s.lines.length >= 5) await lab.runReroll(id, s.slot, mine.signal);
    }
  },
  { immediate: true },
);
onBeforeUnmount(() => controller?.abort());
</script>
