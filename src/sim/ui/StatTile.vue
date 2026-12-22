<template>
  <div class="plus-stat" :class="[tone ? `plus-stat--${tone}` : '', { 'plus-stat--link': !!to }]" data-test-stat-tile>
    <div class="plus-stat__label">
      <RouterLink v-if="to" :to="to" class="plus-stat__to" aria-current-value="false">{{ label }}</RouterLink>
      <span v-else>{{ label }}</span>
      <span v-if="$slots.info" class="plus-stat__info"><slot name="info" /></span>
    </div>
    <div class="plus-stat__value plus-num">
      <slot>{{ value }}</slot>
      <span v-if="unit" class="plus-stat__unit">{{ unit }}</span>
    </div>
    <span v-if="meter != null" class="plus-meter plus-stat__meter" :class="meterTone ? `plus-meter--${meterTone}` : ''" aria-hidden="true"><span v-if="meter > 0" class="plus-meter__fill" :style="{ width: `${Math.min(1, meter) * 100}%` }"></span></span>
    <div v-if="sub || $slots.sub" class="plus-stat__sub"><slot name="sub">{{ sub }}</slot></div>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one figure with its name (src/sim/README.md, "The shared page pieces"). The plus pages drew
// four different stat tiles, and the same figure ("Characters set up 24 / 39") was explained two ways on two of
// them (batch 21 audit, consistency-05).
//
//   <div class="plus-stats">
//     <StatTile label="Characters set up" value="24" unit="of 39" sub="15 have no weapon yet" to="/my-rankings" />
//   </div>
//
// The label always says what the figure counts, in words a reader who has never seen the page understands; a unit
// goes beside the figure, never only in a `title`. With `to` the whole tile is the link (the label is the link's
// name, a stretched area covers the tile) and an InfoPop in the `info` slot still takes its own taps. The link is never
// "the current page": four tiles that filter the open page (Echo Lab) all read so to a screen reader. At most four
// in a set. The set keeps its own height: a tile is never stretched by a taller neighbour (batch 31: /account's six
// tiles were 195 px tall around one number each).
import type { RouteLocationRaw } from "vue-router";

defineProps<{
  label: string;
  /** the figure, already written (display/format.ts); the default slot replaces it */
  value?: string | number;
  /** "of 39", "/ rotation", "%" when the figure is not a percentage by itself */
  unit?: string;
  /** one line under the figure */
  sub?: string;
  to?: RouteLocationRaw;
  tone?: "ok" | "warn" | "error";
  /** a bar under the figure, 0 to 1: how much of a whole the figure is ("26 of 40"); at 0 an empty track */
  meter?: number;
  meterTone?: "ok" | "warn" | "error";
}>();
</script>

<style>
.plus-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10.5rem), 1fr));
  gap: var(--plus-gap-item, 0.6rem);
  /* its own height, never a taller neighbour's; the full width also inside a column of blocks (.plus-stack) */
  width: 100%;
  align-self: start;
  align-content: start;
}
/* a set of four stands four in a row or two and two, never three and one: below the width of four (4 × 10.5 rem and
   three gaps) the bracket is a large number, so half the row is a tile's least width */
.plus-stats:where(:has(> :nth-child(4):last-child)) {
  grid-template-columns: repeat(auto-fit, minmax(max(10.5rem, min(50% - var(--plus-gap-item, 0.6rem), (43.8rem - 100%) * 999)), 1fr));
}
@media (max-width: 479.98px) {
  .plus-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
  }
}
.plus-stat {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
  padding: 0.7rem 0.85rem 0.75rem;
  border-radius: var(--plus-r-card, 0.9rem);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.plus-stat--link {
  transition: box-shadow 0.15s ease;
}
.plus-stat--link:hover {
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.6);
}
.plus-stat--link:has(.plus-stat__to:focus-visible) {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.plus-stat__label {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 1.4rem;
  font-size: var(--plus-fs-micro, 0.72rem);
  font-weight: 600;
  line-height: 1.3;
  color: oklch(var(--bc) / 0.72);
}
@media (max-width: 479.98px) {
  /* two in a row: a label of one line starts where a label of two lines does */
  .plus-stat__label {
    align-items: flex-start;
    padding-top: 0.1rem;
  }
}
.plus-stat__to {
  color: inherit;
}
/* the whole tile is the link */
.plus-stat__to::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
}
.plus-stat__to:focus-visible {
  outline: none;
}
.plus-stat__info {
  position: relative;
  z-index: 1;
  display: inline-flex;
  margin: -0.3rem 0;
}
.plus-stat__value {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.35rem;
  font-size: 1.35rem;
  font-weight: 750;
  line-height: 1.2;
  letter-spacing: -0.01em;
}
.plus-stat__unit {
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 500;
  letter-spacing: 0;
  color: oklch(var(--bc) / 0.72);
}
.plus-stat__meter {
  margin-block: 0.3rem 0.2rem;
}
.plus-stat__sub {
  font-size: var(--plus-fs-micro, 0.72rem);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.72);
}
.plus-stat--ok .plus-stat__value {
  color: oklch(var(--su));
}
.plus-stat--warn .plus-stat__value {
  color: oklch(var(--wa));
}
.plus-stat--error .plus-stat__value {
  color: oklch(var(--er));
}
@media (prefers-reduced-motion: reduce) {
  .plus-stat--link {
    transition: none;
  }
}
</style>
