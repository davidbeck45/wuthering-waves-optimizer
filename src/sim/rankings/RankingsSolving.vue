<template>
  <!-- the rest of the roster is still being solved: the cards above it are the teams solved so far (controller.ts paintSoFar) -->
  <div v-if="solving" class="wt-cards-solving" data-test-rankings-cards-solving>
    <p class="text-xs leading-snug">
      {{ solving.mine ? "Working out teams at your account" : "Working out teams" }}:
      <span v-live-text="`${solving.done} of ${solving.total}`" class="tabular-nums font-semibold"></span>
    </p>
    <span class="plus-meter" role="progressbar" aria-label="Teams worked out so far" :aria-valuenow="solving.done" aria-valuemin="0" :aria-valuemax="solving.total || 1"><span class="plus-meter__fill" :style="{ width: `${(100 * solving.done) / (solving.total || 1)}%` }"></span></span>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+: the phone card list's "Working out teams at your account: 37 of 104" line. Its own component, so
// a team landing re-renders this line alone: in RankingsCards.vue every landing re-ran the whole list's render (50
// cards), on the main thread the solver workers wait on for their next team.
import { vLiveText } from "../ui/liveText";
import { rankingsSolving } from "./controller";

const solving = rankingsSolving;
</script>

<style scoped>
.wt-cards-solving {
  margin-top: 0.35rem;
  display: grid;
  gap: 0.25rem;
}
/* the count moves with every team that lands, many times a second: a glide between two steps a pixel apart had the page
   laid out 60 times a second */
.wt-cards-solving .plus-meter__fill {
  transition: none;
}
</style>
