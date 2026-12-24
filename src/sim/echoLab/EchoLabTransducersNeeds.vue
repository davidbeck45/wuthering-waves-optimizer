<template>
  <!-- batch 8, lane `er-teams`: the resonators the read knows no Energy Regen need for, with the team to mark as played -->
  <section v-if="rows.length" class="rounded-box border border-base-300 bg-base-100 p-3 text-sm" aria-labelledby="tdx-needs-title" data-test-tdx-needs>
    <!-- folded on a phone (the tab's `folded`): one line, the list a tap away -->
    <Fold :open="!folded" class="tdx-needs__fold" data-test-tdx-needs-fold>
    <template #title>
      <span id="tdx-needs-title" role="heading" aria-level="3" data-test-tdx-needs-toggle>Which team do you play them in?</span>
      <span class="block text-xs font-normal opacity-80" data-test-tdx-needs-count>{{ rows.length }} {{ rows.length === 1 ? "resonator" : "resonators" }} with no Energy Regen need known · mark teams</span>
    </template>
    <p class="mt-1 text-xs opacity-80" data-test-tdx-needs-lead>
      The app knows no Energy Regen need for {{ rows.length === 1 ? "this resonator" : `these ${rows.length} resonators` }}, so those Energy Regen lines are locked. Mark the team you play
      with each: the app reads the Energy Regen need from it, and this list reads again by itself. A mark here is about that resonator: the other members'
      needs do not change. To say you play a whole team, mark it on the Energy check.
    </p>

    <div v-if="unmeasured" class="mt-2" data-test-tdx-needs-scan>
      <div v-if="scan.status === 'running'" class="grid gap-1" data-test-tdx-needs-scan-progress>
        <div class="flex items-center justify-between gap-2 text-xs">
          <span>Measuring every team your account can field… <span class="tabular-nums">{{ scan.done }} of {{ scan.total || "…" }}</span></span>
          <button type="button" class="btn btn-sm btn-ghost tdx-needs__btn" data-test-tdx-needs-scan-cancel @click="energy.cancelScan?.()">Cancel</button>
        </div>
        <progress class="progress progress-primary w-full" :value="scan.done" :max="scan.total || 1" aria-label="Teams measured"></progress>
      </div>
      <template v-else>
        <p class="text-xs opacity-80">Measure every team your account can field in wuwa_calc: usually a hundred or more, about a tenth of a second each on background workers, so under a minute. The page stays usable meanwhile.</p>
        <button type="button" class="btn btn-sm btn-outline mt-1 tdx-needs__btn" data-test-tdx-needs-scan-start @click="energy.scanAll?.()">Measure the teams I can field</button>
        <p v-if="scan.status === 'error'" class="mt-1 text-xs text-error">Your teams could not be measured. Reload the page to try again.</p>
        <p v-else-if="scan.status === 'cancelled'" class="mt-1 text-xs text-base-content/75">Measuring cancelled.</p>
      </template>
    </div>

    <ul class="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2" data-test-tdx-needs-list>
      <li v-for="r in shownRows" :key="r.id" class="rounded-box border border-base-200 p-2" :data-test-tdx-needs-row="r.id">
        <div class="flex items-start gap-2">
          <img class="tdx-needs__face" :src="portrait(r.id)" alt="" loading="lazy" />
          <div class="min-w-0 flex-1">
            <p class="font-semibold">{{ characterName(r.id) }}</p>
            <p class="text-xs opacity-80">Energy Regen locked on {{ r.echoes }} {{ r.echoes === 1 ? "echo" : "echoes" }}: no need known.</p>
            <template v-if="r.pick">
              <p class="mt-1 text-xs" data-test-tdx-needs-team>
                {{ r.pick.id === r.teams[0]!.id ? "Strongest measured team" : "Picked team" }}: <b>{{ teamText(r.pick) }}</b>,
                <span class="tabular-nums">{{ intText(r.pick.energy?.total) }}</span> damage per second in wuwa_calc at your account.
              </p>
              <p class="text-xs" data-test-tdx-needs-need>
                <template v-if="needOf(r.pick, r.id) == null">That team's loop asks no Energy Regen of {{ characterName(r.id) }}: mark it and those Energy Regen lines count for damage alone, free to re-roll.</template>
                <template v-else>There {{ characterName(r.id) }} needs <b class="tabular-nums">{{ needText(needOf(r.pick, r.id)) }}</b> Energy Regen; the build has <b class="tabular-nums">{{ haveText(haveOf(r.pick, r.id)) }}</b>.</template>
              </p>
              <p v-if="isPlayed(r.pick.characterIds, r.id) && needOf(r.pick, r.id) == null" class="mt-1 text-xs" data-test-tdx-needs-nogate>
                Marked as played. Its loop asks no Energy Regen of {{ characterName(r.id) }}, so those Energy Regen lines now count for damage alone: the ranking is reading the echoes again, and {{ characterName(r.id) }} leaves this list when it has.
              </p>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  class="btn btn-sm tdx-needs__btn"
                  :class="isPlayed(r.pick.characterIds, r.id) ? 'btn-primary' : 'btn-outline'"
                  :aria-pressed="isPlayed(r.pick.characterIds, r.id)"
                  data-test-tdx-needs-play
                  @click="play(r.id, r.pick.characterIds)"
                >
                  {{ isPlayed(r.pick.characterIds, r.id) ? "✓ I play this team" : "I play this team" }}
                </button>
                <label v-if="r.teams.length > 1" class="grid w-full min-w-0 gap-1 text-xs">
                  <span>Another team:</span>
                  <!-- the options are long ("A + B + C · 412,345 damage per second · needs 123.4 % Energy Regen"): a select sizes
                       to its longest option, so it is held to the row's width -->
                  <select class="select select-bordered select-sm w-full min-w-0 max-w-full tdx-needs__btn" :value="r.pick.id" data-test-tdx-needs-select @change="pick(r.id, ($event.target as HTMLSelectElement).value)">
                    <option v-for="t in r.teams" :key="t.id" :value="t.id">{{ optionText(t, r.id) }}</option>
                  </select>
                </label>
              </div>
            </template>
            <p v-else class="mt-1 text-xs opacity-80" data-test-tdx-needs-none>No team with {{ characterName(r.id) }} is measured yet.</p>
          </div>
        </div>
      </li>
    </ul>
    <button v-if="rows.length > LIMIT" type="button" class="btn btn-ghost btn-sm mt-1 w-full tdx-needs__btn" :aria-expanded="showAll" data-test-tdx-needs-more @click="showAll = !showAll">
      {{ showAll ? `Show the first ${LIMIT}` : `Show all ${rows.length} resonators` }}
    </button>

    <div v-if="allable.length > 1" class="mt-2 border-t border-base-200 pt-2" data-test-tdx-needs-all>
      <p class="text-xs opacity-80">This assumes you play each of them in the team that deals the most damage per second at your account among the teams measured. Each mark counts for that resonator only. Change any you play differently on the Energy check.</p>
      <button type="button" class="btn btn-sm btn-outline mt-1 tdx-needs__btn" data-test-tdx-needs-all-btn @click="playAll()">Use the strongest team for all {{ allable.length }}</button>
    </div>
    <p v-if="refused" class="mt-2 text-xs text-warning" role="status" data-test-tdx-needs-refused>This browser would not keep the mark: it holds for this visit only.</p>
    <RouterLink to="/energy" class="link mt-2 inline-block text-xs" data-test-tdx-needs-energy>Teams I play, on the Energy check</RouterLink>
    </Fold>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import Fold from "../ui/Fold.vue";
import type { RerollAdviceResult } from "./rerollAdvice";
import { keptUnknownEr } from "./transducerRank";
import { characterName, portrait } from "./echoLabView";
import { haveText, intText, needText } from "../energy/energyFormat";
import { useEnergyNeeds, type TeamView } from "../energy/useEnergyNeeds";
import { memberIn, strongestTeams } from "./EchoLabTransducersNeedsPick";

const props = defineProps<{
  /** the advice read so far (an advice whose `erNeed` is null was read with no need known) */
  advices: readonly RerollAdviceResult[];
  /** start folded to its one-line summary (the tab passes true on a phone) */
  folded?: boolean;
}>();

const energy = useEnergyNeeds();
// the tab's own mount test stubs the energy check down to its epoch: nothing here may assume more of it
onMounted(() => energy.activate?.());
onBeforeUnmount(() => energy.release?.());

const IDLE = { status: "idle", done: 0, total: 0, message: "" } as const;
const scan = computed(() => energy.scan ?? IDLE);
/** marked as played for this resonator: a mark made here counts for them alone, so a team marked for another resonator
 *  (or for some other members) is not pressed on this row */
const isPlayed = (ids: readonly string[], forId: string): boolean => energy.isPlayed?.(ids, forId) ?? false;
/** per resonator, the team id picked in "Another team" (the strongest otherwise) */
const picked = reactive<Record<string, string>>({});
const refused = ref(false);

const unknown = computed(() => {
  const echoes = new Map<string, number>();
  for (const a of props.advices) if (keptUnknownEr(a).length) echoes.set(a.characterId, (echoes.get(a.characterId) ?? 0) + 1);
  return echoes;
});
const rows = computed(() =>
  [...unknown.value].map(([id, echoes]) => {
    const teams = strongestTeams([...(energy.playedTeams?.value ?? []), ...(energy.checkedTeams?.value ?? [])], id);
    const pick = teams.find((t) => t.id === picked[id]) ?? teams[0] ?? null;
    return { id, echoes, teams, pick };
  }),
);
/** a long list (16 on a real account) stays a few rows tall until asked for: the ranking is below it */
const LIMIT = 3;
const showAll = ref(false);
const shownRows = computed(() => (showAll.value ? rows.value : rows.value.slice(0, LIMIT)));
const unmeasured = computed(() => rows.value.some((r) => !r.pick));
const allable = computed(() => rows.value.filter((r) => r.teams.length && !isPlayed(r.teams[0]!.characterIds, r.id)));

const needOf = (t: TeamView, id: string): number | null => memberIn(t, id)?.need ?? null;
const haveOf = (t: TeamView, id: string): number | null => t.checks?.find((c) => c.characterId === id)?.have ?? energy.haves?.[id] ?? null;
const teamText = (t: TeamView): string => t.characterIds.map(characterName).join(" + ");
const optionText = (t: TeamView, id: string): string => {
  const need = needOf(t, id);
  return `${teamText(t)} · ${intText(t.energy?.total)} damage per second · ${need == null ? "no Energy Regen need" : `needs ${needText(need)} Energy Regen`}`;
};

const pick = (id: string, teamId: string): void => {
  picked[id] = teamId;
};
/** the button is a toggle (aria-pressed): a second press takes the mark off again, as "I play this team" on the Energy
 *  check does. It used to ignore that press, so a mark made here could only be undone on another page */
/** a mark here answers "which team do you play them in?" for this resonator alone (energyPlay.ts `only`): a teammate's
 *  need never moves because of it. A whole-team mark is made on the Energy check. A second press takes it off */
function play(id: string, ids: string[]): void {
  if (isPlayed(ids, id)) {
    refused.value = energy.unmarkPlayed ? !energy.unmarkPlayed(ids, { only: [id] }) : false;
    return;
  }
  refused.value = !energy.markPlayed(ids, { only: [id] });
}
function playAll(): void {
  let kept = true;
  for (const r of allable.value) kept = energy.markPlayed(r.teams[0]!.characterIds, { only: [r.id] }) && kept;
  refused.value = !kept;
}
</script>

<style scoped>
/* the shared fold (ui/Fold.vue): a 44 px row a thumb opens, around a list and not small print */
.tdx-needs__fold > :deep(.plus-fold__sum) {
  min-height: 2.75rem;
}
.tdx-needs__fold > :deep(.plus-fold__body) {
  max-width: none;
  padding: 0;
  font-size: inherit;
  color: inherit;
}
.tdx-needs__face {
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 9999px;
  flex-shrink: 0;
  object-fit: cover;
}
.tdx-needs__btn {
  min-height: 2.75rem;
}
</style>
