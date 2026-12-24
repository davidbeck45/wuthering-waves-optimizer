<template>
  <RouterLink :to="`/settings?section=labs#beta-${feature}`" class="plus-tag plus-tag--primary plus-beta-tag" :title="`${title}: a beta feature. Turn it off in Settings, Labs.`" data-test-beta-tag>Beta</RouterLink>
</template>

<script setup lang="ts">
// Wuthering Tools+: the tag on a beta feature itself, beside its title. It leads to the feature's switch, so the way
// back is on the thing (src/sim/README.md, "Beta features").
import { computed } from "vue";
import { BETA_FEATURES, type BetaId } from "./betaFeatures";

const props = defineProps<{ feature: BetaId }>();
const title = computed(() => BETA_FEATURES.find((f) => f.id === props.feature)?.title ?? "");
</script>

<style>
.plus-beta-tag {
  position: relative;
  text-decoration: none;
}
/* a finger's height without a taller tag */
.plus-beta-tag::after {
  position: absolute;
  inset: 50% -0.5rem auto;
  height: 44px;
  content: "";
  transform: translateY(-50%);
}
.plus-beta-tag:hover {
  text-decoration: underline;
}
</style>
