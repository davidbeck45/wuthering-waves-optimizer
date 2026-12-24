<template>
  <div class="plus-stack rot-picker" data-test-rotation-picker>
    <PlusPageHeader title="Rotation cue cards" intro="What to press, in order, for any team at your account, with a timer to play along.">
      <template v-if="last" #actions>
        <RouterLink :to="last.path" class="plus-btn plus-btn--primary rot-continue" data-test-rotation-continue>Continue: {{ last.title }}</RouterLink>
      </template>
    </PlusPageHeader>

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
        <ul v-if="mine.length" class="rot-list">
          <TeamRow v-for="t in mine" :key="t.id" :entry="t" data-test-rotation-picker-team />
        </ul>
      </section>

      <section aria-labelledby="rot-stock">
        <SectionHead id="rot-stock" title="Ready-made teams" :count="allStock.length" sub="Played with your own builds where you have the resonator.">
          <template #actions>
            <input v-model="query" type="search" class="input input-bordered rot-search" placeholder="Find a resonator" aria-label="Find a ready-made team by resonator" data-test-rotation-picker-search />
          </template>
        </SectionHead>
        <ul v-if="filteredStock.length" class="rot-list">
          <TeamRow v-for="t in shownStock" :key="t.id" :entry="t" data-test-rotation-picker-stock />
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
// link to its cue card (the fight timeline is a switch there), with the team's DPS once it is known: the energy check's
// kept measurement (useEnergyNeeds), or one run at a time while this list is open, so an opened card waits for one at most.
import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from "vue";
import Notice from "../ui/Notice.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import SectionHead from "../ui/SectionHead.vue";
import SkelRows from "../ui/SkelRows.vue";
import TeamFaces from "../ui/TeamFaces.vue";
import { fmtInt } from "../display/format";
import { TRY_AGAIN } from "../display/terms";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import { RouterLink } from "vue-router";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { characterDisplayName, teamLabel } from "../display/names";
import { teamTierLine, teamTitle } from "../display/teamName";
import type { RileyTeamInfo } from "../engine/rileyRun";
import { loadWuwaCalcTeamPresets } from "../presets";
import { rileyNameOf } from "../rankings/rileyNames";
import { rileyTeamKeysFor } from "../rankings/syncTeams";
import { savedRotationOf } from "../teamLinks/teamLinks";
import { rotationPath } from "./hash";
import { SYNC_HASH, SYNC_QUERY, behindTeams, readHandled, showSyncNotice, type TeamOrigin } from "../syncNotice/syncNotice";
import { olderShown, originOf, stockEntries, type PickerEntry as Entry } from "./pickerTeams";

const props = defineProps<{ teams: RileyTeamInfo[]; blocked: string[]; loading: boolean; error: string | null; hues: Map<string, string>; last: { path: string; title: string } | null }>();
const emit = defineEmits<{ retry: [] }>();

const byKey = computed(() => Object.fromEntries(props.teams.map((t) => [t.key, t.members])));
const rileyName = computed(() => {
  const map = new Map<string, string>();
  for (const t of props.teams) for (const m of t.members) map.set(m.appKey, m.name);
  return map;
});
const runnable = (chars: Array<string | null>): boolean =>
  chars.length === 3 && chars.every((c): c is string => !!c && !props.blocked.includes(c)) && rileyTeamKeysFor(chars, byKey.value).length > 0;
// names as every plus page writes them: "Rover Electro (Male)", never the roster's own "RoverElectroMale"
const nameOf = (key: string): string => characterDisplayName(key);
const titleOf = (chars: string[]): string => teamLabel(chars, chars[0]);

