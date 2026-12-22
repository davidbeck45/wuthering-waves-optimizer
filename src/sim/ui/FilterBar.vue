<template>
  <div class="plus-filter" :class="{ 'plus-filter--open': open }" role="search" :aria-label="label" data-test-filter-bar>
    <div class="plus-filter__row">
      <div v-if="$slots.lead" class="plus-filter__lead"><slot name="lead" /></div>
      <label v-if="searchable" class="plus-filter__search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 19a8 8 0 100-16 8 8 0 000 16zm10 2l-4.3-4.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
        <input
          type="search"
          class="plus-filter__input"
          autocomplete="off"
          spellcheck="false"
          :value="query"
          :placeholder="placeholder"
          :aria-label="placeholder"
          v-bind="searchAttrs"
          @input="query = ($event.target as HTMLInputElement).value" />
      </label>
      <slot name="controls" />
      <button
        v-if="groups.length"
        type="button"
        class="plus-btn plus-filter__toggle"
        :aria-expanded="open"
        :aria-controls="panelId"
        data-test-filter-toggle
        @click="open = !open">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" stroke-linecap="round" /></svg>
        Filters<span v-if="on" class="plus-filter__on plus-num" data-test-filter-count>{{ on }}</span>
      </button>
    </div>
    <div v-if="groups.length" :id="panelId" class="plus-filter__groups">
      <div v-for="g in groups" :key="g.id" class="plus-filter__group" role="group" :aria-label="g.label">
        <span class="plus-filter__label" aria-hidden="true">{{ g.label }}</span>
        <div class="plus-filter__chips">
          <button
            v-for="o in g.options"
            :key="String(o.value)"
            type="button"
            class="plus-chip"
            :class="{ 'plus-chip--on': o.value === values[g.id] }"
            :aria-pressed="o.value === values[g.id]"
            :disabled="o.disabled"
            v-bind="o.attrs"
            @click="pick(g, o.value)">
            {{ o.label }}<span v-if="o.count != null" class="plus-chip__count plus-num">{{ o.count }}</span>
          </button>
        </div>
      </div>
      <slot name="groups" />
    </div>
    <div v-if="summary || on || (searchable && query)" class="plus-filter__foot">
      <span v-if="summary" class="plus-filter__summary" v-bind="summaryAttrs">{{ summary }}</span>
      <button v-if="on || (searchable && query)" type="button" class="plus-filter__clear" data-test-filter-clear @click="clear">Clear filters</button>
    </div>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the search and the filters over a list (src/sim/README.md, "The shared page pieces"; batch 31).
// On a desktop the groups are rows of chips under the search. On a phone they fold behind one "Filters" button with
// the count of filters on: Buff finder opened with a full screen of chips, and its first buff was below the fold.
//
//   <FilterBar v-model:query="q" v-model:values="picked" label="Filter the buffs" placeholder="Search a buff or who brings it"
//              :groups="[{ id: 'raises', label: 'Raises', all: 'all', options: [{ value: 'all', label: 'All' }, …] }]"
//              summary="198 buffs, 96 on your account" />
//
// The `lead` slot stands before the search on a desktop and over it on a phone: the one choice the list turns on (which
// verdict, whose buffs), so a page does not spend a row on it.
// `all` is a group's "no filter" value: a chosen chip pressed again goes back to it, and "Clear filters" resets every
// group to it. The page keeps its own filtering, its own address (?q=) and its own memory: this is only the controls.
import { computed, useId } from "vue";

export interface FilterOption {
  value: string;
  label: string;
  count?: number | string;
  disabled?: boolean;
  /** extra attributes for the chip (a test hook) */
  attrs?: Record<string, unknown>;
}
export interface FilterGroup {
  id: string;
  label: string;
  /** the value that means "not filtered" */
  all: string;
  options: readonly FilterOption[];
}

const props = withDefaults(
  defineProps<{
    groups?: readonly FilterGroup[];
    /** names the whole bar for a screen reader: "Filter the buffs" */
    label: string;
    placeholder?: string;
    /** no search field */
    noSearch?: boolean;
    /** the outcome in a few words: "198 buffs, 96 on your account" */
    summary?: string;
    /** filters the page adds in the `controls` or `groups` slot, for the count on the button */
    extraOn?: number;
    searchAttrs?: Record<string, unknown>;
    summaryAttrs?: Record<string, unknown>;
  }>(),
  { groups: () => [], placeholder: "Search", extraOn: 0 },
);
const emit = defineEmits<{ clear: [] }>();

const query = defineModel<string>("query", { default: "" });
const values = defineModel<Record<string, string>>("values", { default: () => ({}) });
/** a phone's fold; a desktop shows the groups whatever it says */
const open = defineModel<boolean>("open", { default: false });

