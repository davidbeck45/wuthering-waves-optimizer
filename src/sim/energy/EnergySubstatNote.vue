<template>
  <p class="en-ui en-subnote" :data-test-energy-substat-note="er?.reason ?? 'pending'">
    <template v-if="!er"><span class="plus-spin" aria-hidden="true"></span> Reading the Energy Regen this build needs…</template>
    <template v-else-if="er.reason === 'floor' && er.floor">
      <template v-if="check && check.status === 'short'">
        This build has {{ haveText(er.have) }} Energy Regen and needs <b>{{ needText(er.floor.need) }}</b> ({{ whereText }}). Rolls count until it gets there.
      </template>
      <template v-else-if="check && check.status === 'unknown'">
        Needs <b>{{ needText(er.floor.need) }}</b> Energy Regen ({{ whereText }}). This build's own could not be read, so it counts as enough.
      </template>
      <template v-else>
        This build has {{ haveText(er.have) }} Energy Regen and needs <b>{{ needText(er.floor.need) }}</b> ({{ whereText }}). More adds nothing on this rotation.
      </template>
      {{ " " }}<RouterLink to="/energy" class="plus-link whitespace-nowrap">Energy check</RouterLink>
    </template>
    <template v-else-if="er.reason === 'noTeam'">
      Energy Regen reads 0 here: {{ who }} is in no team you saved or play. <RouterLink to="/energy" class="plus-link">Mark a team on Energy check</RouterLink>
    </template>
    <template v-else-if="er.reason === 'noGate'">
      Energy Regen reads 0 here: {{ who }}'s Liberation costs no energy in the teams you saved or play.
    </template>
    <template v-else>
      Energy Regen reads 0 here: {{ who }}'s teams could not be measured, so keep what the rotation needs. <RouterLink to="/energy" class="plus-link whitespace-nowrap">Energy check</RouterLink>
    </template>
  </p>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the line under a substat-weights panel saying how Energy Regen was weighed: as a floor up to the
// character's worst need among the saved teams (energySubstats.ts), or why it still reads 0.
import { computed } from "vue";
import { sameKit } from "../rankings/rileyNames";
import { haveText, nameOf, needText } from "./energyFormat";
import { checkOf } from "./energyNeed";
import type { ErFloorScorer } from "./energySubstats";
import "./energy.css";

const props = defineProps<{ er: ErFloorScorer | null; characterId: string }>();
const who = computed(() => nameOf(props.characterId));
const check = computed(() => (props.er?.floor ? checkOf(props.er.floor.need, props.er.have) : null));
const teamText = computed(() => {
  const ids = (props.er?.floor?.team.characterIds ?? []).filter((id) => !sameKit(id, props.characterId));
  return ids.length ? `the team with ${ids.map((id) => nameOf(id)).join(" + ")}` : "the team";
});
/** where the floor comes from: the loop of the saved team that asks most, or the kit's own minimum in wuwa_calc (a kit
 *  that turns Energy Regen into buffs — Shorekeeper, Mornye — so its weights may already value ER on their own) */
const whereText = computed(() =>
  props.er?.floor?.setBy === "kit" ? `the kit turns Energy Regen into buffs` : `in ${teamText.value}`,
);
</script>

<style scoped>
.en-subnote {
  font-size: var(--plus-fs-small);
  line-height: 1.5;
  color: var(--en-ink-2);
}
</style>
