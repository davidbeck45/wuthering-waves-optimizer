<template>
  <EmptyState :title="title" :text="text" account data-test-my-rankings-empty />
</template>

<script setup lang="ts">
// Wuthering Tools+ — /my-rankings (and /account, /weapons) with nothing to rank: the shared empty state with a new
// player's three first steps (src/sim/ui/EmptyState.vue), one wording and one destination on every page (batch 21
// audit, shell-03, account-15, consistency-02, copy-10). This file stays for the pages that mount it by name and for
// its data-test-my-rankings-empty hook; the steps are `[data-test-empty-way]` (echoes, build, restore).
import EmptyState from "../ui/EmptyState.vue";

withDefaults(defineProps<{ title?: string; text?: string }>(), {
  title: "Rank the resonators and teams you have built",
  text: "Nothing to rank yet: no resonator has a weapon equipped. Add your echoes and set someone up, and every resonator and team is ranked on the build they wear.",
});
</script>
