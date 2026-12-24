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
          <TeamFaces class="bt-picker__trio" :ids="t.ids" :size="34" :dots="false" aria-hidden="true" />
          <span class="bt-picker__text">
            <span class="bt-picker__name" :title="t.name">{{ t.title }}</span>
            <span v-if="t.note" class="bt-picker__meta">{{ t.note }}</span>
            <span class="bt-picker__meta">
              <template v-if="t.id === last"><b data-test-build-team-last>Last opened</b> · </template>{{ t.actions ? `${t.actions} actions` : "no rotation yet" }}
              <template v-if="t.unready.length"> · <span class="text-warning">not set up: {{ t.unready.map(characterShortName).join(", ") }}</span></template>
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
import TeamFaces from "../ui/TeamFaces.vue";
import { characterShortName } from "../display/names";
import { teamTitle } from "../display/teamName";
import { twinNote } from "../teamLinks/teamRef";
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
      return { id: t.id as string, name: String(t.name ?? "Team"), title: teamTitle(t.name, ids, null, { owned: owned.value }), note: twinNote(t, props.teams), ids, actions: (t.actions ?? []).length, unready: ids.filter((id) => !props.characters?.[id]?.weapon) };
    })
    .filter((t) => t.ids.length)
    .sort((a, b) => Number(b.id === last) - Number(a.id === last) || a.unready.length - b.unready.length || b.actions - a.actions || a.name.localeCompare(b.name)),
);
</script>
