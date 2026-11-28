<template>
  <!-- batch 8, lane `er-teams`: the resonators the app knows no Energy Regen need for, with the team to mark as played. STUB: the lane replaces this file; EchoLabTransducers.vue already mounts it. -->
  <span v-if="false"></span>
</template>

<script setup lang="ts">
import type { RerollAdviceResult } from "./rerollAdvice";

defineProps<{
  /** the advice read so far (an advice whose `erNeed` is null was read with no need known) */
  advices: readonly RerollAdviceResult[];
}>();
</script>
