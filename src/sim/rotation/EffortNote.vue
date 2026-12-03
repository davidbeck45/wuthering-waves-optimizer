<template>
  <!-- how much the loop asks of the hands: a level word, the count behind it, and what the count is and is not -->
  <details class="rv-effort min-w-0 max-sm:basis-full" data-test-rotation-effort :data-effort-level="effort.level">
    <summary class="cursor-pointer list-none rounded-md" :aria-label="`${label} to play: ${line}. What this counts`">
      <div class="flex items-baseline gap-2">
        <span class="text-lg font-bold leading-tight" data-test-rotation-effort-level>{{ label }}</span>
        <span class="text-sm opacity-70">to play</span>
        <span class="rv-effort-more text-xs underline decoration-dotted underline-offset-2" aria-hidden="true">what this counts</span>
      </div>
      <!-- the level is a word; the meter says the same as a place among his teams, and the text says it in figures -->
      <div class="mt-1 flex items-center gap-2" aria-hidden="true">
        <div class="relative h-1.5 w-28 rounded-full bg-base-300">
          <div class="absolute inset-y-0 left-0 rounded-full rv-effort-fill" :style="{ width: `${Math.max(4, percent)}%` }"></div>
          <span v-for="q in [25, 50, 75]" :key="q" class="absolute inset-y-0 w-px bg-base-100" :style="{ left: `${q}%` }"></span>
        </div>
      </div>
      <div class="mt-1 text-xs leading-snug rv-effort-text" data-test-rotation-effort-line>{{ detail }}</div>
    </summary>
    <div class="mt-2 max-w-prose rounded-box border border-base-300 bg-base-100 px-3 py-2 text-xs leading-relaxed" data-test-rotation-effort-about>
      <p>
        Counted over {{ effort.basis === "loop" ? "the loops" : "the whole fight" }} ({{ effort.seconds.toFixed(1) }} s): <b>{{ effort.presses }}</b> button presses (a chain counts each stage, a dodge and a jump are presses too)
        and <b>{{ effort.swaps }}</b> {{ effort.swaps === 1 ? "swap" : "swaps" }}. That is {{ effort.inputs }} inputs, {{ Math.round(effort.perMinute) }} a minute.
        <template v-if="effort.cancels"> Of the presses, <b>{{ effort.cancels }}</b> {{ effort.cancels === 1 ? "is" : "are" }} cut short by the dodge or the jump that follows.</template>
      </p>
      <p class="mt-1.5">
        <b>{{ label }}</b> means {{ means }}: this loop asks for more inputs a minute than {{ percent }} % of them
        ({{ EFFORT_BASIS }}). Light starts at the fewest, Moderate at {{ Math.round(EFFORT_CUTS.moderate) }}, Busy at {{ Math.round(EFFORT_CUTS.busy) }} and Intense at {{ Math.round(EFFORT_CUTS.intense) }} inputs a minute.
      </p>
      <p class="mt-1.5">
        It counts what your hands do, not how exact they must be: wuwa_calc times every press on its earliest frame and knows no timing windows, so one hard cancel and one easy press count the same.
        <template v-if="effort.shortestVisit != null"> The shortest stay on field is {{ effort.shortestVisit.toFixed(1) }} s.</template>
      </p>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { EFFORT_BASIS, EFFORT_CUTS, EFFORT_LEVELS, effortLabel, perMinuteText, type Effort } from "./effort";

const props = defineProps<{ effort: Effort }>();

const label = computed(() => effortLabel(props.effort.level));
const means = computed(() => EFFORT_LEVELS.find((l) => l.level === props.effort.level)!.means);
const percent = computed(() => Math.round(props.effort.percentile * 100));
/** the line under the level: the count, the cancels among it, how often the member on field changes */
const detail = computed(() => {
  const e = props.effort;
  const parts = [perMinuteText(e)];
  const cuts = Math.round(e.cancelsPerMinute);
  if (cuts > 0) parts.push(`${cuts} of them dodge or jump cancels`);
  if (e.swapEvery != null) parts.push(`a swap every ${e.swapEvery.toFixed(1)} s`);
  return parts.join(" · ");
});
const line = computed(() => detail.value);
</script>

<style scoped>
.rv-effort summary::-webkit-details-marker {
  display: none;
}
.rv-effort-text {
  color: oklch(var(--bc) / 0.78);
}
.rv-effort-more {
  color: oklch(var(--bc) / 0.78);
}
.rv-effort-fill {
  background: oklch(var(--bc) / 0.7);
}
.rv-effort summary:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
</style>
