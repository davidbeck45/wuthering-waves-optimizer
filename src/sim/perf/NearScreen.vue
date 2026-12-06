<!-- Wuthering Tools+ — renders its slot only once it comes within `margin` of the screen (batch 21, perf-08). Until
     then it holds `minHeight` of room, so the page below does not move much when the slot arrives. A browser without
     IntersectionObserver renders the slot at once. Once shown, it stays: scrolling away does not unmount it.

     Used by the plus hooks on Ryan's calculator (EchoLabEngineHook.vue, RealTeamBuffsCard.vue): their chunks and the
     work they start wait until the player gets near them, as GearMap.vue and LevelsWorth.vue already do. -->
<template>
  <div ref="root" class="wtp-near" :data-near-shown="shown ? '' : undefined">
    <slot v-if="shown" />
    <div v-else class="wtp-near__room" :style="{ minHeight }" aria-hidden="true" data-test-near-screen-room></div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

const props = withDefaults(defineProps<{ minHeight?: string; margin?: string }>(), { minHeight: "4rem", margin: "300px" });

const root = ref<HTMLElement | null>(null);
const shown = ref(false);
let observer: IntersectionObserver | null = null;

function show(): void {
  shown.value = true;
  observer?.disconnect();
  observer = null;
}

onMounted(() => {
  if (typeof IntersectionObserver === "undefined" || !root.value) return show();
  observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && show(), { rootMargin: `${props.margin} 0px` });
  observer.observe(root.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>
