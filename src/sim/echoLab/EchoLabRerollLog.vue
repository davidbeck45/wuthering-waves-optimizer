<template>
  <!-- batch 8, lane `reroll-log`: the re-rolls the player logged, what they did, and what they say about the game's unpublished rule. STUB: the lane replaces this file; EchoLabTransducers.vue already mounts it. -->
  <span v-if="false"></span>
</template>

<script setup lang="ts">
import type { RerollAdviceResult } from "./rerollAdvice";
import type { TransducerView } from "./transducerView";

defineProps<{
  advices: readonly RerollAdviceResult[];
  view: TransducerView;
}>();
</script>
