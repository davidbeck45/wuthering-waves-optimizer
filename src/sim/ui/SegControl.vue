<template>
  <div ref="strip" class="plus-seg" :class="{ 'plus-seg--block': block }" role="radiogroup" :aria-label="label" @keydown="onKey">
    <button
      v-for="(o, i) in options"
      :key="String(o.value)"
      :ref="(el) => (buttons[i] = el as HTMLButtonElement | null)"
      type="button"
      role="radio"
      class="plus-seg__item"
      :aria-checked="o.value === modelValue"
      :tabindex="i === tabStop ? 0 : -1"
      :disabled="o.disabled"
      :title="o.title"
      :data-test-seg-option="String(o.value)"
      v-bind="o.attrs"
      @click="choose(o)">
      <slot name="option" :option="o">{{ o.label }}</slot>
      <span v-if="o.count != null" class="plus-seg__count">{{ o.count }}</span>
    </button>
  </div>
</template>

<script setup lang="ts" generic="T extends string | number | boolean">
// Wuthering Tools+ — one segmented control (src/sim/README.md, "The shared page pieces"). The plus pages carried
// eight scoped copies with different heights, corners and "on" colours, some of them DaisyUI tabs and some a solid
// primary button (batch 21 audit, consistency-04). This is a radio group: one Tab stop, the arrow keys move and
// choose, Home and End jump, and a touch screen gets 44 px.
//
//   <SegControl v-model="mode" label="Figure" :options="[{ value: 'rot', label: 'Per rotation' }, { value: 'dps', label: 'Per second' }]" />
//
// For a switch between PAGES use links with the same classes (PageGroupTabs.vue): a radio that navigates surprises a
// keyboard user.
import { computed, nextTick, onMounted, ref, watch } from "vue";

export interface SegOption<V> {
  value: V;
  label: string;
  /** a hover hint for a pointer; never the only place a meaning lives */
  title?: string;
  /** a figure after the label, in tabular digits */
  count?: number | string;
  disabled?: boolean;
  /** a page's own hook on the option (its `data-test-…`), kept when an older switch becomes this one */
  attrs?: Record<string, unknown>;
}

const props = defineProps<{
  modelValue: T;
  options: ReadonlyArray<SegOption<T>>;
  /** what the group chooses, for a screen reader: "Figure", "Sort by" */
  label: string;
  /** fill the row, the options sharing it evenly */
  block?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: T] }>();

const buttons = ref<Array<HTMLButtonElement | null>>([]);
const strip = ref<HTMLElement | null>(null);

const checked = computed(() => props.options.findIndex((o) => o.value === props.modelValue));
/** the one option Tab lands on: the chosen one, or the first that can be chosen when nothing is */
const tabStop = computed(() => {
  const c = checked.value;
  if (c >= 0 && !props.options[c]!.disabled) return c;
  return props.options.findIndex((o) => !o.disabled);
});

/** On a phone a long switch scrolls sideways: the chosen option is brought into it, also when a tile, a link or the
 *  address chose it. Only the switch moves, never the page. */
const showChosen = (): void => {
  const box = strip.value;
  const on = buttons.value[checked.value];
  if (!box || !on || box.scrollWidth <= box.clientWidth) return;
  box.scrollLeft += on.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - on.offsetWidth) / 2;
};
onMounted(showChosen);
watch(checked, () => void nextTick(showChosen));

const choose = (o: SegOption<T>): void => {
  if (o.disabled || o.value === props.modelValue) return;
  emit("update:modelValue", o.value);
};

/** the next option that can be chosen from `from`, walking by `step` and wrapping; -1 when there is none */
const walk = (from: number, step: 1 | -1): number => {
  const n = props.options.length;
  for (let k = 1; k <= n; k++) {
    const i = (((from + step * k) % n) + n) % n;
    if (!props.options[i]!.disabled) return i;
  }
  return -1;
};

const onKey = (event: KeyboardEvent): void => {
  const at = buttons.value.findIndex((b) => b === event.target);
  if (at < 0) return;
  let to = -1;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") to = walk(at, 1);
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") to = walk(at, -1);
  else if (event.key === "Home") to = walk(-1, 1);
  else if (event.key === "End") to = walk(props.options.length, -1);
  else return;
  event.preventDefault();
  if (to < 0) return;
  buttons.value[to]?.focus();
  choose(props.options[to]!);
};
</script>
