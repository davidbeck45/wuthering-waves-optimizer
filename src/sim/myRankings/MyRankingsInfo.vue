<template>
  <Fold card data-test-my-rankings-info>
    <ul class="mr-info__list">
      <li v-if="ranking" data-test-my-rankings-scope>
        This ranking: {{ fmtInt(rotations) }} rotations and {{ fmtInt(ranking.teams.length) }} teams, worked out {{ fmtDateTime(ranking.computedAt) }}<template v-if="ranking.teamsSkipped">.
        {{ plural(ranking.teamsSkipped, "team") }} left out: no actions, or a member not set up</template>.
      </li>
      <li>Every resonator with a weapon is run through <b>this app's own calculator on your real build</b>: weapon, echoes, sequence and buffs as you have them set up.</li>
      <li>Your saved rotations, the curated ones and wuwa_calc's are all tried, and <b>the best one counts</b>. The figure is the {{ DMG_ROT_LONG }}.</li>
      <li>A wuwa_calc rotation is made for a certain sequence and rank. That is how it is played, not what you own: the damage is always worked out on your build.</li>
      <li>Teams: your saved teams with actions, plus the curated and wuwa_calc teams whose three members you have. With "Team buffs from members" on, buffs come from the real members and their builds; off, from each resonator's Team Buffs panel.</li>
      <li>Enemy: <b>level 100, 20% resistance</b>, the target wuwa_calc's rankings use, so the figures compare.</li>
      <li><b>Next upgrade</b> is the resonator's own damage with the next sequence, or with their weapon at R5, on the same rotation.</li>
      <li><b>Build</b> grades the substats on the echoes worn, the same Build Score as on My account. A * means fewer than five echoes, or lines not revealed yet.</li>
    </ul>
  </Fold>
</template>

<script setup lang="ts">
// Wuthering Tools+ — how the ranking is worked out, at the foot of /my-rankings.
import { computed } from "vue";
import Fold from "../ui/Fold.vue";
import { DMG_ROT_LONG } from "../display/terms";
import { fmtDateTime, fmtInt } from "../display/format";
import type { RosterRanking } from "./rankRoster";

const props = defineProps<{ ranking: RosterRanking | null }>();
const rotations = computed(() => props.ranking?.characters.reduce((n, c) => n + c.rotationsEvaluated, 0) ?? 0);
const plural = (n: number, one: string): string => `${fmtInt(n)} ${one}${n === 1 ? "" : "s"}`;
</script>

<style scoped>
.mr-info__list {
  display: grid;
  gap: 0.45rem;
  padding-left: 1.1rem;
  list-style: disc;
}
</style>
