<template>
  <EmptyState
    account
    compact
    class="wt-rank-new"
    title="Set up your resonators to rank your own teams"
    :text="
      ownedOnly
        ? 'The teams below are not yours yet: they only need the resonators everyone gets, each counted at S6.'
        : 'The teams below are not yours yet: everyone runs at S0 with R1, and the resonators everyone gets at S6.'
    "
    data-test-rankings-newcomer />
</template>

<script setup lang="ts">
// Wuthering Tools+: Team rankings at My account while nobody is set up. Riley's free resonators always make two teams, so
// the list is never empty and a first visitor read them as an own account (batch 36, newcomer-07). A phone has this at the
// top of its list (RankingsCards.vue), a desktop between the bar and Riley's table (RankingsView.vue).
import { computed } from "vue";
import { useRoute } from "vue-router";
import EmptyState from "../ui/EmptyState.vue";

const route = useRoute();
/** the bar's "Teams I can field" (hash `own=0` is off) */
const ownedOnly = computed(() => new URLSearchParams((route.hash ?? "").replace(/^#/, "")).get("own") !== "0");
</script>

<style scoped>
/* inside Riley's page (a phone's cards) the type starts smaller than on the site's own pages */
.wt-rank-new {
  font-size: 1rem;
}
</style>
