<!-- Wuthering Tools+ — the one component Ryan's Team Buffs screens render for "Use their real buffs"
     (CalculatorTeamBuffsWorkspace.vue, CalculatorPartyBuffs.vue: a one-line hook). The panel itself
     (RealTeamBuffsPanel.vue, with the team resolver and build history behind it) is its own chunk and mounts when the
     card comes near the screen, so the calculator's first load carries none of it (batch 21, perf-08). It only reads
     until the player taps, so mounting it later changes no figure. -->
<template>
  <NearScreen lang="en" class="wtp-real-card" min-height="4.75rem">
    <RealTeamBuffsPanel :character="character" />
  </NearScreen>
</template>

<script setup lang="ts">
import NearScreen from "../perf/NearScreen.vue";
import { lazyPanel } from "../perf/lazyPanel";

defineProps<{ character: string }>();
const RealTeamBuffsPanel = lazyPanel(() => import("./RealTeamBuffsPanel.vue"));
</script>

<style scoped>
/* the room held before the panel arrives has the panel's own gap below it */
.wtp-real-card :deep(.wtp-near__room) {
  margin-bottom: 0.75rem;
}
</style>
