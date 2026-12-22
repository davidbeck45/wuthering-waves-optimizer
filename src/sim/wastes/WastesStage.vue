<template>
  <article :class="{ 'plus-card': lead }" :data-test-wastes-stage="stage.title">
    <template v-if="lead">
      <header class="wastes-head wastes-head--lead"><WastesStageHead :stage="stage" :level="2" /></header>
      <WastesStageBody :stage="stage" :teams="teams" :group="group" />
    </template>
    <Fold v-else card class="wastes-fold" data-test-wastes-fold>
      <template #title><span class="wastes-head"><WastesStageHead :stage="stage" :level="3" /></span></template>
      <WastesStageBody :stage="stage" :teams="teams" />
    </Fold>
  </article>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /wastes: one stage. The season's main stage stands open (`lead`), the others are folded to their
// name and scores: open, the six ran to eleven phone screens.
import Fold from "../ui/Fold.vue";
import type { OwnTeams } from "./useOwnTeams";
import WastesStageBody from "./WastesStageBody.vue";
import WastesStageHead from "./WastesStageHead.vue";
import type { WastesStage } from "./wastesData";

defineProps<{ stage: WastesStage; teams: OwnTeams; lead?: boolean; /** the group the stage belongs to, said where no heading does */ group?: string }>();
</script>

<style scoped>
.wastes-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.75rem;
}
.wastes-head--lead {
  margin-bottom: 0.4rem;
}
.wastes-fold :deep(> summary) {
  min-height: 2.75rem;
}
/* a stage is a page's worth of its own, not a paragraph: the fold's measure and small print are for prose */
.wastes-fold :deep(> .plus-fold__body) {
  max-width: none;
  padding: 0.35rem 0 0;
  font-size: inherit;
  color: inherit;
}
</style>
