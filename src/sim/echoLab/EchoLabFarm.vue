<template>
  <section class="space-y-3" data-test-echo-lab-farm>
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="text-base font-semibold">Farm next</h2>
      <EchoLabPopover id="farm" label="How Farm next is worked out" align="left">
        <p data-test-echo-lab-farm-intro>What a new echo at +25 would add to each slot, against the one worn there now.</p>
        <p data-test-echo-lab-farm-odds>Each gain is for an echo that drops with the main stat shown. How often one does stands under it, from {{ fmtInt(MAIN_STATS_SOURCE.logged) }} echoes players logged in 2025; how many of a claim's echoes are Cost 3 or Cost 1 nobody has published, so there is no number of days.</p>
        <p>For every slot of each built resonator (a weapon and five echoes), every echo the slot could take is tried: the slot's cost, another copy of the main echo in the main slot, a Sonata that keeps every set bonus the build has, and each main stat that cost can roll. The calculator scores each one on the resonator's best rotation.</p>
        <p>The best one is then rolled out as a new echo levelled to +25: each of the 13 substats at every value it can roll is scored exactly on that echo, and five lines are put together over 20,000 seeded tries.</p>
        <p><b>Own gain</b> and <b>team gain</b> count a try only when the new echo beats the one there now. The team figure re-scores the resonator's strongest team you can field, as My account does.</p>
        <ul class="list-disc space-y-1 pl-4">
          <li v-for="a in assumptions" :key="a">{{ a }}</li>
        </ul>
        <EchoLabOddsSource />
        <EchoLabCostSource />
      </EchoLabPopover>
    </div>

    <!-- progress / idle / error -->
    <div v-if="status.running" class="rounded-box border border-primary/40 bg-base-100 px-4 py-3" data-test-echo-lab-farm-progress>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="loading loading-spinner loading-sm text-primary"></span>
        <span class="text-sm font-medium">{{ phaseLabel(status.progress?.phase) }}</span>
        <span v-if="status.progress?.label" class="truncate text-xs text-base-content/75">{{ progressName(status.progress.label) }}</span>
        <span v-if="status.progress" class="ml-auto font-mono text-xs tabular-nums text-base-content/75">{{ status.progress.done }} / {{ status.progress.total }}</span>
      </div>
      <div v-if="status.progress" class="mt-2 h-1.5 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
        <div class="h-full rounded-full bg-primary transition-[width] duration-200" :style="{ width: `${Math.round((status.progress.done / (status.progress.total || 1)) * 100)}%` }"></div>
      </div>
    </div>
    <div v-if="!result && !status.running && !status.error" class="flex flex-wrap items-center gap-2 text-sm" data-test-echo-lab-farm-idle>
      <span class="opacity-70">Not worked out for this account yet.</span>
      <button type="button" class="btn btn-sm" data-test-echo-lab-farm-run @click="emit('run', false)">Work it out</button>
    </div>
    <WorkFailed v-if="status.error" what="Farm next" :error="status.error" data-test-echo-lab-farm-error @again="emit('run', true)" />

    <template v-if="result">
      <!-- filter and order -->
      <div class="flex flex-wrap items-end gap-x-4 gap-y-2" data-test-echo-lab-farm-controls>
        <label class="form-control min-w-0 max-sm:w-full sm:w-60">
          <span class="label-text pb-1 text-xs font-semibold">Resonator</span>
          <select ref="characterSelect" v-model="characterFilter" class="select select-sm select-bordered w-full min-w-0" data-test-echo-lab-farm-character>
            <option value="all">Every resonator ({{ result.rows.length }} slots)</option>
            <option v-for="c in characters" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <div class="min-w-0 max-sm:w-full">
          <div id="farm-sort-label" class="pb-1 text-xs font-semibold">Rank by</div>
          <div class="el-seg grid grid-cols-2 max-sm:w-full sm:inline-flex" role="group" aria-labelledby="farm-sort-label">
            <button
              v-for="o in sortOptions"
              :key="o.value"
              type="button"
              class="el-seg__btn"
              :class="{ 'el-seg__btn--on': sortBy === o.value }"
              :aria-pressed="sortBy === o.value"
              :data-test-echo-lab-farm-sort="o.value"
              @click="sortBy = o.value">
              {{ o.label }}
            </button>
          </div>
        </div>
      </div>
      <div v-if="places.length || little.length" class="farm-folds">
        <EchoLabFarmPlaces v-if="places.length" :places="places" :by="sortBy" />
        <!-- the builds to leave alone -->
        <Fold v-if="characterFilter === 'all' && little.length" title="Little left to gain" :note="`${little.length} of ${characters.length} builds`" data-test-echo-lab-farm-little>
          <p>
            A new echo would add less than {{ pct(LITTLE_LEFT) }} a try to {{ little.length === 1 ? "this build" : "each of these" }}{{ sortBy === "team" ? ", counted by team gain where it is worked out and by own gain elsewhere" : ", counted by own gain" }}. Another set could still be better: the Set lab tries them.
          </p>
          <div class="flex flex-wrap gap-1.5">
            <button v-for="r in little" :key="r.characterId" type="button" class="plus-chip" :data-test-echo-lab-farm-little-pick="r.characterId" @click="pick(r.characterId)">{{ characterName(r.characterId) }}</button>
          </div>
        </Fold>
      </div>
      <p v-if="pickedLittle" class="plus-prose text-xs" data-test-echo-lab-farm-little-one>
        <b>Little left to gain.</b> {{ littleLeftText(pickedLittle, characterName(pickedLittle.characterId), sortBy) }}
        <RouterLink :to="{ path: '/echo-lab', query: { tab: 'sets', character: pickedLittle.characterId } }" class="plus-link">See if another set is better</RouterLink>
      </p>
      <p class="text-xs text-base-content/75" data-test-echo-lab-farm-try>
        One try is a new 5★ echo levelled to +25: <b>{{ tryCost.tuners }} Tuners</b>, {{ compact(tryCost.exp) }} Echo EXP and {{ compact(tryCost.shellCredits) }} Shell Credits.
      </p>

      <ol class="grid grid-cols-1 items-start gap-2 lg:grid-cols-2" data-test-echo-lab-farm-rows>
        <template v-for="(row, i) in shown" :key="row.key">
          <li v-if="sortBy === 'team' && i === firstWithoutTeam && i > 0" class="col-span-full pt-2" data-test-echo-lab-farm-divider>
            <h3 class="text-sm font-semibold">Without a team figure yet</h3>
            <p class="text-xs text-base-content/75">Ranked by their own gain. A slot whose resonator can field a team gets its figure when you press "Work it out"; the others say why there is none.</p>
          </li>
          <li class="farm-card rounded-box border bg-base-100 px-4 py-3 max-sm:px-3" :class="i === 0 ? 'border-primary/50' : 'border-base-300'" :data-test-echo-lab-farm-row="row.key">
            <!-- who, which slot -->
            <div class="flex min-w-0 items-center gap-3">
              <span class="grid size-7 shrink-0 place-items-center rounded-full bg-base-200 font-mono text-sm font-bold tabular-nums"><span class="sr-only">Rank </span>{{ i + 1 }}</span>
              <img :src="portrait(row.characterId)" :alt="characterName(row.characterId)" class="el-portrait size-9" loading="lazy" />
              <div class="min-w-0 flex-1 leading-tight">
                <div class="truncate font-semibold">{{ characterName(row.characterId) }}</div>
                <div class="text-xs text-base-content/75">{{ slotLabel(row.slot) }} · Cost {{ row.target.cost }}</div>
              </div>
              <span v-if="i === 0" class="el-chip el-chip--keep shrink-0" data-test-echo-lab-farm-first>Farm first</span>
            </div>

            <!-- what to farm, and what is there now -->
            <div class="mt-2 rounded-lg bg-base-200 px-3 py-2" data-test-echo-lab-farm-target>
              <div class="text-xs font-semibold text-base-content/80">Farm</div>
              <div class="flex min-w-0 items-center gap-1.5 font-semibold">
                <img v-if="!row.target.anySet && setIcon(row.target.set)" :src="setIcon(row.target.set)!" alt="" class="size-4 shrink-0" loading="lazy" />
                <span data-test-echo-lab-farm-main>{{ targetMainText(row.target) }}</span>
              </div>
              <div class="text-sm" data-test-echo-lab-farm-set>{{ targetSetText(row.target) }}</div>
              <div v-if="!row.target.anySet && row.target.species.length" class="text-xs text-base-content/75">
                {{ row.slot === 0 ? "Another copy of" : "Echoes:" }} {{ speciesText(row.target.species.map(echoName)) }}
              </div>
              <div v-if="whereFor(row)" class="mt-1 text-sm font-medium" data-test-echo-lab-farm-where>{{ whereFor(row)!.text }}</div>
              <div class="text-xs text-base-content/75" data-test-echo-lab-farm-share>{{ oddsText(row) }}</div>
              <div class="mt-1 text-xs text-base-content/75" data-test-echo-lab-farm-now>
                In the slot now: {{ echoName(row.current.echo) }} · {{ mainLabel(row.current.main) }}<template v-if="!row.sameAsCurrent"> · {{ setLabel(row.current.set) }}</template>
                <template v-if="row.current.lines < 5"> ({{ row.current.lines }} of 5 lines)</template>
              </div>
            </div>

            <!-- the numbers -->
            <dl class="farm-stats mt-2">
              <div data-test-echo-lab-farm-team>
                <dt>Team gain per try</dt>
                <dd>
                  <template v-if="row.team">
                    <span class="font-mono font-bold tabular-nums" :class="row.team.expectedGain > 0 ? 'el-up' : ''" data-test-echo-lab-farm-team-gain>{{ signedPct(row.team.expectedGain, 2) }}</span>
                    <span class="block text-xs text-base-content/75">+{{ compact(row.team.expectedDamage) }} team damage per rotation</span>
                  </template>
                  <template v-else-if="teamState(row) === 'running'">
                    <span class="inline-flex items-center gap-1.5 text-xs"><span class="loading loading-spinner loading-xs"></span>Working it out</span>
                    <span class="block text-xs text-base-content/75">on the strongest team</span>
                  </template>
                  <template v-else-if="row.teamPending && teamError(row)">
                    <button type="button" class="btn btn-xs" :data-test-echo-lab-farm-team-run="row.key" @click="emit('team', row.characterId, row.slot)">{{ TRY_AGAIN }}</button>
                    <span class="block text-xs text-base-content/75" data-test-echo-lab-farm-team-note>{{ teamError(row) }}</span>
                  </template>
                  <template v-else-if="row.teamPending">
                    <button type="button" class="btn btn-xs" :data-test-echo-lab-farm-team-run="row.key" @click="emit('team', row.characterId, row.slot)">Work it out</button>
                    <span class="block text-xs text-base-content/75">on the strongest team (a few seconds)</span>
                  </template>
                  <template v-else>
                    <span class="font-semibold opacity-70">No figure</span>
                    <span class="block text-xs text-base-content/75" data-test-echo-lab-farm-team-note>{{ row.teamNote ?? "not in a team of three set-up resonators" }}</span>
                  </template>
                </dd>
              </div>
              <div>
                <dt>Own gain per try</dt>
                <dd>
                  <span class="font-mono font-bold tabular-nums" :class="row.expectedGain > 0 ? 'el-up' : ''" data-test-echo-lab-farm-gain>{{ signedPct(row.expectedGain, 2) }}</span>
                  <span class="block text-xs text-base-content/75">+{{ compact(row.expectedDamage) }} damage per rotation</span>
                </dd>
              </div>
              <div>
                <dt>Chance a new one beats yours (own gain)</dt>
                <dd>
                  <span class="font-mono font-bold tabular-nums" data-test-echo-lab-farm-chance>{{ chanceText(row) }}</span>
                  <span class="block text-xs text-base-content/75">{{ triesText(row.triesPerWin) }}</span>
                </dd>
              </div>
              <div>
                <dt>Cost of one that beats yours</dt>
                <dd>
                  <template v-if="row.triesPerWin !== null">
                    <span class="font-mono font-bold tabular-nums" data-test-echo-lab-farm-cost>{{ winCost(row).tuners }} Tuners</span>
                    <span class="block text-xs text-base-content/75">and {{ compact(winCost(row).exp) }} EXP, on average: every try to +25, failed ones fed back</span>
                  </template>
                  <template v-else>
                    <span class="font-semibold opacity-70" data-test-echo-lab-farm-cost>—</span>
                    <span class="block text-xs text-base-content/75">no try beats it</span>
                  </template>
                </dd>
              </div>
            </dl>

            <button
              type="button"
              class="btn btn-ghost btn-xs mt-1 -ml-2"
              :aria-expanded="open.has(row.key)"
              :aria-controls="`farm-detail-${i}`"
              :data-test-echo-lab-farm-details="row.key"
              @click="toggle(row.key)">
              {{ open.has(row.key) ? "Hide details" : "Details and other main stats" }}
            </button>
            <div v-if="open.has(row.key)" :id="`farm-detail-${i}`" class="mt-1 space-y-2 border-t border-base-300 pt-2 text-xs" :data-test-echo-lab-farm-detail="row.key">
              <p>
                Scored on <b>{{ rotationTitle(row.rotationName) }}</b>: {{ compact(row.base) }} average damage per rotation now.
                <template v-if="row.team"> Team: {{ teamTitle(row.team.teamName) }}, {{ compact(row.team.base) }} team damage per rotation; {{ pct(row.team.pGain, 0) }} of tries lift it.</template>
              </p>
              <p data-test-echo-lab-farm-spread>
                If you always kept the new echo, its damage change would run from <b>{{ signedPct(row.p10, 1) }}</b> (1 try in 10 does worse) to <b>{{ signedPct(row.p90, 1) }}</b> (1 in 10 does better), {{ signedPct(row.p50, 1) }} in the middle.
                The main stat and set alone, before any substat: {{ signedPct(row.mainOnlyGain, 1) }}.
              </p>
              <div v-if="row.alternatives.length">
                <div class="font-semibold">Other main stats for this slot, if one drops instead</div>
                <ul class="mt-1 grid grid-cols-1 gap-1" data-test-echo-lab-farm-alts>
                  <li v-for="a in row.alternatives" :key="`${a.main}|${a.set}|${a.anySet}`" class="farm-alt" :data-test-echo-lab-farm-alt="a.main">
                    <span class="min-w-0">
                      <span class="font-medium">{{ mainLabel(a.main) }}</span>
                      <span v-if="altSet(row, a)" class="opacity-70"> · {{ altSet(row, a) }}</span>
                    </span>
                    <span v-if="a.blocked" class="opacity-70">not offered: {{ blockedText(a) }}</span>
                    <span v-else class="text-right tabular-nums">
                      <template v-if="a.expectedGain !== null">{{ signedPct(a.expectedGain, 2) }} per try · </template>{{ signedPct(a.mainOnlyGain ?? 0, 1) }} before substats
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </li>
        </template>
      </ol>
      <div v-if="sorted.length > shown.length" class="flex justify-center">
        <button type="button" class="btn btn-sm" data-test-echo-lab-farm-more @click="limit += PAGE">Show {{ Math.min(PAGE, sorted.length - shown.length) }} more of {{ sorted.length - shown.length }}</button>
      </div>
      <p class="text-xs text-base-content/75" data-test-echo-lab-farm-source>
        Places: <a :href="PLACES_SOURCE.url" target="_blank" rel="noopener noreferrer" class="plus-link">{{ PLACES_SOURCE.name }}</a>, read {{ fmtDate(PLACES_SOURCE.date) }}. Main stats and what a claim gives: {{ fmtInt(MAIN_STATS_SOURCE.logged) }} echoes and {{ fmtInt(YIELDS.tacet.claims) }} claims players logged in 2025 (<a :href="MAIN_STATS_SOURCE.url" target="_blank" rel="noopener noreferrer" class="plus-link">{{ MAIN_STATS_SOURCE.name }}</a>).
      </p>
      <p v-if="result.skipped.length" class="text-xs text-base-content/75" data-test-echo-lab-farm-skipped>
        Left out: <span v-for="(s, i) in result.skipped" :key="`${s.characterId}|${s.slot}`">{{ characterName(s.characterId) }} {{ slotLabel(s.slot).toLowerCase() }} ({{ s.reason }}){{ i < result.skipped.length - 1 ? ", " : "" }}</span>
      </p>
    </template>
  </section>
