<template>
  <NearScreen min-height="3rem">
    <EchoLabEngineView :character="character" />
  </NearScreen>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — the one component upstream's v3 Echo Insights panel renders (CalculatorEchoInsightsPanel.vue,
// a one-line hook). The engine panel's chunk loads when the hook comes near the screen (batch 21, perf-08: before,
// every visit to the calculator fetched Echo Lab's view and client); the panel then starts its worker job once it is on
// screen, as before.
import NearScreen from "../perf/NearScreen.vue";
import { lazyPanel } from "../perf/lazyPanel";

defineProps<{ character: string }>();
const EchoLabEngineView = lazyPanel(() => import("./EchoLabEngineView.vue"));
</script>
