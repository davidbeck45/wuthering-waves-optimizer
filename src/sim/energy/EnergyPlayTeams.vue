<template>
  <!-- Wuthering Tools+ batch 8: the teams the player marked "I play this team" (energyPlay.ts) -->
  <section class="en-section" aria-labelledby="en-play" data-test-energy-play>
    <div class="en-section__head">
      <h2 id="en-play" class="en-h2">Teams I play</h2>
      <span v-if="played.length" class="en-section__note">{{ played.length }} {{ played.length === 1 ? "team" : "teams" }}</span>
    </div>
    <p class="text-sm opacity-80" data-test-energy-play-lead>The app reads each member's Energy Regen need from the teams you save and the ones you mark here.</p>
    <p v-if="!played.length" class="text-xs opacity-70" data-test-energy-play-empty>None marked yet: tap "I play this team" on a team under "Other teams you can field".</p>
    <p v-if="refused" class="text-xs text-warning" role="status" data-test-energy-play-refused>This browser would not keep the list: it holds for this visit only.</p>
    <ul v-if="played.length" class="en-list" data-test-energy-play-list>
      <li v-for="t in played" :key="t.key" class="en-list__row" :data-test-energy-play-team="t.key">
        <div class="en-list__team">
          <div class="en-trio" aria-hidden="true">
            <img v-for="id in t.characterIds" :key="id" class="en-trio__face" :src="characterPortraitUrl(id)" alt="" loading="lazy" />
          </div>
          <div class="min-w-0">
            <div class="en-list__name" :title="t.name">{{ teamTitle(t.name, t.characterIds) }}</div>
            <div class="en-list__meta">
              <template v-if="t.energy"><span class="tabular-nums">{{ intText(t.energy.total) }}</span> DPS in wuwa_calc on your echoes · team {{ t.energy.teamKey }}</template>
              <template v-else-if="t.state?.status === 'loading' || !t.state">Measuring…</template>
              <template v-else-if="t.state?.status === 'error'">Could not be measured: {{ t.state.message }}</template>
              <template v-else>Not one of wuwa_calc's compositions: no need can be measured for it</template>
            </div>
          </div>
        </div>
        <div class="en-list__chips">
          <EnergyChip v-for="c in t.checks ?? []" :key="c.characterId" :check="c" :label="shortName(c.characterId)" :character-id="c.characterId" compact clickable @open="emit('open', { view: t, id: c.characterId })" />
          <button type="button" class="btn btn-sm btn-ghost en-play__remove" :aria-label="`Remove ${teamTitle(t.name, t.characterIds)} from the teams I play`" data-test-energy-play-remove @click="remove(t.characterIds)">Remove</button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { characterPortraitUrl } from "../../characters/characters";
import { characterShortName } from "../display/names";
import { teamTitle } from "../display/teamName";
import EnergyChip from "./EnergyChip.vue";
import { intText } from "./energyFormat";
import { useEnergyNeeds, type TeamView } from "./useEnergyNeeds";

// eslint-disable-next-line no-unused-vars -- the parameters of an emit's type
const emit = defineEmits<{ (e: "open", value: { view: TeamView; id: string }): void }>();
const energy = useEnergyNeeds();
const played = computed(() => energy.playedTeams.value);
const shortName = (id: string): string => characterShortName(id);
const refused = ref(false);
function remove(ids: string[]): void {
  refused.value = !energy.unmarkPlayed(ids);
}
</script>

<style scoped>
.en-play__remove {
  min-height: 2.75rem;
}
</style>
