<template>
  <div class="plus-stack rot-picker" data-test-rotation-picker>
    <PlusPageHeader title="Rotation cue cards" intro="What to press, in order, for any team at your account, with a timer to play along." />

    <div v-if="loading" class="plus-stack plus-stack--item" data-test-rotation-picker-loading>
      <p class="plus-section-sub" role="status">Reading the list of teams…</p>
      <SkelRows :rows="6" avatar />
    </div>
    <Notice v-else-if="error" tone="error" title="The list of teams did not load" :summary="error" actions-always>
      <template #actions>
        <button type="button" class="plus-btn" data-test-rotation-picker-retry @click="emit('retry')">{{ TRY_AGAIN }}</button>
      </template>
    </Notice>

    <template v-else>
      <section aria-labelledby="rot-mine">
        <SectionHead id="rot-mine" title="Your teams" :count="mine.length || null" />
        <!-- no saved team at all is not "none of them fits" (batch 21 teamtools-08) -->
        <p v-if="!mine.length && !hasSaved" class="plus-section-sub" data-test-rotation-picker-no-teams="none">
          No saved teams yet: open one of the ready-made teams below, or save one from
          <RouterLink to="/rankings" class="plus-link">Team rankings</RouterLink>.
        </p>
        <p v-else-if="!mine.length" class="plus-section-sub" data-test-rotation-picker-no-teams="unfit">
          wuwa_calc has no rotation for any of your saved teams. Save one from
          <RouterLink to="/rankings" class="plus-link">Team rankings</RouterLink>, or open one of the ready-made teams below.
        </p>
        <p v-if="older.line" class="plus-section-sub rot-older" data-test-rotation-picker-older>
          {{ older.line }}
          <RouterLink :to="{ path: '/rankings', query: { [SYNC_QUERY]: '1' }, hash: SYNC_HASH }" class="plus-link">Sync my teams</RouterLink>
        </p>
        <ul v-if="mine.length" class="team-rows">
          <li v-for="t in mine" :key="t.id" data-test-rotation-picker-team>
            <TeamRow
              :chars="t.chars"
              :main="t.main"
              :title="t.title"
              :full-name="t.name"
              :note="t.note || t.members"
              :dps="t.settled && t.dps == null ? undefined : t.dps"
              :to="rotationPath(savedRotationOf(t.chars, t.id, saved))"
              :note-attrs="{ 'data-test-rotation-picker-sub': '' }"
              :dps-attrs="{ 'data-test-rotation-picker-dps': '' }"
              data-test-rotation-open-cue>
              <template #meta>
                <b v-if="t.last" data-test-team-last>Last opened</b>
                <span v-if="t.origin === 'older' && older.tags" class="plus-tag plus-tag--warn" title="Team rankings has a newer version of this team. The cue card always plays the newest; Sync my teams on Teams updates the saved one." data-test-rotation-picker-origin="older">older version</span>
              </template>
            </TeamRow>
          </li>
        </ul>
      </section>

      <section aria-labelledby="rot-stock">
        <SectionHead id="rot-stock" title="Ready-made teams" :count="allStock.length" sub="Played with your own builds where you have the resonator.">
          <template #actions>
            <input v-model="query" type="search" class="input input-bordered rot-search" placeholder="Find a resonator" aria-label="Find a ready-made team by resonator" data-test-rotation-picker-search />
          </template>
        </SectionHead>
        <ul v-if="filteredStock.length" class="team-rows">
          <li v-for="t in shownStock" :key="t.id" data-test-rotation-picker-stock>
            <TeamRow :chars="t.chars" :title="t.title" :to="rotationPath({ kind: 'chars', chars: t.chars })" data-test-rotation-open-cue />
          </li>
        </ul>
        <p v-else class="plus-section-sub" role="status">No ready-made team with “{{ query }}”.</p>
        <button v-if="filteredStock.length > shownStock.length" type="button" class="plus-btn mt-3" data-test-rotation-picker-all @click="showAll = true">Show all {{ filteredStock.length }}</button>
        <p class="plus-section-sub mt-3">
          Any other team: open it on <RouterLink to="/rankings" class="plus-link">Team rankings</RouterLink> and press <b>Rotation</b>.
        </p>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /rotation without a team: the saved teams wuwa_calc can play, then its ready-made ones. A row is one
