<template>
  <span class="plus-faces" :class="{ 'plus-faces--apart': apart }" role="img" :aria-label="names" :title="names" :style="{ '--plus-face': `${size}px` }" data-test-team-faces>
    <CharacterAvatar v-for="(id, i) in ids" :id="id" :key="`${id}-${i}`" class="plus-faces__one" :size="size" :dot="dots" :ring="rings?.[i] ?? null" title="" aria-hidden="true" />
  </span>
</template>

<script setup lang="ts">
// Wuthering Tools+ — a team's portraits in one row (src/sim/README.md, "The shared page pieces"; batch 31): the same
// three resonators were drawn overlapped with element dots, apart without, ringed in member colours and ringed in
// element colours on five pages. One image for a screen reader, named after the members; the page's own text beside it
// says the names, so the row can be hidden from one (`aria-hidden`) where it does.
import { computed } from "vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterDisplayName } from "../display/names";

const props = withDefaults(
  defineProps<{
    ids: readonly string[];
    /** px on purpose: a portrait does not grow with the text */
    size?: number;
    /** the element's dot on each portrait */
    dots?: boolean;
    /** a colour per member, when the page draws a bar in the same colours beside it */
    rings?: readonly (string | null)[];
    /** side by side instead of overlapped */
    apart?: boolean;
  }>(),
  { size: 36, dots: true },
);
const names = computed(() => props.ids.map((id) => characterDisplayName(id)).join(", "));
</script>

<style>
.plus-faces {
  display: inline-flex;
  flex: none;
  align-items: center;
}
.plus-faces__one + .plus-faces__one {
  margin-inline-start: calc(var(--plus-face) * -0.22);
}
.plus-faces--apart {
  gap: 0.35rem;
}
.plus-faces--apart > .plus-faces__one + .plus-faces__one {
  margin-inline-start: 0;
}
</style>
