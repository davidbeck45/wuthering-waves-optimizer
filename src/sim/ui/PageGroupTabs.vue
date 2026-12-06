<template>
  <nav class="plus-seg plus-group" aria-label="Account pages" data-test-page-group>
    <template v-for="p in PAGES" :key="p.id">
      <span v-if="p.id === current" class="plus-seg__item plus-seg__item--on" aria-current="page" :data-test-page-group-item="p.id">{{ p.label }}</span>
      <RouterLink v-else :to="p.to" class="plus-seg__item" :title="p.title" :data-test-page-group-item="p.id">{{ p.label }}</RouterLink>
    </template>
  </nav>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the switch between the three pages that read the account: Account, My roster, Team rankings
// (src/sim/README.md, "The shared page pieces"). It was two scoped copies (.acc-pages, .mr-pages) in columns of
// different widths, so it jumped 80 px between two of its pages, and the third page had none (batch 21 audit,
// consistency-01). One component, in the page header's `nav` slot on all three.
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    current: "account" | "my-rankings" | "rankings";
    /** Team rankings opens on the account's own state; `accountState.rankingsMineHash()` with no names is "#tc=mine" */
    rankingsHash?: string;
  }>(),
  { rankingsHash: "#tc=mine" },
);

const PAGES = computed(() => [
  { id: "account", label: "Account", title: "Your account at a glance", to: "/account" },
  { id: "my-rankings", label: "My roster", title: "Your characters and teams, ranked on your builds", to: "/my-rankings" },
  { id: "rankings", label: "Team rankings", title: "Riley31415's wuwa_calc team table, at your account", to: { path: "/rankings", hash: props.rankingsHash } },
]);
</script>
