<template>
  <div class="plus-stats acc-tiles" data-test-account-tiles>
    <StatTile label="Resonators set up" :value="kpis.owned" :meter="part(kpis.built, kpis.owned)" data-test-account-kpi="characters">
      <template #sub>{{ kpis.built }} with all 5 echoes<span v-if="kpis.characters > kpis.owned" class="acc-tiles__more" data-test-account-kpi-opened>{{ openedOnlyText(kpis.characters - kpis.owned) }}</span></template>
    </StatTile>
    <StatTile label="At S6" :value="kpis.s6" :unit="`of ${kpis.owned}`" :meter="part(kpis.s6, kpis.owned)" data-test-account-kpi="s6">
      <template #sub><span data-test-account-kpi="r5">{{ kpis.r5 }} of {{ kpis.owned }} weapons at R5</span></template>
    </StatTile>
    <!-- "…" until the first team lands: teams are scored after the resonators -->
    <!-- three set-up resonators each; Team rankings, the Tower and Matrix plan also count the ones everyone gets, so
         at 0 the tile leads there (a new account read 0 here and 7 teams there: batch 36, newcomer-04) -->
    <StatTile label="Teams of your own builds" :value="teams ?? '…'" :unit="scoring && teams ? 'so far' : ''" :to="teams === 0 ? { path: '/rankings', hash: rankingsMineHash() } : undefined" data-test-account-kpi="teams">
      <template #sub><span data-test-account-kpi-teams-sub>{{ teams === 0 ? "Team rankings also counts resonators everyone gets" : teamsSubLine(kpis.fieldable, kpis.teamsFieldable) }}</span></template>
    </StatTile>
    <StatTile label="Average Build Score" data-test-account-kpi="score">
      <template v-if="kpis.averageScore !== null">{{ Math.round(kpis.averageScore) }}%</template>
      <template v-else>—</template>
      <span v-if="kpis.averageScore !== null" class="plus-stat__unit">grade {{ grade }}</span>
      <template #sub><span data-test-account-kpi="echoes">{{ kpis.echoes.equipped }} / {{ kpis.echoes.total }} echoes worn</span></template>
    </StatTile>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /account's four tiles (six before batch 31, stretched to 195 px around one number each; the
// weapons at R5 and the echoes worn are now the second line of the tile they belong to).
import { computed } from "vue";
import StatTile from "../ui/StatTile.vue";
import { getGradeForSubstatScorePercent } from "../../echoes/rating";
import { openedOnlyText, rankingsMineHash } from "./accountState";
import { teamsSubLine, type AccountKpis } from "./accountView";

const props = defineProps<{ kpis: AccountKpis; scoring: boolean }>();
const part = (n: number, of: number): number => (of > 0 ? Math.min(1, n / of) : 0);
const teams = computed(() => (props.kpis.trios === null || (props.scoring && !props.kpis.trios) ? null : props.kpis.trios));
const grade = computed(() => getGradeForSubstatScorePercent(props.kpis.averageScore ?? 0).grade);
</script>

<style scoped>
.acc-tiles__more {
  display: block;
}
/* two by two beside the best team, four in a row where they have the width to themselves */
@media (min-width: 1024px) {
  .acc-tiles {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