</template>

<script lang="ts">
/** the resonator picked, for this page visit: the way to the Set lab and Back must not lose it */
let lastPicked = "all";
</script>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — the "Farm next" tab: one ranked list across the account of the echo to farm for every
// slot of every five-echo build (farmNext.ts in the worker), by expected team gain where it is exact and own gain after,
// with a character filter; a pending team figure is worked out on request. The page only sorts and words the numbers.
import { computed, nextTick, ref, watch } from "vue";
import { TRY_AGAIN } from "../display/terms";
import type { JobStatus } from "./useEchoLab";
import { rotationTitle } from "../anatomy/anatomyView";
import { teamTitle } from "../display/teamName";
import { fmtDate } from "../display/format";
import EchoLabCostSource from "./EchoLabCostSource.vue";
import EchoLabFarmPlaces from "./EchoLabFarmPlaces.vue";
import EchoLabOddsSource from "./EchoLabOddsSource.vue";
import EchoLabPopover from "./EchoLabPopover.vue";
import { MAIN_STATS_SOURCE, PLACES_SOURCE, mainShareText, whereOf } from "./echoSources";
import { placesFor } from "./farmFields";
import { YIELDS } from "../materials/farmTime";
import { costToTheEnd } from "./stopRule";
import { aboutTuners } from "./tunerBudget";
import Fold from "../ui/Fold.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import { characterName, compact, echoName, fmtInt, mainLabel, pct, phaseLabel, portrait, progressName, setIcon, setLabel, signedPct, slotLabel } from "./echoLabView";
import type { FarmAlternative, FarmNextResult, FarmRow, FarmTeamResult } from "./farmNext";
import { FARM_ASSUMPTIONS, LITTLE_LEFT, blockedText, farmCharacters, filterFarmRows, littleLeft, littleLeftText, sortFarmRows, speciesText, targetMainText, targetSetText, triesText, withTeamResult, type FarmSort } from "./farmView";

