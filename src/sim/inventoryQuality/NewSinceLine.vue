<template>
  <p class="new-since-line" data-test-new-since-line>{{ text }} <BetaTag feature="newEchoes" /></p>
</template>

<script setup lang="ts">
// Wuthering Tools+ (beta, "newEchoes"): what the "New" filter counts, said where it is on.
import { computed } from "vue";
import BetaTag from "../beta/BetaTag.vue";
import { fmtDate } from "../display/format";
import type { SinceImport } from "./useNewSince";

const props = defineProps<{ since: SinceImport }>();
const text = computed(() => `New since the import of ${fmtDate(props.since.at)}${props.since.levelled ? `, not counting ${props.since.levelled} you had and levelled` : ""}.`);
</script>

<style>
.new-since-line {
  font-size: 0.8rem;
  line-height: 1.5;
}
</style>
