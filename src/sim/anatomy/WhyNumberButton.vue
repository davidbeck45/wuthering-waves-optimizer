<template>
  <button
    type="button"
    class="plus-btn"
    :class="{ 'why-btn--xs': size === 'xs' }"
    :data-test-why-number="characterId"
    @click.stop="requestAnatomy(characterId, rotationName)">
    <svg viewBox="0 0 24 24" class="size-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h10M4 17h6M17 14v6m-3-3h6" /></svg>
    <span>{{ label }}<span class="sr-only">: {{ name }}</span></span>
  </button>
</template>

<script setup lang="ts">
// Wuthering Tools+ "Why this number": the button on /my-rankings rows, the /account drawer and the calculator's engine
// panel. It only sends a request, so a long table of these costs nothing.
import { computed } from "vue";
import { characterShortName } from "../display/names";
import { requestAnatomy } from "./anatomyRequest";

const props = withDefaults(defineProps<{ characterId: string; rotationName?: string | null; label?: string; size?: "xs" | "sm" }>(), { rotationName: null, label: "Why this number", size: "xs" });
const name = computed(() => characterShortName(props.characterId) || props.characterId);
</script>

<style scoped>
.why-btn--xs.plus-btn {
  min-height: 1.9rem;
  padding-inline: 0.6rem;
  font-size: var(--plus-fs-micro, 0.75rem);
}
@media (max-width: 767px), (pointer: coarse) {
  .why-btn--xs.plus-btn {
    min-height: var(--plus-tap, 2.75rem);
  }
}
</style>
