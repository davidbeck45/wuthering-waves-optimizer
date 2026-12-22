<template>
  <section class="bt-picker" data-test-build-team-picker>
    <SectionHead title="Your saved teams" :count="rows.length || undefined" />
    <div v-if="!rows.length" class="bt-empty" data-test-build-team-no-teams>
      <p class="font-semibold">No saved team yet</p>
      <p class="text-sm opacity-75">A saved team is scored on its own rotation. Import one from Team rankings, or make one on Teams.</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <RouterLink to="/rankings" class="plus-btn">Team rankings</RouterLink>
        <RouterLink to="/teams" class="plus-btn">Teams</RouterLink>
      </div>
    </div>
    <ul v-else class="bt-picker__list">
      <li v-for="t in rows" :key="t.id">
        <RouterLink :to="{ path: '/build-team', query: { team: t.id } }" class="bt-picker__row" :data-test-build-team-pick="t.name">
          <span class="bt-picker__trio">
            <CharacterAvatar v-for="id in t.ids" :id="id" :key="id" :size="34" />
          </span>
          <span class="bt-picker__text">
            <PresetNameLabel :name="t.name" :owned="owned" :max-chips="2" />
            <span class="bt-picker__meta">
              <template v-if="t.id === last"><b data-test-build-team-last>Last opened</b> · </template>{{ t.actions ? `${t.actions} actions` : "no rotation yet" }}
              <template v-if="t.unready.length"> · <span class="text-warning">not set up: {{ t.unready.map(characterDisplayName).join(", ") }}</span></template>
            </span>
          </span>
          <span class="bt-picker__go" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ "Build it for me" — the saved teams, set-up ones first, when the page opens without a team.
import { computed } from "vue";
import SectionHead from "../ui/SectionHead.vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import PresetNameLabel from "../display/PresetNameLabel.vue";
import { characterDisplayName } from "../display/names";
import { lastOpenedTeam } from "./useBuildTeam";

/* eslint-disable @typescript-eslint/no-explicit-any */
const props = defineProps<{ teams: any[]; characters: Record<string, any> }>();

const owned = computed(() => Object.keys(props.characters ?? {}));
/** the team this tab last opened a plan for (useBuildTeam.ts): first in the list, marked */
const last = lastOpenedTeam();
const rows = computed(() =>
  (props.teams ?? [])
    .map((t) => {
      const ids = (t.characterIds ?? []).filter(Boolean) as string[];
      return { id: t.id as string, name: String(t.name ?? "Team"), ids, actions: (t.actions ?? []).length, unready: ids.filter((id) => !props.characters?.[id]?.weapon) };
    })
    .filter((t) => t.ids.length)
    .sort((a, b) => Number(b.id === last) - Number(a.id === last) || a.unready.length - b.unready.length || b.actions - a.actions || a.name.localeCompare(b.name)),
);
</script>
