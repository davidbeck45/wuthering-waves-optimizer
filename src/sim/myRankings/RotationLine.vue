<template>
  <div class="mr-rot" data-test-my-rankings-rotation-line>
    <div class="mr-rot__title">
      <template v-if="mates">
        <TeamFaces :ids="parts.teammateKeys" :size="20" :dots="false" aria-hidden="true" />
        <span class="mr-rot__text"><span class="plus-muted">with</span> {{ parts.teamLabel }}</span>
      </template>
      <span v-else class="mr-rot__text">{{ parts.title || "No name" }}</span>
    </div>
    <div class="mr-rot__sub">{{ sub }}</div>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — which rotation a /my-rankings figure is from: the teammates it is played with and whose rotation it
// is; with `detail` also the sequence and rank it was made for (rotationWords.ts says why that is never a bare chip).
import { computed } from "vue";
import TeamFaces from "../ui/TeamFaces.vue";
import { parsePresetName } from "../presets/presetName";
import { madeFor, sourceWords, variantWords } from "./rotationWords";
import type { RotationSource } from "./rankRoster";

const props = withDefaults(
  defineProps<{
    name: string;
    source?: RotationSource | null;
    owned?: string[];
    /** the main character is named beside it already: "with Mornye + Lynae" */
    hideMain?: boolean;
    detail?: boolean;
    /** a few words after whose rotation it is: "2 rotations" */
    note?: string;
  }>(),
  { source: null, owned: () => [], hideMain: false, detail: false, note: "" },
);
const parts = computed(() => parsePresetName(props.name, { owned: props.owned }));
const mates = computed(() => props.hideMain && parts.value.generated && Boolean(parts.value.main) && parts.value.teammates.length > 0);
const sub = computed(() => [sourceWords(props.source), ...(props.detail ? [madeFor(parts.value), variantWords(parts.value)] : []), props.note].filter(Boolean).join(", "));
</script>

<style scoped>
.mr-rot {
  min-width: 0;
}
.mr-rot__title {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
  font-size: var(--plus-fs-small);
}
.mr-rot__text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mr-rot__sub {
  margin-top: 0.1rem;
  font-size: var(--plus-fs-micro);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.7);
}
@media (max-width: 767px) {
  .mr-rot__text {
    white-space: normal;
  }
}
</style>
