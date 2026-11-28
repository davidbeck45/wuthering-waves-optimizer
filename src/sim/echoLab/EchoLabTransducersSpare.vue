<template>
  <!-- batch 8, lane `spare`: spare echoes worth a Transducer. STUB: the lane replaces this file; EchoLabTransducers.vue already mounts it. -->
  <span v-if="false"></span>
</template>

<script setup lang="ts">
import type { BestOwnerResult } from "./bestOwner";
import type { RerollAdviceResult } from "./rerollAdvice";
import type { TransducerView } from "./transducerView";

defineProps<{
  result: BestOwnerResult;
  view: TransducerView;
  /** the equipped echoes' advice read so far, for saying how the best spare compares */
  advices: readonly RerollAdviceResult[];
}>();
</script>
