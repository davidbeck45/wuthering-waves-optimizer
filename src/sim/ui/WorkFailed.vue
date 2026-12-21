<template>
  <Notice tone="error" :title="failure.title" :summary="failure.text" role="alert" data-test-work-failed>
    <Fold v-if="failure.details" title="Details"><code class="plus-failed__raw">{{ failure.details }}</code></Fold>
    <slot />
    <template #actions>
      <button v-if="failure.action === 'again'" type="button" class="plus-btn" data-test-work-failed-again v-bind="againAttrs" @click="emit('again')">{{ TRY_AGAIN }}</button>
      <button v-else type="button" class="plus-btn" data-test-work-failed-reload @click="reload()">Reload the page</button>
    </template>
  </Notice>
</template>

<script setup lang="ts">
// Wuthering Tools+ — work that could not be done, said the same way on every page (batch 31, states-10): what failed,
// what to do, one button, and the raw message behind "Details". The words are display/workFailure.ts's.
//
//   <WorkFailed v-if="error" what="The energy check" :error="error" @again="recheck()" />
//
// One per page, under the header, in place of the page's status: when all of it failed, a card per team saying the
// same again helps nobody. What was worked out before stays on screen under it.
import { computed } from "vue";
import { TRY_AGAIN } from "../display/terms";
import { workFailure } from "../display/workFailure";
import Fold from "./Fold.vue";
import Notice from "./Notice.vue";

const props = defineProps<{
  /** begins the sentence "… could not run.": "The energy check", "The plan" */
  what: string;
  error?: unknown;
  /** a page's own hook on the button */
  againAttrs?: Record<string, unknown>;
}>();
const emit = defineEmits<{ again: [] }>();

const failure = computed(() => workFailure(props.what, props.error));
const reload = (): void => window.location.reload();
</script>

<style>
.plus-failed__raw {
  font-size: var(--plus-fs-micro, 0.72rem);
  overflow-wrap: anywhere;
}
</style>
