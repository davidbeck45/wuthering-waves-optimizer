<template>
  <div class="plus-skels" aria-hidden="true" data-test-skeleton>
    <div v-for="n in rows" :key="n" class="plus-skels__row" :style="{ minHeight: height }">
      <span v-if="avatar" class="plus-skel plus-skels__face"></span>
      <span class="plus-skels__lines">
        <span class="plus-skel" :style="{ width: `${WIDTHS[(n - 1) % WIDTHS.length]}%` }"></span>
        <span class="plus-skel plus-skels__small" :style="{ width: `${WIDTHS[n % WIDTHS.length]! * 0.6}%` }"></span>
      </span>
      <span class="plus-skel plus-skels__figure"></span>
    </div>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — rows in the shape of a list that is on its way (src/sim/README.md, "The shared page pieces";
// batch 31). They hold the room the rows will take, so nothing jumps when the rows arrive. Hidden from a screen
// reader: display/WorkStatus.vue says that work runs.
withDefaults(defineProps<{ rows?: number; avatar?: boolean; /** one row's height, the real row's */ height?: string }>(), { rows: 5, height: "3.75rem" });
const WIDTHS = [62, 48, 70, 54, 58];
</script>

<style>
.plus-skel {
  display: block;
  height: 0.8rem;
  border-radius: 0.35rem;
  background: oklch(var(--bc) / 0.1);
}
.plus-skels {
  display: flex;
  flex-direction: column;
  gap: var(--plus-gap-item, 0.6rem);
}
.plus-skels__row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0.9rem;
  border-radius: var(--plus-r-card, 0.9rem);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
  animation: plus-skel 1.6s ease-in-out infinite alternate;
}
.plus-skels__face {
  flex: none;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 9999px;
}
.plus-skels__lines {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.45rem;
  min-width: 0;
}
.plus-skels__small {
  height: 0.6rem;
}
.plus-skels__figure {
  flex: none;
  width: 4.5rem;
}
@keyframes plus-skel {
  to {
    opacity: 0.55;
  }
}
@media (prefers-reduced-motion: reduce) {
  .plus-skels__row {
    animation: none;
  }
}
</style>