const teamStore = useTeamRotationsStore();
const { teams: saved } = storeToRefs(teamStore) as unknown as { teams: { value: Array<TeamOrigin & { id: string; name: string; characterIds: Array<string | null> }> } };
const hasSaved = computed(() => (saved.value ?? []).length > 0);
/** the "your saved teams are behind" notice is up (My account, Teams): the rows say which teams it means */
const syncDue = computed(() => showSyncNotice(behindTeams(saved.value), readHandled()));
const mine = computed<Entry[]>(() =>
  (saved.value ?? [])
    .filter((t) => runnable(t.characterIds ?? []))
    // the team's one name, with a wuwa_calc name's tier below it; a typed name keeps its members below it
    .map((t) => ({ id: t.id, title: teamTitle(t.name, t.characterIds), subtitle: teamTierLine(t.name) ?? titleOf(t.characterIds as string[]), chars: t.characterIds as string[], origin: originOf(t, syncDue.value) })),
);
const energy = useEnergyNeeds();
const dpsOf = (id: string): number | null => energy.savedTeams.value.find((t) => t.id === id)?.energy?.total ?? null;
let left = false;
onBeforeUnmount(() => (left = true));
let measuring = false;
let again = false;
/** each saved team's DPS, one after the other: a kept one is read at once, and nothing goes on after the list is left */
async function measureMine(): Promise<void> {
  if (measuring) {
    again = true;
    return;
  }
  measuring = true;
  do {
    again = false;
    for (const t of mine.value) {
      if (left) break;
      await energy.measure(t.chars, { teamId: t.id });
    }
  } while (again && !left);
  measuring = false;
}
/** the listed teams without a figure. The account changed (another tab, an import) and more of them are: measured again.
 *  Only a new list started a run, so the figures of the changed resonator's teams went and never came back */
const unread = computed(() => mine.value.filter((t) => !energy.savedTeams.value.find((s) => s.id === t.id)?.state).map((t) => t.id));
watch([() => props.loading, unread], ([, now], [wasLoading, before]) => {
  if (props.loading || props.error) return;
  if (wasLoading !== false || now.some((id) => !before?.includes(id))) void measureMine();
}, { immediate: true });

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

const TeamRow = defineComponent({
  props: { entry: { type: Object as PropType<Entry>, required: true } },
  setup(p) {
    // the hues are keyed by wuwa_calc's names, and a male Rover's key is not in its list: `rileyNameOf` reads both genders
    const hue = (c: string): string => props.hues.get(rileyName.value.get(c) ?? rileyNameOf(c)) ?? "";
    return () => {
      const { chars, title, subtitle, origin, id } = p.entry;
      const dps = origin === undefined ? null : dpsOf(id);
      return h("li", { class: "rot-list__item" }, [
        h(RouterLink, { to: rotationPath(origin === undefined ? { kind: "chars", chars } : savedRotationOf(chars, id, saved.value ?? [])), class: "rot-row", "data-test-rotation-open-cue": "" }, () => [
          h("span", { class: "rot-row__faces" }, [h(TeamFaces, { ids: chars, rings: chars.map(hue), size: 34, dots: false, "aria-hidden": "true" })]),
          h("span", { class: "rot-row__words" }, [
            h("span", { class: "rot-row__name", title }, title),
            // the tier tells two tiers of the same three apart, and a phone has no hover: it wraps, never cut
            subtitle ? h("span", { class: "rot-row__sub", "data-test-rotation-picker-sub": "" }, subtitle) : null,
            origin === undefined
              ? null
              : h("span", { class: "rot-row__meta" }, [
                  h("span", { class: "plus-num", "data-test-rotation-picker-dps": "" }, dps == null ? "\u00a0" : `${fmtInt(dps)} DPS`),
                  origin === "older" && older.value.tags
                    ? h("span", { class: "plus-tag plus-tag--warn", title: "Team rankings has a newer version of this team. The cue card always plays the newest; Sync my teams on Teams updates the saved one.", "data-test-rotation-picker-origin": origin }, "older version")
                    : origin
                      ? h("span", { "data-test-rotation-picker-origin": origin }, "from Team rankings")
                      : null,
                ]),
          ]),
          h("svg", { class: "rot-row__go", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "aria-hidden": "true" }, [h("path", { d: "M9 6l6 6-6 6", "stroke-linecap": "round", "stroke-linejoin": "round" })]),
        ]),
      ]);
    };
  },
});
</script>
