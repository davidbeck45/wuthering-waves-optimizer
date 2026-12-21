<template>
  <div
    class="rounded-box border border-base-300 bg-base-200/60 p-3 text-sm"
    lang="en"
    data-test-rotations-breakpoints>
    <div class="font-semibold">
      Sequence breakpoints
      <span class="font-normal opacity-70">(wuwa_calc)</span>
    </div>
    <p v-for="(l, i) in breakpoints.loadouts" :key="i" class="mt-1">
      <span class="opacity-70">{{ l.label }}:</span>
      {{ describeBreakpoints(l) }}
    </p>
    <details v-if="breakpoints.sequences.length" class="mt-1">
      <summary class="cursor-pointer opacity-80">What each sequence does</summary>
      <ul class="mt-1 pl-4 list-disc">
        <li v-for="s in breakpoints.sequences" :key="s.level" class="mt-1">
          <span class="font-medium">S{{ s.level }}</span> {{ s.name }}
          <span v-if="s.note" class="opacity-70">— {{ s.note }}</span>
        </li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
// Which sequences change this kit's loop in wuwa_calc (generated table), shown above the calculator's rotation presets.
import { describeBreakpoints, type ResonatorBreakpoints } from "./index";

defineProps<{ breakpoints: ResonatorBreakpoints }>();
</script>
