<template>
  <div class="mt-2" data-test-kit-loop>
    <h3 v-if="titled" class="kit-h3">{{ loop.title }}</h3>
    <p v-else-if="loop.shared > 1" class="kit-muted">All {{ loop.shared }} builds press this same loop.</p>
    <p v-if="loop.locked" class="kit-text">This build has no loop below S{{ loop.minSequence }}: Riley only fields it from S{{ loop.minSequence }} up. From there:</p>
    <ol class="kit-steps" data-test-kit-steps>
      <li v-for="(s, n) in loop.steps.steps" :key="n" class="kit-step">
        <span class="kit-step__press">{{ s.press }}<span v-if="s.forte" class="kit-step__forte"> · Forte</span></span>
        <span v-if="movesText(s)" class="kit-step__moves">{{ movesText(s) }}</span>
      </li>
    </ol>
    <p v-if="movementText(loop.steps)" class="kit-muted mt-1" data-test-kit-movement>{{ movementText(loop.steps) }}</p>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one build's loop on a brief as numbered steps (loopSteps.ts).
import { movementText, movesText, type LoopSteps } from "./loopSteps";

defineProps<{
  loop: { title: string; steps: LoopSteps; locked: boolean; minSequence: number; shared: number };
  /** there is more than one loop on the page: each says whose it is */
  titled: boolean;
}>();
</script>
