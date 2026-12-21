<template>
  <details class="plus-fold" :class="{ 'plus-fold--card': card }" :open="open" data-test-fold @toggle="onToggle">
    <summary class="plus-fold__sum">
      <svg class="plus-fold__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <span class="plus-fold__title"><slot name="title">{{ title }}</slot></span>
      <span v-if="note" class="plus-fold__note">{{ note }}</span>
    </summary>
    <div class="plus-fold__body"><slot /></div>
  </details>
</template>

<script setup lang="ts">
// Wuthering Tools+ — a line that opens (src/sim/README.md, "The shared page pieces"; batch 31). The plus pages had 49
// <details> with the browser's ▶ or one of eleven marks of their own. The browser's own <details>: its words are in
// the page (find-in-page opens it), and it works before any script has run.
//
//   <Fold title="How this is worked out" card>…the method, the engine, what is left out…</Fold>
//
// `card` gives it a surface of its own, for the foot of a page; without it the line sits inside whatever holds it.
const open = defineModel<boolean>("open", { default: false });
withDefaults(defineProps<{ title?: string; /** a few quiet words after the title: "3 on", "12 more" */ note?: string; card?: boolean }>(), { title: "How this is worked out" });
const onToggle = (event: Event): void => {
  open.value = (event.target as HTMLDetailsElement).open;
};
</script>

<style>
.plus-fold__sum {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 2rem;
  list-style: none;
  cursor: pointer;
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 600;
  line-height: 1.35;
  border-radius: 0.35rem;
}
.plus-fold__sum::-webkit-details-marker {
  display: none;
}
.plus-fold__sum:hover .plus-fold__title {
  text-decoration: underline;
  text-decoration-color: oklch(var(--bc) / 0.4);
  text-underline-offset: 3px;
}
.plus-fold__sum:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.plus-fold__chevron {
  flex: none;
  width: 1rem;
  height: 1rem;
  color: oklch(var(--bc) / 0.7);
  transition: transform 0.14s ease;
}
.plus-fold[open] > .plus-fold__sum > .plus-fold__chevron {
  transform: rotate(90deg);
}
.plus-fold__note {
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 500;
  color: oklch(var(--bc) / 0.72);
}
.plus-fold__body {
  max-width: 75ch;
  padding: 0.15rem 0 0.25rem 1.45rem;
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.55;
  color: oklch(var(--bc) / 0.85);
}
.plus-fold__body > * + * {
  margin-top: 0.55rem;
}
.plus-fold--card {
  padding: 0.55rem 0.9rem;
  border-radius: var(--plus-r-card, 0.9rem);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.plus-fold--card[open] {
  padding-bottom: 0.9rem;
}
@media (pointer: coarse) {
  .plus-fold__sum {
    min-height: var(--plus-tap, 44px);
  }
  .plus-fold--card {
    padding-block: 0.15rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .plus-fold__chevron {
    transition: none;
  }
}
</style>
