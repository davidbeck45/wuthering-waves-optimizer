<template>
  <Nav cur-page="rankings" :disable-mobile-nav="true"></Nav>
  <div class="rankings-page" :class="{ 'rankings-page--team': rankingsTeamOpen }">
    <RankingsAccountBar :account="account" :built-count="myBuilds.length" />
    <div v-if="newcomer" class="rankings-newcomer plus-surface"><RankingsNewcomer /></div>
    <div ref="host" class="skittle-host"></div>
    <!-- Wuthering Tools+: all three teleport into Riley's page (a phone's card list, the detail's member strip, and a
         phone's list of a team's rotation) -->
    <RankingsCards :account="account" :built-count="myBuilds.length" />
    <RankingsMemberStrip :account="account" />
    <RankingsRotationList />
    <!-- on a phone the credit and the My roster link live in the bar's ⋯ menu and "How to read" (they took 88 px under the list) -->
    <p ref="credit" class="rankings-credit plus-surface">
      <RouterLink to="/my-rankings" class="plus-link" data-test-rankings-switch-mine>My roster rankings</RouterLink>
      <RouterLink to="/tier-list" class="plus-link" data-test-rankings-to-tierlist>Tier list</RouterLink>
      <RouterLink to="/roster-value" class="plus-link" data-test-rankings-to-value>Roster value</RouterLink>
      <span class="rankings-credit__by">Engine, rotations and figures by
        <a href="https://github.com/Riley31415/wuwa_calc" target="_blank" rel="noopener" class="plus-link">Riley31415's wuwa_calc</a> (ISC)</span>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import Nav from "../components/navigation/Nav.vue";
import { useDocumentTitle } from "../composables/useDocumentTitle";
import { useMediaQuery } from "../composables/useMediaQuery";
import { useCharacterStore } from "../stores/character";
import { useInventoryStore } from "../stores/inventory";
import { useTeamRotationsStore } from "../stores/teamRotations";
import { mountRankings, onLocationChange, openedBefore, rankingsTeamOpen, unmountRankings, updateAccountState, updateMyBuilds } from "../sim/rankings/controller";
import { buildRollsOf } from "../sim/rankings/myBuilds";
import { accountKeyOf, accountStateOf, rileyAccountEntries } from "../sim/account/accountState";
import { initialTierHash } from "../sim/rankings/tierMemory";
import RankingsAccountBar from "../sim/rankings/RankingsAccountBar.vue";
import RankingsCards from "../sim/rankings/RankingsCards.vue";
import RankingsNewcomer from "../sim/rankings/RankingsNewcomer.vue";
import RankingsMemberStrip from "../sim/rankings/RankingsMemberStrip.vue";
import RankingsRotationList from "../sim/rankings/RankingsRotationList.vue";
import { usePlusBar } from "../sim/shell/plusBar";
import "../sim/skittle.css";
import "../sim/skittle-theme.css";

