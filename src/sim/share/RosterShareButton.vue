<template>
  <!-- Wuthering Tools+ share cards: "Share my roster" — opens the My roster sheet. The sheet (and the card code) loads
       on the first tap, so the page that shows the button pays nothing for it. -->
  <button v-bind="$attrs" type="button" class="plus-btn" data-test-roster-share-button @click.stop="open">
    <svg viewBox="0 0 24 24" class="size-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z" />
    </svg>
    <span>{{ label }}</span>
  </button>
  <RosterSheet v-if="mounted" ref="sheet" />
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { useToast } from "../../composables/useToast";
import { panelFailureText, shellPanel } from "../perf/pageLoad";

// its file could not be fetched: said, and the next press mounts it anew, which asks for it again
const RosterSheet = shellPanel(() => import("./RosterSheet.vue"), (times) => {
  mounted.value = wanted = false;
  useToast().showToast(panelFailureText("The roster card", times), "error", 8000);
});

// two root nodes (the button and the lazily mounted sheet): a parent's class / data-* go on the button
defineOptions({ inheritAttrs: false });
withDefaults(defineProps<{ label?: string }>(), { label: "Share my roster" });

const mounted = ref(false);
const sheet = ref<{ open: () => Promise<void> } | null>(null);

// the async component resolves once its chunk has loaded (a slow phone can take seconds): it opens then
let wanted = false;
watch(sheet, async (arrived) => {
  if (!arrived || !wanted) return;
  wanted = false;
  await nextTick();
  await arrived.open();
});

async function open() {
  if (sheet.value) return sheet.value.open();
  mounted.value = wanted = true;
}
</script>
