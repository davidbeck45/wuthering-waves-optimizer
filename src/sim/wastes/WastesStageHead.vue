<template>
  <span class="wastes-title" role="heading" :aria-level="level">{{ stage.title }}</span>
  <span v-if="stage.endless" class="plus-tag">endless</span>
  <span v-if="stage.ranks.length" class="wastes-ranks plus-num" data-test-wastes-ranks>
    <span class="wastes-ranks__for">Score for </span>
    <template v-for="(r, i) in stage.ranks" :key="r.rank"
      ><template v-if="i"> · </template><span class="whitespace-nowrap" data-test-wastes-rank><b>{{ r.rank }}</b> {{ fmtInt(r.score) }}</span></template
    >
  </span>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /wastes: a stage's name and the score each rank needs, in the open card and in a fold's line.
import { fmtInt } from "../display/format";
import type { WastesStage } from "./wastesData";

defineProps<{ stage: WastesStage; level: number }>();
</script>

<style scoped>
.wastes-title {
  font-size: var(--plus-fs-section, 1.05rem);
  font-weight: 650;
}
.wastes-ranks {
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 400;
}
.wastes-ranks__for {
  color: oklch(var(--bc) / 0.7);
}
</style>
