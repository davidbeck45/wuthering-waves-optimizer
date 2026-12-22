<template>
  <InfoPop :id="`echo-lab-${id}`" :label="label" :align="align" :data-test-echo-lab-info="id">
    <div class="space-y-2" :data-test-echo-lab-info-panel="id"><slot /></div>
  </InfoPop>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab: the shared (i) (ui/InfoPop.vue) under this page's own test hooks (batch 31, a11y-04: the
// lab's own panel left the keyboard where it was and could be covered by a card).
import InfoPop from "../ui/InfoPop.vue";

withDefaults(defineProps<{ id: string; label: string; align?: "left" | "right" }>(), { align: "right" });
</script>
