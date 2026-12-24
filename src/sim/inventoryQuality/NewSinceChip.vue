<template>
  <button type="button" class="new-since" :aria-pressed="on" :title="`Echoes you did not have before the import of ${fmtDate(since.at)}`" data-test-new-since-chip @click="emit('update:on', !on)">
    New <span class="badge badge-sm" :class="on ? 'badge-neutral' : 'badge-primary'" data-test-new-since-count>{{ since.ids.size }}</span>
  </button>
</template>

<script setup lang="ts">
// Wuthering Tools+ (beta, "newEchoes"): the "New 10" filter, one button for the inventory's bar and Echo Lab's filters. The page
// gives it its own button class.
import { fmtDate } from "../display/format";
import type { SinceImport } from "./useNewSince";

defineProps<{ since: SinceImport; on: boolean }>();
const emit = defineEmits<{ "update:on": [on: boolean] }>();
</script>

<style>
.new-since {
  column-gap: 0.3rem;
}
.new-since[aria-pressed="true"] {
  background: oklch(var(--p) / 0.18);
  border-color: oklch(var(--p));
}
/* in Echo Lab's row of selects: they give up the chip's width, so the row stays one row at 1440 px */
@media (min-width: 768px) {
  .el-selects > .new-since ~ select {
    flex-basis: 10rem;
  }
}
/* beside the inventory's sort and Feed on a phone */
@media (max-width: 767px) {
  .iq-bar__new {
    padding-inline: 0.6rem;
  }
}
</style>
