<template>
  <div class="plus-card plus-progress" data-test-progress-card>
    <div class="plus-progress__row">
      <span class="plus-spin" aria-hidden="true"></span>
      <span class="plus-progress__title" v-bind="titleAttrs">{{ title }}</span>
      <span v-if="count" class="plus-progress__count plus-num">{{ count }}</span>
      <button v-if="stop" type="button" class="plus-btn plus-btn--ghost plus-progress__stop" data-test-progress-stop v-bind="stopAttrs" @click="emit('stop')">{{ stop }}</button>
    </div>
    <div
      class="plus-meter"
      role="progressbar"
      :aria-label="title"
      aria-valuemin="0"
      :aria-valuemax="total || undefined"
      :aria-valuenow="total ? Math.min(done ?? 0, total) : undefined">
      <span class="plus-meter__fill" :style="{ width: `${pct}%` }"></span>
    </div>
    <p v-if="note || $slots.default" class="plus-progress__note" v-bind="noteAttrs"><slot>{{ note }}</slot></p>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — work that takes a while, said the same way on every page (src/sim/README.md, "The shared page
// pieces"; batch 31): what is being done, how far it is, what is left, a way to stop, and one line about what happens
// if the reader leaves. What the page already knows (the last answer, the account's own data) stays on screen under
// it: a page is never only this card.
//
//   <ProgressCard title="Working out the teams you can field" :done="248" :total="472" :seconds-left="10"
//                 note="Stay on this page until it ends." stop="Stop" @stop="cancel" />
import { computed } from "vue";

const props = defineProps<{
  title: string;
  done?: number | null;
  total?: number | null;
  /** an estimate, only once it is steady */
  secondsLeft?: number | null;
  note?: string;
  /** the word on the stop button: "Stop"; without it there is none */
  stop?: string;
  titleAttrs?: Record<string, unknown>;
  noteAttrs?: Record<string, unknown>;
  stopAttrs?: Record<string, unknown>;
}>();
const emit = defineEmits<{ stop: [] }>();

const pct = computed(() => (props.total ? Math.max(2, Math.min(100, ((props.done ?? 0) / props.total) * 100)) : 2));
const left = computed(() => {
  const s = props.secondsLeft;
  if (s == null || !Number.isFinite(s) || s <= 0) return "";
  if (s < 5) return "a few seconds left";
  if (s < 90) return `about ${Math.round(s / 5) * 5}s left`;
  return `about ${Math.round(s / 60)} min left`;
});
const count = computed(() => [props.total ? `${props.done ?? 0} of ${props.total}` : "", left.value].filter(Boolean).join(", "));
</script>

<style>
.plus-progress {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
.plus-progress__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.6rem;
}
.plus-progress__title {
  flex: 1 1 12rem;
  min-width: 0;
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 600;
  line-height: 1.35;
}
.plus-progress__count {
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.72);
}
.plus-progress__stop {
  margin-block: -0.35rem;
  margin-inline-end: -0.4rem;
}
.plus-progress__note {
  max-width: 75ch;
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.45;
  color: oklch(var(--bc) / 0.72);
}
/* a bar: how much of something, or how far along */
.plus-meter {
  display: block;
  height: 0.375rem;
  overflow: hidden;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.12);
}
.plus-meter__fill {
  display: block;
  height: 100%;
  min-width: 0.375rem;
  border-radius: inherit;
  background: oklch(var(--p));
  transition: width 0.2s ease;
}
.plus-meter--ok > .plus-meter__fill {
  background: oklch(var(--su));
}
.plus-meter--warn > .plus-meter__fill {
  background: oklch(var(--wa));
}
.plus-meter--error > .plus-meter__fill {
  background: oklch(var(--er));
}
@media (prefers-reduced-motion: reduce) {
  .plus-meter__fill {
    transition: none;
  }
}
</style>