const props = defineProps<{
  result: FarmNextResult | null;
  status: JobStatus;
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  teamOf: (characterId: string, slot: number) => FarmTeamResult | { error: string } | "running" | null;
  /** a character another tab asked to see (the Set lab's link) */
  focus?: string | null;
}>();
// eslint-disable-next-line no-unused-vars -- the parameters of an emit signature
const emit = defineEmits<{ (e: "run", force: boolean): void; (e: "team", characterId: string, slot: number): void }>();
const assumptions = FARM_ASSUMPTIONS;
const PAGE = 12;

const characterFilter = ref(props.focus ?? lastPicked);
const sortBy = ref<FarmSort>("team");
const sortOptions: Array<{ value: FarmSort; label: string }> = [
  { value: "team", label: "Team gain" },
  { value: "own", label: "Own gain" },
];
const limit = ref(PAGE);
const open = ref(new Set<string>());
watch([characterFilter, sortBy], () => (limit.value = PAGE));
watch(
  () => props.focus,
  (id) => {
    if (id) characterFilter.value = id;
  },
);

const rows = computed((): FarmRow[] =>
  (props.result?.rows ?? []).map((r) => {
    const asked = props.teamOf(r.characterId, r.slot);
    return asked && typeof asked === "object" && "key" in asked ? withTeamResult(r, asked) : r;
  }),
);
const characters = computed(() => farmCharacters(rows.value, characterName));
watch(characterFilter, (id) => (lastPicked = id), { immediate: true });
// a build that is gone (another account, an echo taken off) has no rows: show every resonator instead of an empty list
watch(
  characters,
  (list) => {
    if (list.length && characterFilter.value !== "all" && !list.some((c) => c.id === characterFilter.value)) characterFilter.value = "all";
  },
  { immediate: true },
);
const sorted = computed(() => sortFarmRows(filterFarmRows(rows.value, characterFilter.value), sortBy.value));
const shown = computed(() => sorted.value.slice(0, limit.value));
const PLACES = 5;
const places = computed(() => placesFor(sorted.value, sortBy.value).slice(0, PLACES));
const little = computed(() => littleLeft(rows.value, sortBy.value));
const pickedLittle = computed(() => little.value.find((r) => r.characterId === characterFilter.value) ?? null);
const characterSelect = ref<HTMLSelectElement | null>(null);
/** a name in the fold: the list shows that build, and the keyboard goes to the select that leads back to all */
function pick(characterId: string): void {
  characterFilter.value = characterId;
  void nextTick(() => characterSelect.value?.focus());
}
const firstWithoutTeam = computed(() => shown.value.findIndex((r) => !r.team));

