<template>
  <!-- Wuthering Tools+: this resonator is on a Convene banner running now (Kuro's banner feed). Owned: the Pull advisor
       at their row says what the next copy adds; not owned: Roster value says what they would add to the roster. -->
  <p v-if="target" class="kit-banner-line" data-test-kit-banner>
    <span>On banner · {{ timeLeftText(target.endMs, now) }}</span>
    <RouterLink v-if="owned" :to="advisorLinkOf(target)" class="plus-link kit-banner-line__link" data-test-kit-banner-link>Pull advisor</RouterLink>
    <RouterLink v-else to="/roster-value" class="plus-link kit-banner-line__link" data-test-kit-banner-link>Roster value</RouterLink>
  </p>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";
import { advisorLinkOf, runningTargetOf, timeLeftText } from "../convene/onBanner";
import { useBannerFeed, useNow } from "../convene/ui/useConvene";

/** `keys`: the resonator's app keys to look for (the account's key and the brief's own) */
const props = defineProps<{ keys: readonly (string | null | undefined)[]; owned: boolean }>();

const now = useNow();
const { banners, load } = useBannerFeed();
// the feed as the Convene page and /today read it (seed, cache, then Kuro's news when older than a few minutes)
onMounted(() => void load({ revalidate: true }).catch(() => undefined)); // a failed load leaves no line, and no error
const target = computed(() => {
  for (const k of props.keys) {
    const hit = runningTargetOf(banners.value, now.value, "resonator", k);
    if (hit) return hit;
  }
  return null;
});
</script>

<style scoped>
.kit-banner-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 0.75rem;
  margin-top: 0.15rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: oklch(var(--bc) / 0.8);
}
.kit-banner-line__link {
  display: inline-flex;
  align-items: center;
  min-height: var(--plus-tap, 44px);
  color: color-mix(in oklab, var(--wt-text-p, oklch(var(--p))) 72%, oklch(var(--bc))); /* on the tinted head: 4.26 : 1 in theme black */
}
@media (min-width: 900px) and (pointer: fine) {
  .kit-banner-line__link {
    min-height: 1.75rem;
  }
}
</style>
