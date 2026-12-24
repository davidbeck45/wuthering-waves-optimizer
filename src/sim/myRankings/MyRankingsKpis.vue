<template>
  <div class="plus-stats" data-test-my-rankings-account>
    <StatTile label="Strongest resonator" :value="strongest ? fmtCompact(strongest.damage) : '…'" :sub="strongest ? strongest.name : 'Ranking your roster'" data-test-my-rankings-kpi-best />
    <StatTile label="Resonators set up" :value="summary.owned" :unit="`of ${summary.characters}`" :sub="readySub" data-test-my-rankings-kpi-ready />
    <StatTile label="At S6" :value="summary.s6" :unit="`of ${summary.owned}`" :sub="maxed ? `${maxed} also at weapon R5` : 'None at weapon R5 yet'" />
    <StatTile label="Saved teams ready" :value="summary.teamsFieldable" :unit="`of ${summary.teams}`" sub="Fieldable now" :to="{ path: '/rankings', hash: rankingsMineHash() }" data-test-my-rankings-open-mine />
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — where the account stands, in four tiles: the ranking's own answer first, then the Account State
// (src/sim/account). The state of the figures (ranking, ranked 4 min ago) is the header's RunStatus.
import { computed } from "vue";
import StatTile from "../ui/StatTile.vue";
import { fmtCompact } from "../display/format";
import { rankingsMineHash, type AccountState } from "../account/accountState";

const props = defineProps<{
  account: AccountState;
  /** the highest damage per rotation ranked so far */
  strongest: { name: string; damage: number } | null;
  /** resonators at S6 with their weapon at R5 */
  maxed: number;
}>();
const summary = computed(() => props.account.summary);
const readySub = computed(() => {
  const without = summary.value.characters - summary.value.owned;
  return without > 0 ? `${without} without a weapon` : "Everyone has a weapon";
});
</script>

<style scoped>
/* on a phone the ranking itself stands here: the first tile is its first row, the next two are My account's own tiles,
   and the teams tile's way to Team rankings is the button over Teams (batch 36, account-10) */
@media (max-width: 767px) {
  .plus-stats {
    display: none;
  }
}
</style>
