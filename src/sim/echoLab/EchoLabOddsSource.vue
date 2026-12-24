<template>
  <p class="text-xs text-base-content/75" data-test-echo-lab-odds-source>
    Odds of the stats and their values: <a class="plus-link" :href="ODDS_SOURCE.url" target="_blank" rel="noopener noreferrer">{{ ODDS_SOURCE.label }}</a> ({{ ODDS_SOURCE.date }}).
  </p>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab: where the substat odds come from, one line under every text that uses them.
import { ODDS_SOURCE } from "./rolls";
</script>
