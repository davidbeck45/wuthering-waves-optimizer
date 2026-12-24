<template>
  <section class="bt-picker" data-test-build-team-picker>
    <SectionHead title="Your saved teams" :count="rows.length || undefined" />
    <div v-if="!rows.length" class="bt-empty" data-test-build-team-no-teams>
      <p class="font-semibold">No saved team yet</p>
      <p class="text-sm opacity-75">Choose any three of your resonators below, or save a team from Team rankings or on Teams.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <RouterLink to="/rankings" class="plus-btn">Team rankings</RouterLink>
        <RouterLink to="/teams" class="plus-btn">Teams</RouterLink>
      </div>
    </div>
    <ul v-else class="team-rows">
      <li v-for="t in rows" :key="t.id">
        <TeamRow
          :chars="t.chars"
          :main="t.main"
          :title="t.title"
          :full-name="t.name"
          :note="t.note"
          :dps="t.settled && t.dps == null ? undefined : t.dps"
          :to="{ path: '/build-team', query: { team: t.id } }"
          :data-test-build-team-pick="t.name">
          <template v-if="t.last || t.unset.length" #meta>
            <b v-if="t.last" data-test-build-team-last>Last opened</b>
            <span v-if="t.unset.length" class="text-warning">not set up: {{ t.unset.join(", ") }}</span>
          </template>
        </TeamRow>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ "Build it for me" — the saved teams, when the page opens without one: the team last looked at first,
// then the strongest (teamLinks/useTeamRows.ts).
import SectionHead from "../ui/SectionHead.vue";
import TeamRow from "../teamLinks/TeamRow.vue";
import { useTeamRows } from "../teamLinks/useTeamRows";

const { rows } = useTeamRows();
</script>
