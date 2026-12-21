<template>
  <header class="plus-head" data-test-plus-head>
    <div class="plus-head__title">
      <slot name="icon">
        <span v-if="page" class="plus-head__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path :d="page.icon" /></svg>
        </span>
      </slot>
      <h1 class="plus-h1" :class="{ 'plus-h1--keep': keepTitle }">{{ title }}</h1>
      <slot name="badge" />
    </div>
    <div v-if="$slots.nav" class="plus-head__nav"><slot name="nav" /></div>
    <div v-if="$slots.actions" class="plus-head__actions">
      <slot name="actions" />
    </div>
    <div v-if="$slots.default || intro" class="plus-head__sub" :class="{ 'plus-head__sub--open': open, 'plus-head__sub--long': long || open }" data-test-plus-head-intro>
      <div :id="textId" ref="text" class="plus-head__text">
        <slot>{{ intro }}</slot>
      </div>
      <button type="button" class="plus-head__more" :aria-expanded="open" :aria-controls="textId" data-test-plus-head-more @click="open = !open">
        {{ open ? "Less" : "More" }}
      </button>
    </div>
    <slot name="below" />
  </header>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the header every plus page opens with (src/sim/README.md, "The shared page pieces").
//
//   <PlusPageHeader title="Energy check" intro="Whether each team member's Energy Regen is enough …">
//     <template #nav><PageGroupTabs current="account" /></template>
//     <template #actions><RunStatus :state="…" :again="CHECK_AGAIN" @again="…" /></template>
//   </PlusPageHeader>
//
// The page's icon comes from the registry (shell/plusPages.ts, by the address on screen), the one the Tools+ menu shows
// for it: a page draws none of its own (batch 31: two pages had an icon tile, one a "Tools+" badge, the rest nothing).
// Below 1024 px the v3 header already names the page, so the H1 is kept for a screen reader only (ui.css), and on a
// phone the intro is two lines with a "More": the first screen belongs to the page's content, and the pages opened
// with four to six lines of explanation (batch 21 audit, consistency-03 and -15). The intro is one or two sentences
// of running text; a paragraph of method belongs in an InfoPop beside the thing it explains.
import { computed, inject, onBeforeUnmount, onMounted, ref, useId } from "vue";
import { routeLocationKey } from "vue-router";
import { PLUS_PAGES } from "../shell/plusPages";

defineProps<{
  title: string;
  /** one or two sentences; the default slot replaces it when the intro needs a link */
  intro?: string;
  /** keep the H1 on screen under the phone header: for a title that says something the header does not */
  keepTitle?: boolean;
}>();

// injected, not useRoute(): a unit test may mount a page without a router
const route = inject(routeLocationKey, null);
const page = computed(() => {
  const path = route?.path ?? "";
  return PLUS_PAGES.find((p) => path === p.path || path.startsWith(`${p.path}/`)) ?? null;
});

const textId = `plus-head-${useId()}`;
const text = ref<HTMLElement | null>(null);
const open = ref(false);
/** the intro is longer than its two lines: only then is there anything for "More" to show */
const long = ref(false);

const measure = (): void => {
  const el = text.value;
  if (!el || open.value) return;
  long.value = el.scrollHeight > el.clientHeight + 1;
};

let observer: ResizeObserver | null = null;
onMounted(() => {
  measure();
  if (typeof ResizeObserver !== "undefined" && text.value) {
    observer = new ResizeObserver(measure);
    observer.observe(text.value);
  }
});
onBeforeUnmount(() => observer?.disconnect());
</script>