const host = ref<HTMLElement | null>(null);
// the credit line ends this fixed-height page: the Ask button sits above it, off the "My roster rankings" link
const credit = ref<HTMLElement | null>(null);
usePlusBar(credit, { pinned: true });
// each page sets its own tab title (Ryan's #672)
useDocumentTitle(
  "Team rankings — Wuthering Waves Calculator & Optimizer",
  "Riley31415's wuwa_calc team comparison inside Wuthering Tools+: every team's damage per second, solved at fixed or your own account's sequences, weapons and echoes.",
);
const router = useRouter();
const route = useRoute();
// the player's equipped echoes, as the engine's "My build" substat rows (see src/sim/rankings/myBuilds.ts)
const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const { characters } = storeToRefs(characterStore) as unknown as { characters: { value: Record<string, Record<string, unknown>> } };
const myBuilds = computed(() => buildRollsOf(characters.value ?? {}, (inventoryStore.echoes ?? []) as Array<Record<string, unknown>>));
// the Account State (src/sim/account): the `mine` Team Cost runs every member at what the player has set up
const teamStore = useTeamRotationsStore();
const { teams } = storeToRefs(teamStore) as unknown as { teams: { value: Array<Record<string, unknown>> } };
const account = computed(() =>
  accountStateOf(characters.value ?? {}, { echoes: inventoryStore.echoes ?? [], equipped: inventoryStore.equipped ?? {} }, teams.value ?? []),
);
// nobody set up at My account: the ways in, over Riley's table (a phone has them at the top of its cards, RankingsCards.vue)
const phone = useMediaQuery("(max-width: 767px)");
const newcomer = computed(() => !phone.value && !rankingsTeamOpen.value && !account.value.summary.owned && /(^#|&)tc=mine(&|$)/.test(route.hash));
const rileyEntries = computed(() => rileyAccountEntries(account.value));
const registration = computed(() => ({ entries: rileyEntries.value, key: accountKeyOf(rileyEntries.value) }));

onMounted(async () => {
  // a visit with no hash opens on the tier last picked in the bar, else My account once anything is set up (it used
  // to open on Riley's S0R1 table for everyone); his page reads the hash at boot, so it is written first
  // (an entry this page has read before, a reload or Back, opens as it was left)
  const hash = route.hash && openedBefore() ? null : initialTierHash(route.hash, account.value.summary.owned, myBuilds.value.length);
  if (hash) await router.replace({ path: route.path, hash });
  if (host.value) void mountRankings(host.value, router, myBuilds.value, registration.value);
});
watch(() => myBuilds.value.map((b) => `${b.name}:${b.key}`).join(","), () => updateMyBuilds(myBuilds.value));
watch(() => registration.value.key, () => updateAccountState(registration.value));
onBeforeUnmount(() => unmountRankings());
// browser back/forward and nav clicks change the hash without a hashchange event we can rely on
watch(() => route.fullPath, (_now, was) => {
  // "Team rankings" pressed in a menu while the page is open (a push; the bar replaces, and Back goes back): the page as
  // that link opens it from anywhere else. An empty address alone is Riley's S0R1, so the press took My account away
  const hash = window.history.state?.back === was && route.path === "/rankings" ? initialTierHash(route.hash, account.value.summary.owned, myBuilds.value.length) : null;
  if (hash) void router.replace({ path: route.path, hash });
  else onLocationChange();
});
</script>

<style>
/* The page is a fixed-height column (Riley's #app scrolls inside it) matching .contain's own calc (the nav's measured --nav-h / --nav-bottom-h, AppLayout.vue);
   on a phone the dynamic viewport unit follows the browser chrome, so the credit line and the bottom
   of his table are not hidden behind the URL bar. (It used to claim 100vw as well: the Vue root had
   lost its `width: 100%` in the #app → #wt-app rename and shrank to its content - style.css has it.) */
.rankings-page {
  width: 100%;
  max-width: 100%;
  height: calc(100vh - var(--nav-h) - var(--nav-bottom-h) - var(--announce-banner-h, 0px));
  height: calc(100dvh - var(--nav-h) - var(--nav-bottom-h) - var(--announce-banner-h, 0px));
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: oklch(var(--b1));
}
.rankings-newcomer {
  padding: 0.75rem 1.5rem 0;
}
.rankings-credit {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 1.1rem;
  padding: 0.4rem 0.75rem;
  border-top: 1px solid oklch(var(--bc) / 0.1);
  font-size: var(--plus-fs-small);
  color: oklch(var(--bc) / max(0.72, var(--wt-muted))); /* written out: the build lifts src/sim's styles only */
}
.rankings-credit__by {
  margin-inline-start: auto;
}
@media (max-width: 767px) {
  .rankings-credit {
    display: none;
  }
}
/* the bar's Search button opens Riley's aside, which a detail page does not have */
.rankings-page.rankings-page--team [data-test-rankings-search] {
  display: none;
}
/* (2026-12-01) on a phone a team's page drops the chip row too: Main DPS / With / Without filter the list, not this team,
   and the row took 50 px of a page that had a 315 px window for its log */
@media (max-width: 767px) {
  .rankings-page.rankings-page--team .wt-chiprow {
    display: none;
  }
}
.skittle-host {
  flex: 1;
  min-height: 0;
  position: relative;
  overflow: hidden;
}
/* (batch 21, responsive-01) a phone on its side, or any window under about 520 px tall: the fixed-height column left
   Riley's table 96 px under the bar and his filter rows, not one team on screen. Here the page scrolls instead, the
   table keeps one full screen of its own (his scroller inside it), and the credit line steps aside */
@media (max-height: 520px) {
  .rankings-page {
    height: auto;
  }
  .rankings-page .skittle-host {
    flex: none;
    height: calc(100vh - var(--nav-h) - var(--nav-bottom-h));
    height: calc(100dvh - var(--nav-h) - var(--nav-bottom-h));
  }
  .rankings-credit {
    display: none;
  }
}
/* his `html`/`body` rules become `.skittle-root { height: 100vh; … }` after scoping; the host sizes it instead */
.skittle-root {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  margin: 0 !important;
  overflow: hidden !important;
}
.skittle-root #app {
  height: 100% !important;
  overflow: auto !important;
}
</style>