const searchable = computed(() => !props.noSearch);
const panelId = `plus-filter-${useId()}`;
const on = computed(() => props.groups.filter((g) => values.value[g.id] != null && values.value[g.id] !== g.all).length + props.extraOn);

const pick = (g: FilterGroup, value: string): void => {
  const next = values.value[g.id] === value ? g.all : value;
  values.value = { ...values.value, [g.id]: next };
};
const clear = (): void => {
  values.value = { ...values.value, ...Object.fromEntries(props.groups.map((g) => [g.id, g.all])) };
  query.value = "";
  emit("clear");
};
</script>

<style>
.plus-filter {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-bottom: var(--plus-gap-block, 1rem);
}
.plus-filter__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.plus-filter__lead {
  display: flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
}
.plus-filter__search {
  position: relative;
  display: flex;
  flex: 1 1 14rem;
  max-width: 26rem;
  min-width: 0;
}
.plus-filter__search > svg {
  position: absolute;
  inset-inline-start: 0.7rem;
  top: 50%;
  width: 1rem;
  height: 1rem;
  transform: translateY(-50%);
  color: oklch(var(--bc) / 0.7);
  pointer-events: none;
}
.plus-filter__input {
  width: 100%;
  min-height: 2.25rem;
  padding: 0.35rem 0.75rem 0.35rem 2.15rem;
  border: 1px solid oklch(var(--bc) / var(--wt-edge, 0.5));
  border-radius: var(--plus-r-control, 0.55rem);
  font-size: var(--plus-fs-body, 0.9rem);
  color: oklch(var(--bc));
  background: oklch(var(--b1));
}
.plus-filter__input::placeholder {
  color: oklch(var(--bc) / 0.7);
}
.plus-filter__input:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 1px;
}
.plus-filter__toggle {
  display: none;
}
.plus-filter__toggle > svg {
  width: 1rem;
  height: 1rem;
}
.plus-filter__on {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.25rem;
  height: 1.25rem;
  padding: 0 0.3rem;
  border-radius: 9999px;
  font-size: var(--plus-fs-micro, 0.72rem);
  color: oklch(var(--pc));
  background: oklch(var(--p));
}
.plus-filter__groups {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.plus-filter__group {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
}
.plus-filter__label {
  flex: 0 0 4.5rem;
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
  color: oklch(var(--bc) / 0.72);
}
.plus-filter__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  min-width: 0;
}
.plus-filter__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.9rem;
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.72);
}
.plus-filter__clear {
  position: relative;
  font-weight: 600;
  color: oklch(var(--p));
  cursor: pointer;
}
.plus-filter__clear::after {
  content: "";
  position: absolute;
  inset: 50% -0.5rem auto;
  height: var(--plus-tap, 44px);
  transform: translateY(-50%);
}
.plus-filter__clear:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.plus-filter__clear:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
  border-radius: 0.25rem;
}
/* one filter, on or off */
.plus-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-height: 1.9rem;
  padding: 0.2rem 0.7rem;
  border-radius: 9999px;
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 550;
  line-height: 1.2;
  color: oklch(var(--bc) / 0.85);
  background: oklch(var(--bc) / 0.06);
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.1);
  cursor: pointer;
  transition:
    background-color 0.12s ease,
    box-shadow 0.12s ease;
}
.plus-chip:hover:not(:disabled) {
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.35);
}
.plus-chip:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.plus-chip--on,
.plus-chip[aria-pressed="true"] {
  color: oklch(var(--pc));
  background: oklch(var(--p));
  box-shadow: none;
}
.plus-chip:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.plus-chip__count {
  font-weight: 500;
}
@media (pointer: coarse) {
  .plus-chip {
    min-height: var(--plus-tap, 44px);
    padding-inline: 0.85rem;
  }
  .plus-filter__input {
    min-height: var(--plus-tap, 44px);
  }
}
/* a phone: the search and one button; the groups open under them */
@media (max-width: 767.98px) {
  .plus-filter__toggle {
    display: inline-flex;
    flex: none;
  }
  .plus-filter__lead {
    flex: 1 1 100%;
  }
  .plus-filter__search {
    flex: 1 1 9rem;
    max-width: none;
  }
  .plus-filter:not(.plus-filter--open) .plus-filter__groups {
    display: none;
  }
  .plus-filter__groups {
    gap: 0.8rem;
    padding: 0.85rem 0.9rem;
    border-radius: var(--plus-r-card, 0.9rem);
    background: oklch(var(--b2));
    box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
  }
  .plus-filter__group {
    flex-direction: column;
    gap: 0.35rem;
  }
  .plus-filter__label {
    flex: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .plus-chip {
    transition: none;
  }
}
</style>