function teamState(row: FarmRow): "running" | null {
  return props.teamOf(row.characterId, row.slot) === "running" ? "running" : null;
}
function teamError(row: FarmRow): string | null {
  const asked = props.teamOf(row.characterId, row.slot);
  return asked && typeof asked === "object" && "error" in asked ? "could not be worked out" : null;
}

function toggle(key: string): void {
  const next = new Set(open.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  open.value = next;
}

/** where the target drops; nothing for a Cost 4 echo (it comes from its boss) or a slot any Sonata fills */
const whereFor = (row: FarmRow) => (row.target.cost === 4 || row.target.anySet ? null : whereOf(row.target.set));
/** "60 Waveplates a claim, about 1 in 16 Cost 3 echoes has Energy Regen" */
function oddsText(row: FarmRow): string {
  const text = [whereFor(row)?.cost, mainShareText(row.target.cost, row.target.main, mainLabel(row.target.main))].filter(Boolean).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** a chance as players read it: "100%" only when the main stat alone already beats yours (substats never cost damage);
 *  a simulated near-certainty reads "over 99%", a near-impossibility "under 1%" */
function chanceText(row: Pick<FarmRow, "pBeat" | "mainOnlyGain">): string {
  const p = row.pBeat;
  if (row.mainOnlyGain > 1e-12) return "100%";
  if (p <= 0) return "0%";
  if (p < 0.01) return "under 1%";
  if (p > 0.99) return "over 99%";
  return pct(p, 0);
}

/** the same for every row: one fresh 5★ echo, +0 to +25 */
const tryCost = computed(() => props.result?.rows[0]?.resources ?? { tuners: 50, exp: 0, shellCredits: 0 });

/** what an echo that beats yours costs on average, what feeding the failed tries back returns taken off ("Tuning one
 *  now?" in Level next prices a slot the same way, and what stopping early saves on it) */
function winCost(row: FarmRow): { tuners: string; exp: number } {
  const cost = costToTheEnd(row.pBeat);
  return { tuners: aboutTuners(cost?.tuners ?? 0), exp: cost?.exp ?? 0 };
}

/** the Sonata of an alternative, when it is not the target's */
function altSet(row: FarmRow, a: FarmAlternative): string | null {
  if (a.anySet === row.target.anySet && a.set === row.target.set) return null;
  return a.anySet ? "any Sonata" : setLabel(a.set);
}
</script>

<style scoped>
/* two closed lines side by side, an open one over the whole width */
.farm-folds {
  display: flex;
  flex-wrap: wrap;
  gap: 0 2rem;
}
.farm-folds > :deep(.plus-fold[open]) {
  flex-basis: 100%;
}
.farm-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem 0.75rem;
}
.farm-stats dt {
  font-size: var(--plus-fs-micro, 0.72rem);
  font-weight: 600;
  line-height: 1.2;
  opacity: 0.6;
}
.farm-stats dd {
  margin-top: 0.125rem;
}
.farm-alt {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.1rem 0.75rem;
  border-radius: 0.375rem;
  background: oklch(var(--b2));
  padding: 0.3rem 0.5rem;
}
/* a phone: one stat per line, the caption on the left and the number on the right, its small print under them */
@media (max-width: 639px) {
  .farm-stats {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.45rem;
  }
  .farm-stats > div {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 0.75rem;
    align-items: baseline;
  }
  .farm-stats dd {
    display: contents;
  }
  .farm-stats dd > :first-child {
    grid-column: 2;
    grid-row: 1;
    text-align: right;
  }
  .farm-stats dd > :nth-child(2) {
    grid-column: 1 / -1;
    text-align: right;
  }
}
</style>
