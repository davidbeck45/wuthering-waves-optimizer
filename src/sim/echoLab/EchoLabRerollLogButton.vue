<template>
  <!-- batch 8, lane `reroll-log`: "I re-rolled this": opens the log's entry sheet for one echo and one plan. STUB: the lane replaces this file; EchoLabTransducers.vue already mounts it. -->
  <span v-if="false"></span>
</template>

<script setup lang="ts">
import type { LockPlan, RerollAdviceResult } from "./rerollAdvice";

defineProps<{
  advice: RerollAdviceResult;
  plan: LockPlan | null;
}>();
</script>
