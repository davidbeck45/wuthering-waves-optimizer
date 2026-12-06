<template>
  <!-- Wuthering Tools+: this row's signature weapon is on a Convene banner running now (Kuro's banner feed): opens the
       Pull advisor at that weapon's row -->
  <RouterLink v-if="target" :to="advisorLinkOf(target)" class="wv-banner-chip" data-test-weapons-banner-chip>On banner · {{ timeLeftText(target.endMs, now) }}</RouterLink>
</template>

<script lang="ts">
/** one feed load for every row on the page (module scope: shared by every chip) */
let loading = false;
</script>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";
import { advisorLinkOf, runningTargetOf, timeLeftText } from "../convene/onBanner";
import { useBannerFeed, useNow } from "../convene/ui/useConvene";

const props = defineProps<{ weaponKey: string | null }>();

const now = useNow();
const { banners, load } = useBannerFeed();
// the feed as the Convene page and /today read it (the shipped seed, the cache, then Kuro's news when older than a few
// minutes); one load for every row on the page, on every visit (a feed another page loaded without asking Kuro's news
// still gets asked; the feed itself goes to the network at most every few minutes). A failed load leaves no chip.
onMounted(() => {
  if (!loading) {
    loading = true;
    void load({ revalidate: true })
      .catch(() => undefined)
      .finally(() => (loading = false));
  }
});
const target = computed(() => runningTargetOf(banners.value, now.value, "weapon", props.weaponKey));
</script>

<style scoped>
.wv-banner-chip {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  min-height: var(--plus-tap, 44px);
  padding: 0 0.75rem;
  margin: 0.15rem 0 0 0.25rem;
  border-radius: 9999px;
  font-size: 0.74rem;
  font-weight: 650;
  color: oklch(var(--bc) / 0.85);
  background: oklch(var(--bc) / 0.08);
  text-decoration: none;
  white-space: nowrap;
}
.wv-banner-chip:hover {
  color: oklch(var(--p));
  text-decoration: underline;
}
.wv-banner-chip:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
/* desktop: a 28 px chip under the name (WCAG 2.2's 24 px target floor), so the row grows by a short line, not a finger */
@media (min-width: 900px) {
  .wv-banner-chip {
    min-height: 1.75rem;
    margin: 0 0 0.5rem 3.6rem;
  }
}
</style>