// link to its cue card (the fight timeline is a switch there), drawn, measured and ordered as every team list is
// (teamLinks/useTeamRows.ts): one run at a time while this list is open, so an opened card waits for one at most.
import { computed, onMounted, ref, shallowRef } from "vue";
import Notice from "../ui/Notice.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import SectionHead from "../ui/SectionHead.vue";
import SkelRows from "../ui/SkelRows.vue";
import { TRY_AGAIN } from "../display/terms";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { characterDisplayName, teamLabel } from "../display/names";
import { isGeneratedName } from "../display/teamName";
import type { RileyTeamInfo } from "../engine/rileyRun";
import { loadWuwaCalcTeamPresets } from "../presets";
import { rileyTeamKeysFor } from "../rankings/syncTeams";
import { savedRotationOf } from "../teamLinks/teamLinks";
import TeamRow from "../teamLinks/TeamRow.vue";
import { useTeamRows } from "../teamLinks/useTeamRows";
import { rotationPath } from "./hash";
import { keptNotice } from "../syncNotice/keptNotice";
import { SYNC_HASH, SYNC_QUERY, readHandled, type TeamOrigin } from "../syncNotice/syncNotice";
import { olderShown, originOf, stockEntries, type PickerEntry as Entry } from "./pickerTeams";

const props = defineProps<{ teams: RileyTeamInfo[]; blocked: string[]; loading: boolean; error: string | null }>();
const emit = defineEmits<{ retry: [] }>();

const byKey = computed(() => Object.fromEntries(props.teams.map((t) => [t.key, t.members])));
const runnable = (chars: Array<string | null>): boolean =>
  chars.length === 3 && chars.every((c): c is string => !!c && !props.blocked.includes(c)) && rileyTeamKeysFor(chars, byKey.value).length > 0;
// names as every plus page writes them: "Rover Electro (Male)", never the roster's own "RoverElectroMale"
const nameOf = (key: string): string => characterDisplayName(key);
const titleOf = (chars: string[]): string => teamLabel(chars, chars[0]);

const { teams: savedTeams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: Array<TeamOrigin & { id: string; name: string; characterIds: Array<string | null> }> } };
const saved = computed(() => savedTeams.value ?? []);
const hasSaved = computed(() => saved.value.length > 0);
/** the "your saved teams are behind" notice is up (My account, Teams): the rows say which teams it means */
const syncDue = computed(() => keptNotice(saved.value, useCharacterStore().characters, readHandled()) !== null);
const { rows } = useTeamRows({ keep: (t) => runnable(t.characterIds ?? []), ready: () => !props.loading && !props.error });
const mine = computed(() =>
  // a typed name keeps its members below it
  rows.value.map((t) => ({ ...t, members: isGeneratedName(t.name) ? "" : titleOf(t.chars), origin: originOf(t.team, syncDue.value) })),
);

// the stock compositions under the keys this account plays: a male Rover for the female key the presets carry
// (pickerTeams.ts). Read again when the account changes, so a Rover set up in another tab is theirs from the next visit on
const { characters } = storeToRefs(useCharacterStore()) as unknown as { characters: { value: Record<string, any> } };
const presets = shallowRef<Awaited<ReturnType<typeof loadWuwaCalcTeamPresets>>>([]);
const stock = computed<Entry[]>(() => stockEntries(presets.value, characters.value));
onMounted(async () => {
  try {
    presets.value = await loadWuwaCalcTeamPresets();
  } catch {
    presets.value = [];
  }
});
const query = ref("");
const showAll = ref(false);
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const older = computed(() => olderShown(mine.value));
const allStock = computed(() => stock.value.filter((e) => runnable(e.chars)));
const filteredStock = computed(() => {
  const q = norm(query.value);
  return allStock.value.filter((e) => !q || e.chars.some((c) => norm(nameOf(c)).includes(q) || norm(c).includes(q)));
});
const shownStock = computed(() => (showAll.value || query.value ? filteredStock.value : filteredStock.value.slice(0, 18)));
</script>
