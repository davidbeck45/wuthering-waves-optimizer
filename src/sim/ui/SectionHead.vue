<template>
  <div class="plus-sec" data-test-section-head>
    <div class="plus-sec__words">
      <component :is="`h${level}`" :id="id" class="plus-section-title plus-sec__title">
        {{ title }}<span v-if="count != null" class="plus-sec__count plus-num">{{ count }}</span>
      </component>
      <slot name="info" />
      <p v-if="sub || $slots.default" class="plus-section-sub plus-sec__sub"><slot>{{ sub }}</slot></p>
    </div>
    <div v-if="$slots.actions" class="plus-sec__actions"><slot name="actions" /></div>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — a section's heading: what it is, how many, one line, and what can be done to it (src/sim/README.md,
// "The shared page pieces"; batch 31).
//
//   <SectionHead title="Your teams" :count="7" sub="Worst first.">
//     <template #info><InfoPop id="…" label="…">…</InfoPop></template>
//     <template #actions><SegControl … /></template>
//   </SectionHead>
withDefaults(defineProps<{ title: string; count?: number | string | null; sub?: string; level?: 2 | 3; id?: string }>(), { level: 2 });
</script>

<style>
.plus-sec {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: var(--plus-gap-item, 0.6rem);
}
.plus-sec__words {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.1rem 0.35rem;
  min-width: 0;
}
.plus-sec__title {
  display: inline-flex;
  align-items: baseline;
  gap: 0.45rem;
}
.plus-sec__count {
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
  color: oklch(var(--bc) / 0.7);
}
.plus-sec__sub {
  flex: 0 0 100%;
  max-width: 75ch;
  margin-top: 0;
}
.plus-sec__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  max-width: 100%;
}
</style>
