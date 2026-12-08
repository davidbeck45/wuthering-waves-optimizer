<template>
  <Nav cur-page="matrix" :disable-mobile-nav="true"></Nav>
  <div class="mx plus-page" data-test-matrix>
    <PlusPageHeader
      title="Matrix plan"
      intro="The teams to field for the most Endstate Matrix damage within each resonator's Vigor, solved by Riley's wuwa_calc at your own sequences, weapons and echoes with Matrix Buffs on. Sim, perfect execution; the game's rules it follows are at the foot of the page."
    />

    <!-- account / engine state -->
    <EmptyState
      v-if="!hasAccount"
      account
      title="Import your account to plan your teams"
      text="The plan fields the teams your own resonators can make: characters with a weapon equipped count as owned, their echoes as their build."
      data-test-matrix-empty
    />
    <div v-if="error" role="alert" class="alert max-sm:text-left max-sm:justify-items-start alert-error mb-4 text-sm flex flex-wrap" data-test-matrix-error>
      <span class="flex-1 min-w-48">The engine failed: {{ error }}</span>
      <button type="button" class="btn btn-sm" data-test-matrix-retry @click="retry">{{ TRY_AGAIN }}</button>
    </div>
    <div v-if="hasAccount && check && !running && !check.teams.length" role="alert" class="alert max-sm:text-left max-sm:justify-items-start mb-4 text-sm flex flex-wrap" data-test-matrix-no-team>
      <span class="flex-1 min-w-48"><b>No team to field</b>: wuwa_calc lists no team of three resonators your account owns ({{ check.scanned }} checked).</span>
      <RouterLink to="/account" class="btn btn-sm">My account</RouterLink>
    </div>

    <WorkStatus :busy="running" busy-text="Working out your Matrix plan" :done-text="cancelled ? 'Matrix plan stopped' : error ? '' : 'Matrix plan finished'" />
    <div v-if="running" class="card bg-base-100 border border-base-300 shadow-sm mb-4" data-test-matrix-progress>
      <div class="card-body p-3 gap-1.5">
        <div class="flex max-sm:flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span class="loading loading-spinner loading-xs text-primary"></span>
          <span class="min-w-0 flex-1 max-sm:basis-[calc(100%-1.5rem)] max-sm:break-words sm:truncate" data-test-matrix-progress-label>{{ progress?.label ?? "Working" }}</span>
          <span class="tabular-nums opacity-70 shrink-0 max-sm:ml-auto">{{ progress?.done ?? 0 }} / {{ progress?.total ?? 0 }}<template v-if="eta"> · about {{ etaText(eta) }} left</template></span>
          <button type="button" class="btn btn-ghost btn-xs" data-test-matrix-cancel @click="stop">Cancel</button>
        </div>
        <progress class="progress progress-primary w-full" :value="progressValue" max="100"></progress>
        <p class="text-xs opacity-65 leading-snug" data-test-matrix-progress-note>One solve per team you can field. Stay on this page until it ends: leaving it stops the solve. The finished plan is kept in this browser, so the next visit opens at once until your account or the engine changes.</p>
      </div>
    </div>
    <div v-else-if="hasAccount && !check && !error" class="alert mb-4 text-sm flex flex-wrap" data-test-matrix-idle>
      <span class="flex-1 min-w-48">Nothing planned yet for this account.</span>
      <button type="button" class="btn btn-sm btn-primary" data-test-matrix-start @click="compute({ force: true })">Plan my teams</button>
    </div>

    <template v-if="check && plan && check.teams.length">
      <!-- the plan in four numbers -->
      <section class="card bg-base-100 border border-base-300 shadow-sm mb-4" :class="{ 'opacity-60': running }" data-test-matrix-summary>
        <div class="card-body p-3 sm:p-4 gap-3">
          <dl class="mx-stats">
            <div>
              <dt>Teams</dt>
              <dd data-test-matrix-team-count>{{ plan.teams.length }}<span v-if="plan.maxTeams" class="mx-stats__of"> of {{ plan.maxTeams }}</span></dd>
            </div>
            <div>
              <dt>Vigor used</dt>
              <dd data-test-matrix-vigor>{{ plan.vigor.used }}<span class="mx-stats__of"> of {{ plan.vigor.of }}</span></dd>
            </div>
            <div title="The fielded teams' Avg DPR added up: what Riley's pages call Account DPR">
              <dt>Account DPR</dt>
              <dd data-test-matrix-total>{{ whole(plan.total) }}</dd>
            </div>
            <div title="Riley's Neutral Matrix Score for this much damage">
              <dt>Neutral Matrix Score</dt>
              <dd data-test-matrix-score>{{ whole(plan.score) }}</dd>
            </div>
          </dl>

          <div class="mx-reach" data-test-matrix-reach>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div v-for="r in reachRounds" :key="r.round" class="mx-reach__round" :title="`Round ${r.round}`">
                <span class="mx-reach__label">R{{ r.round }}</span>
                <span v-for="(fill, i) in r.bosses" :key="i" class="mx-reach__boss" :class="{ 'mx-reach__boss--last': i === 4 }"><span :style="{ width: `${fill * 100}%` }"></span></span>
              </div>
              <span v-if="plan.reach.round > reachRounds.length" class="text-xs opacity-70">and on to round {{ plan.reach.round }}</span>
            </div>
            <p class="text-xs opacity-75 leading-snug mt-1.5">
              In Riley's neutral model this damage stops in <b>round {{ plan.reach.round }} at boss {{ plan.reach.boss }}</b> ({{ Math.round(plan.reach.into * 100) }}% in).
              It is a yardstick for comparing plans, not a forecast: every team plays {{ MATRIX_ROTATIONS }} rotations with the default Power Circuit's
              +{{ Math.round((MATRIX_CIRCUIT - 1) * 100) }}%, with no elements, resistances or phase effects, played perfectly. Your score in game will be lower.
            </p>
          </div>

          <div v-if="cost" class="mx-cost text-sm" :class="{ 'mx-cost--free': !cost.dpr }" data-test-matrix-cost>
            <span v-if="cost.dpr" class="flex-1 min-w-48">
              <b>Your choices cost {{ whole(cost.dpr) }} DPR ({{ cost.share < 0.001 ? "under 0.1" : (cost.share * 100).toFixed(1) }}%).</b>
              The best plan reaches {{ whole(best!.total) }} DPR, score {{ whole(best!.score) }}.
            </span>
            <span v-else class="flex-1 min-w-48"><b>Your choices cost nothing:</b> this is also the best plan.</span>
            <button type="button" class="btn btn-xs" data-test-matrix-reset @click="resetChoices">Reset choices</button>
          </div>

          <!-- the dim is on the two notes, not the row: it would take the Recompute button's label under 4.5 : 1 -->
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span class="opacity-70" data-test-matrix-checked>{{ check.scanned }} team builds solved · {{ check.teams.length }} teams you can field</span>
            <span v-if="savedAt" class="opacity-70" :title="savedTitle(savedAt, SOLVE_AGAIN)" data-test-matrix-saved>{{ savedAgo(savedAt, now) }}</span>
            <b v-if="stale && !running" data-test-matrix-stale>Made before your account last changed: {{ SOLVE_AGAIN }} brings it up to date.</b>
            <button v-if="!running" type="button" class="btn btn-xs ml-auto" data-test-matrix-recompute @click="compute({ force: true })">{{ SOLVE_AGAIN }}</button>
          </div>
        </div>
      </section>

      <!-- the phase and the player's choices -->
      <section class="card bg-base-100 border border-base-300 shadow-sm mb-4" data-test-matrix-controls>
        <div class="card-body p-3 sm:p-4 gap-3">
          <div class="grid gap-3 sm:grid-cols-2">
            <fieldset>
              <legend class="mx-legend">Mode</legend>
              <div class="join w-full">
                <button type="button" class="btn btn-sm join-item flex-1 h-auto min-h-8 py-1 leading-tight" :class="{ 'btn-primary': prefs.maxTeams === 0 }" :aria-pressed="prefs.maxTeams === 0" data-test-matrix-mode="expansion" @click="prefs.maxTeams = 0">
                  Singularity Expansion
                </button>
                <button type="button" class="btn btn-sm join-item flex-1 h-auto min-h-8 py-1 leading-tight" :class="{ 'btn-primary': prefs.maxTeams === STABILITY_TEAMS }" :aria-pressed="prefs.maxTeams === STABILITY_TEAMS" data-test-matrix-mode="stability" @click="prefs.maxTeams = STABILITY_TEAMS">
                  Stability Accords
                </button>
              </div>
              <p class="mx-help">{{ prefs.maxTeams ? `At most ${STABILITY_TEAMS} teams.` : "Any number of teams." }} Vigor is counted separately for the two modes.</p>
            </fieldset>
            <label class="block">
              <span class="mx-legend">Emergency Agent</span>
              <select v-model="emergencyModel" class="select select-bordered select-sm w-full" data-test-matrix-emergency>
                <option value="">None</option>
                <option v-for="r in pools" :key="r.appKey" :value="r.appKey">{{ poolName(r.appKey) }}</option>
              </select>
              <span class="mx-help" data-test-matrix-emergency-note>{{ emergencyNote }}</span>
            </label>
          </div>

          <div>
            <div class="flex flex-wrap items-center gap-2">
              <label class="flex items-center gap-2 min-w-0">
                <span class="mx-legend mb-0 whitespace-nowrap">Leave out</span>
                <select class="select select-bordered select-sm min-w-0 max-w-full" aria-label="Leave a resonator out of every team" data-test-matrix-exclude @change="onExclude">
                  <option value="">a resonator…</option>
                  <option v-for="r in excludable" :key="r.appKey" :value="r.appKey">{{ nameOf(r.appKey) }}</option>
                </select>
              </label>
              <button v-if="unbuiltLeft.length" type="button" class="btn btn-xs btn-outline h-auto min-h-6 py-0.5" :title="unbuiltLeft.map(nameOf).join(', ')" data-test-matrix-exclude-unbuilt @click="excludeUnbuilt">
                Leave out the {{ unbuiltLeft.length }} with no echoes yet
              </button>
            </div>
            <ul v-if="leftOut.length" class="flex flex-wrap gap-1.5 mt-2" data-test-matrix-excluded>
              <li v-for="r in leftOut" :key="r.appKey">
                <button type="button" class="mx-chip" :title="`Bring ${r.name} back`" :data-test-matrix-excluded-chip="r.appKey" @click="toggleExclude(r.appKey)">
                  {{ r.name }}<span v-if="r.cost" class="opacity-70 tabular-nums" :title="r.cost < 0 ? 'A team you pinned comes back with them and takes the place of stronger ones' : undefined"> · {{ r.cost < 0 ? "−" : "+" }}{{ compact(Math.abs(r.cost)) }} DPR if back</span><span aria-hidden="true"> ×</span>
                </button>
              </li>
            </ul>
            <ul v-if="ruledOut.length" class="flex flex-wrap gap-1.5 mt-2" data-test-matrix-banned>
              <li v-for="t in ruledOut" :key="t.id">
                <button type="button" class="mx-chip" :title="`Allow ${t.label} again`" :data-test-matrix-banned-chip="t.id" @click="toggleBan(t.id)">ruled out: {{ t.label }}<span aria-hidden="true"> ×</span></button>
              </li>
            </ul>
          </div>

          <div v-if="droppedPins.length" role="status" class="alert alert-warning py-2 text-sm grid" data-test-matrix-dropped-pins>
            <span><b>{{ droppedPins.length === 1 ? "A pinned team is not fielded." : `${droppedPins.length} pinned teams are not fielded.` }}</b> Tap one to unpin it.</span>
            <ul class="flex flex-wrap gap-1.5">
              <li v-for="t in droppedPins" :key="t.id">
                <button type="button" class="mx-chip" :title="`Unpin ${t.label}`" :data-test-matrix-dropped-pin="t.id" @click="togglePin(t.id)">{{ t.label }}: {{ t.why }}<span aria-hidden="true"> ×</span></button>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <!-- the teams -->
      <h2 class="mx-h2">Field these {{ plan.teams.length === 1 ? "team" : `${plan.teams.length} teams` }}</h2>
      <ol v-if="plan.teams.length" class="grid gap-3 lg:grid-cols-2 mb-5" :class="{ 'opacity-60': running }" data-test-matrix-teams>
        <MatrixTeamCard v-for="(t, i) in plan.teams" :key="t.id" :team="t" :rank="i + 1" :share="plan.total ? t.dpr / plan.total : 0" :characters="characters" @pin="togglePin" @ban="toggleBan" />
      </ol>
      <div v-else class="alert text-sm mb-5" data-test-matrix-nothing-left><span>Your choices leave no team to field. Bring a resonator back, or allow a team again.</span></div>
      <p v-if="unbuiltFielded.length" class="text-xs opacity-75 leading-snug -mt-3 mb-5" data-test-matrix-unbuilt-note>
        <b>No echoes yet:</b> {{ list(unbuiltFielded.map(nameOf)) }} {{ unbuiltFielded.length === 1 ? "has" : "have" }} nothing in your imported echoes, so wuwa_calc ran
        them on Riley's standard build (ChemX32 substats). Their teams count on echoes you still have to farm.
      </p>

      <!-- who is left -->
      <section v-if="plan.bench.length" class="mb-5" data-test-matrix-bench>
        <h2 class="mx-h2">Vigor left</h2>
        <!-- at the team limit everyone else is left over: one line, not thirty rows -->
        <p v-if="benchAtLimit" class="text-sm opacity-80" data-test-matrix-bench-limit>The team limit is reached: {{ plan.bench.length }} other resonators keep their Vigor.</p>
        <ul v-else class="mx-bench">
          <li v-for="b in plan.bench" :key="b.appKey" :data-test-matrix-bench-row="b.appKey">
            <CharacterAvatar :id="keyOf(b.appKey)" :size="28" />
            <span class="min-w-0 flex-1 leading-tight">
              <span class="font-semibold text-sm">{{ poolName(b.appKey) }}</span>
              <span class="block text-[0.7rem] opacity-70">{{ BENCH_WHY[b.reason] }}</span>
            </span>
            <span class="tabular-nums text-sm shrink-0">{{ b.vigor - b.used }} of {{ b.vigor }} left</span>
          </li>
        </ul>
      </section>

      <!-- what each fielded resonator carries -->
      <details v-if="plan.teams.length" class="mx-fold mb-3" data-test-matrix-worth @toggle="worthOpen = ($event.target as HTMLDetailsElement).open">
        <summary>What each resonator adds to this plan</summary>
        <!-- worked out while it is open: a pinned team's members cost a plan each -->
        <template v-if="worthOpen">
          <p class="text-xs opacity-75 leading-snug mb-2">
            The Account DPR the plan would lose without them, replanned around the gap. At your own echoes: Roster value shows the same question on a standard build.
            <template v-if="worthRows.some((w) => w.pinned)"> Without someone of a pinned team that pin goes too, so a pin that costs more than they add reads below zero.</template>
          </p>
          <ul class="mx-rows">
            <li v-for="w in worthRows" :key="w.appKey" :data-test-matrix-worth-row="w.appKey">
              <CharacterAvatar :id="keyOf(w.appKey)" :size="24" />
              <span class="min-w-0 flex-1 text-sm break-words">{{ nameOf(w.appKey) }}<span v-if="w.pinned" class="badge badge-ghost badge-sm ml-1.5 align-middle">pinned team</span></span>
              <span class="tabular-nums text-[0.8rem] shrink-0">{{ w.dpr < 0 ? "−" : "" }}{{ whole(Math.abs(w.dpr)) }}</span>
              <span class="tabular-nums text-[0.7rem] opacity-65 w-12 shrink-0 text-right">{{ plan.total ? `${w.dpr < 0 ? "−" : ""}${((Math.abs(w.dpr) / plan.total) * 100).toFixed(1)}` : "0.0" }}%</span>
            </li>
          </ul>
        </template>
      </details>

      <!-- every other team -->
      <details class="mx-fold mb-3" data-test-matrix-others @toggle="othersOpen = ($event.target as HTMLDetailsElement).open">
        <summary>Every other team you can field ({{ others.length }})</summary>
        <template v-if="othersOpen">
          <label class="flex items-center gap-2 mb-2 text-sm">
            <span class="whitespace-nowrap">With</span>
            <select v-model="otherFilter" class="select select-bordered select-xs min-w-0" aria-label="Show only the teams with this resonator" data-test-matrix-others-filter>
              <option value="">anyone</option>
              <option v-for="r in pools" :key="r.appKey" :value="r.appKey">{{ poolName(r.appKey) }}</option>
            </select>
            <span class="text-xs opacity-65 ml-auto tabular-nums">{{ otherRows.length }} of {{ otherMatches.length }}</span>
          </label>
          <ul class="mx-rows">
            <!-- phones: the team on one line, its two buttons under it on the right -->
            <!-- a team ruled out: grey portraits and a struck name, not a dim of the row (its small print is dimmed already) -->
            <li v-for="t in otherRows" :key="t.id" class="flex-wrap" :data-test-matrix-other="t.id">
              <ToaPortraits :keys="t.appKeys.map(keyOf)" :main="mainKey(t)" size="1.6rem" :class="{ grayscale: isBanned(t.id) }" />
              <span class="min-w-0 flex-1 basis-40 leading-tight">
                <span class="block text-[0.8rem] break-words" :class="{ 'line-through': isBanned(t.id) }">{{ labelOf(t) }}</span>
                <span class="block text-[0.7rem] opacity-65 tabular-nums">{{ whole(t.dpr) }} Avg DPR<template v-if="isBanned(t.id)"> · ruled out</template></span>
              </span>
              <span class="flex items-center gap-1 ml-auto">
                <button v-if="!isBanned(t.id)" type="button" class="btn btn-xs btn-outline" :data-test-matrix-other-pin="t.id" @click="togglePin(t.id)">Pin</button>
                <button type="button" class="btn btn-xs btn-ghost" :data-test-matrix-other-ban="t.id" @click="toggleBan(t.id)">{{ isBanned(t.id) ? "Allow" : "Rule out" }}</button>
              </span>
            </li>
          </ul>
          <button v-if="otherRows.length < otherMatches.length" type="button" class="btn btn-xs mt-2" data-test-matrix-others-more @click="otherLimit += OTHERS_STEP">Show {{ Math.min(OTHERS_STEP, otherMatches.length - otherRows.length) }} more</button>
        </template>
      </details>

      <div v-if="skippedText || check.stopped.length" class="text-xs opacity-75 leading-snug mb-3" data-test-matrix-skipped>
        <p v-if="skippedText">{{ skippedText }}</p>
        <template v-if="check.stopped.length">
          <p class="mt-1">wuwa_calc could not run {{ check.skipped.error === 1 ? "one team" : `${check.skipped.error} teams` }} at your account's state:</p>
          <ul class="list-disc pl-5">
            <li v-for="(s, i) in check.stopped" :key="i">{{ s.message || s.names.join(" · ") }}</li>
          </ul>
        </template>
      </div>
    </template>

    <!-- the phase the game is running (the game's data): under the plan, so nothing above moves when it arrives -->
    <MatrixPhaseCard
      v-if="gamePhase.detail.value && gamePhase.running.value"
      class="mt-4"
      :detail="gamePhase.detail.value"
      :running="gamePhase.running.value"
      :name-of="nameOf"
      :is-known="isKnown"
      :owns="ownsPool"
      :planner="check ? buffs : null"
      :start-open="phaseOpen"
    />
    <p v-else-if="gamePhase.error.value" class="text-xs opacity-70 mt-4" data-test-matrix-phase-error>This phase's bosses and buffs: {{ gamePhase.error.value }}</p>

    <!-- the rules and the credits -->
    <details class="mx-fold mt-6" data-test-matrix-rules>
      <summary>How this plan is worked out: the game's rules it follows</summary>
      <div class="text-xs opacity-70 leading-relaxed flex flex-col gap-1 pt-2">
      <span><b>The game's rules this plan follows.</b> A team is 3 Resonators. Each time a Resonator takes part in a challenge, 1 Vigor is spent, and a Resonator with 0 Vigor cannot be deployed. Stability Accords takes at most 3 teams, Singularity Expansion any number, and Vigor is counted separately for the two. The plan reads each team's run as one challenge, so a Resonator with 2 Vigor may stand in two teams, also among Stability Accords' three.</span>
      <span>
        <b>Vigor per resonator</b> as Riley's roster pages count it: 2 for {{ twoVigorText }}, 1 for everyone else, and Rover is one resonator whatever the element.
        The Emergency Agent's extra point is filled in from the game's data where it names one for the running phase, and is yours to change above. Check in game.
      </span>
      <span v-if="buffs.modelled.length || buffs.none.length" data-test-matrix-buffs>
        <b>Matrix Buffs.</b> A Resonator's own Matrix Buff is in the figures only where Riley's simulator models one: among your teams, for {{ buffs.modelled.length ? list(buffs.modelled.map(nameOf).sort()) : "nobody" }} (▲ on a card).
        <template v-if="buffs.none.length">The simulator models none for {{ list(buffs.none.map(nameOf).sort()) }}, so they play without one here, also where the game gives them one.</template>
      </span>
      <span><b>Weapons and echoes.</b> The game lets no two Resonators use the same weapon or echo, and gear a Resonator has already fought with in the phase stays theirs. Everyone is read on the weapon and echoes they wear in your import, which cannot clash. The exceptions are marked on the cards: "no echoes yet" and "≈" (a stand-in weapon) are gear they still need, and nobody else's.</span>
      <span>
        <b>Not in the plan:</b> this phase's bosses, their elements and resistances, the Power Circuits, trial resonators, and which team meets which boss.
        Engine, kits, rotations, the Vigor packing and the Neutral Matrix Score are Riley31415's wuwa_calc.
        <RouterLink to="/roster-value" class="link">Roster value</RouterLink> packs the same way on a standard build, so its total differs from this one.
      </span>
      <!-- no dim of its own: the footer is dimmed once already (a second one read 3 : 1) -->
      </div>
    </details>
    <p v-if="check" class="text-xs opacity-70 mt-2" data-test-matrix-planned>Planned {{ new Date(check.computedAt).toLocaleString() }}.</p>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /matrix: the Endstate Matrix plan (src/sim/README.md § Matrix plan). The teams to field for the
// most damage within each resonator's Vigor, on Riley's engine at the account's own state with Matrix Buffs on, and
// the player's say over it: the mode's team limit, the phase's Emergency Agent, teams pinned or ruled out, resonators
// left out.
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterShortName, teamLabel } from "../display/names";
import WorkStatus from "../display/WorkStatus.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import EmptyState from "../ui/EmptyState.vue";
import ToaPortraits from "../endgame/ToaPortraits.vue";
import { SOLVE_AGAIN, TRY_AGAIN } from "../display/terms";
import { savedAgo, savedTitle } from "../persist/savedResults";
import { accountKeyOf } from "../rankings/rileyNames";
import MatrixTeamCard from "./MatrixTeamCard.vue";
import { matrixBuffsOf, vigorPool, type BenchEntry, type MatrixTeam, type PinDrop } from "./matrixPlan";
import { BOSSES_PER_ROUND, MATRIX_CIRCUIT, MATRIX_ROTATIONS, MATRIX_ROUNDS } from "./matrixScore";
import { STABILITY_TEAMS, useMatrix } from "./useMatrix";
import MatrixPhaseCard from "./MatrixPhaseCard.vue";
import { allCharactersList } from "../../characters/characters";
import { useMatrixPhase } from "./useMatrixPhase";

useDocumentTitle(
  "Matrix plan — Wuthering Waves Calculator & Optimizer",
  "Endstate Matrix team planner: the teams to field for the most damage within each resonator's Vigor, solved on your own sequences, weapons and echoes with Matrix Buffs on.",
);

/** the phase the game is running, out of the game-data feed: null until the guard is sure (useMatrixPhase) */
const gamePhase = useMatrixPhase();
const { prefs, hasAccount, check, savedAt, stale, running, progress, eta, error, compute, retry, cancel, roster, pools, plan, best, cost, worth, unbuilt, others, togglePin, toggleBan, toggleExclude, excludeUnbuilt, resetChoices, emergency, chooseEmergency } = useMatrix({
  phase: () => gamePhase.detail.value,
});
/** Cancel was pressed: the status line says the solve stopped, not that the plan finished (it said "finished") */
const cancelled = ref(false);
function stop(): void {
  cancelled.value = true;
  cancel();
}
watch(running, (r) => {
  if (r) cancelled.value = false;
});

const { characters } = storeToRefs(useCharacterStore()) as unknown as { characters: { value: Record<string, Record<string, unknown>> } };
/** a Rover as the form the account holds */
const keyOf = (appKey: string): string => accountKeyOf(appKey, characters.value);
const nameOf = (appKey: string): string => characterShortName(keyOf(appKey));
/** a Vigor pool by name: the Rover's forms are one resonator, whichever element the roster lists first */
const poolName = (appKey: string): string => (vigorPool(appKey) === "Rover" ? "Rover" : nameOf(appKey));
const mainKey = (t: MatrixTeam): string | null => {
  const main = t.members.find((m) => m.mainDps);
  return main ? keyOf(main.appKey) : null;
};
const labelOf = (t: MatrixTeam): string => teamLabel(t.appKeys.map(keyOf), mainKey(t));
const byId = computed(() => new Map((check.value?.teams ?? []).map((t) => [t.id, t])));
/** a team id as words, also for one the check no longer has */
const labelOfId = (id: string): string => {
  const t = byId.value.get(id);
  return t ? labelOf(t) : id.split("+").map(nameOf).join(" · ");
};

const whole = (x: number): string => Math.round(x).toLocaleString("en-US");
const compact = (x: number): string => (x >= 1e6 ? `${(x / 1e6).toFixed(x >= 1e7 ? 1 : 2)}M` : x >= 1e3 ? `${Math.round(x / 1e3)}k` : String(Math.round(x)));
const list = (items: string[]): string => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const etaText = (seconds: number): string => (seconds >= 90 ? `${Math.round(seconds / 60)} min` : `${seconds} s`);

const now = ref(Date.now());
let tick: ReturnType<typeof setInterval> | null = null;
onMounted(() => (tick = setInterval(() => (now.value = Date.now()), 30_000)));
onBeforeUnmount(() => {
  if (tick) clearInterval(tick);
});

const progressValue = computed(() => {
  const p = progress.value;
  if (!p) return 0;
  return Math.round(p.phase === "teams" ? 2 : 2 + (p.total ? p.done / p.total : 0) * 98);
});

/* the phase's facts and the player's choices */
const emergencyModel = computed({
  get: () => {
    const k = emergency.value.appKey;
    return (k && pools.value.find((r) => vigorPool(r.appKey) === vigorPool(k))?.appKey) || "";
  },
  set: (v: string) => chooseEmergency(v || null),
});
/** where the Emergency Agent in the plan came from, said beside the picker */
const emergencyNote = computed(() => {
  const d = gamePhase.detail.value;
  if (emergency.value.source === "game" && d) return `From the game's data for ${d.name}. Pick another, or None, to change it.`;
  if (d && prefs.emergencyPhase === d.id) return d.emergency ? `Your choice for ${d.name}; the game's data names ${phaseAgentName.value}.` : `Your choice for ${d.name}.`;
  if (d?.emergency && !emergency.value.appKey) return `The game's data names ${phaseAgentName.value} for ${d.name}, who is not on your account.`;
  return "One resonator a phase gets +1 Vigor. The game names them on the Matrix screen.";
});
const phaseAgentName = computed(() => {
  const a = gamePhase.detail.value?.emergency;
  return a ? (isKnown(a.appKey) ? nameOf(a.appKey) : a.name) : "";
});
/** the app has a character of this key (a resonator it has not released is counted on the card, never named) */
const KNOWN = new Set(allCharactersList.map((c) => c.key));
const isKnown = (appKey: string): boolean => KNOWN.has(appKey) || KNOWN.has(keyOf(appKey));
const ownsPool = (appKey: string): boolean => roster.value.some((r) => vigorPool(r.appKey) === vigorPool(appKey));
/** open on a wide screen; on a phone it would push the plan off the first screen */
const phaseOpen = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(min-width: 1024px)").matches;
// by form, not by Vigor pool: an Aero Rover with echoes stays when the Spectro one without any is left out
const excludable = computed(() => roster.value.filter((r) => !prefs.exclude.includes(r.appKey)));
function onExclude(e: Event): void {
  const select = e.target as HTMLSelectElement;
  if (select.value) toggleExclude(select.value);
  select.value = "";
}
const onRoster = computed(() => new Set((check.value?.roster ?? []).map((r) => r.appKey)));
const leftOut = computed(() => prefs.exclude.filter((k) => onRoster.value.has(k)).map((k) => ({ appKey: k, name: nameOf(k), cost: plan.value?.excludedCost[k] ?? 0 })));
const unbuiltLeft = computed(() => unbuilt.value.filter((k) => !prefs.exclude.includes(k)));
const unbuiltFielded = computed(() => {
  const none = new Set(unbuilt.value);
  return [...new Set((plan.value?.teams ?? []).flatMap((t) => t.appKeys))].filter((k) => none.has(k));
});
const ruledOut = computed(() => prefs.banned.filter((id) => byId.value.has(id)).map((id) => ({ id, label: labelOfId(id) })));
const isBanned = (id: string): boolean => prefs.banned.includes(id);
const PIN_WHY: Record<PinDrop, string> = {
  gone: "no longer a team you can field",
  banned: "you also ruled it out",
  excluded: "a member is left out",
  limit: "the team limit was full with earlier pins",
  vigor: "an earlier pin uses a member's Vigor",
};
const droppedPins = computed(() => (plan.value?.droppedPins ?? []).map((id) => ({ id, label: labelOfId(id), why: PIN_WHY[plan.value!.droppedWhy[id] ?? "gone"] })));

/* how far the damage goes: one pip a boss, the rounds it reaches (at most MAX_ROUNDS drawn) */
const MAX_ROUNDS = 6;
const reachRounds = computed(() => {
  const reach = plan.value?.reach;
  if (!reach) return [];
  const rounds = Math.min(MAX_ROUNDS, Math.max(MATRIX_ROUNDS.length, reach.round));
  return Array.from({ length: rounds }, (_, r) => ({
    round: r + 1,
    bosses: Array.from({ length: BOSSES_PER_ROUND }, (_, b) => (r + 1 < reach.round || (r + 1 === reach.round && b + 1 < reach.boss) ? 1 : r + 1 === reach.round && b + 1 === reach.boss ? reach.into : 0)),
  }));
});

const BENCH_WHY: Record<BenchEntry["reason"], string> = {
  excluded: "left out by you",
  noTeam: "no team you can field",
  partnerOut: "every team of theirs needs someone you left out",
  limit: "the team limit is reached",
  spent: "no team of theirs fits the Vigor left",
};

// at the limit everyone not fielded is left over, whatever else is true of them
const benchAtLimit = computed(() => !!plan.value && plan.value.maxTeams !== null && plan.value.teams.length >= plan.value.maxTeams);

const worthOpen = ref(false);
const worthRows = computed(() => {
  const pinned = new Set(plan.value?.worthPending ?? []);
  return Object.entries(worth.value)
    .map(([appKey, dpr]) => ({ appKey, dpr, pinned: pinned.has(appKey) }))
    .filter((w) => w.dpr > 0 || w.pinned)
    .sort((a, b) => b.dpr - a.dpr);
});

/* every other team */
const OTHERS_STEP = 20;
const othersOpen = ref(false);
const otherFilter = ref("");
const otherLimit = ref(OTHERS_STEP);
watch(otherFilter, () => (otherLimit.value = OTHERS_STEP));
const otherMatches = computed(() => (otherFilter.value ? others.value.filter((t) => t.appKeys.some((k) => vigorPool(k) === vigorPool(otherFilter.value))) : others.value));
const otherRows = computed(() => otherMatches.value.slice(0, otherLimit.value));

/** whose own Matrix Buff the figures carry, out of every team the account can field (Riley's kits decide) */
const buffs = computed(() => matrixBuffsOf(check.value?.teams ?? []));
const twoVigorText = computed(() => {
  const two = (check.value?.roster ?? []).filter((r) => r.vigor === 2).map((r) => nameOf(r.appKey));
  return two.length ? list(two) : "the sustain supports Riley lists";
});
const skippedText = computed(() => {
  const s = check.value?.skipped ?? {};
  const parts: string[] = [];
  if (s.noBuild) parts.push(`${s.noBuild} team ${s.noBuild === 1 ? "build needs" : "builds need"} a higher sequence than you have`);
  if (s.notInApp) parts.push(`${s.notInApp} field a resonator this app has not released`);
  return parts.length ? `Not solved: ${parts.join("; ")}.` : "";
});
</script>

<style scoped>
.mx-h2 {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  opacity: 0.65;
  margin: 0 0 0.5rem;
}
.mx-legend {
  display: block;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  opacity: 0.65;
  margin-bottom: 0.3rem;
}
.mx-help {
  display: block;
  font-size: 0.7rem;
  line-height: 1.3;
  opacity: 0.65;
  margin-top: 0.3rem;
}
.mx-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem 1rem;
}
.mx-stats dt {
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  opacity: 0.6;
  line-height: 1.2;
}
.mx-stats dd {
  font-size: 1.6rem;
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.mx-stats__of {
  font-size: 0.9rem;
  font-weight: 500;
  opacity: 0.6;
}
.mx-reach__round {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.mx-reach__label {
  font-size: 0.65rem;
  font-weight: 700;
  opacity: 0.6;
  margin-right: 2px;
}
.mx-reach__boss {
  display: inline-block;
  width: 0.9rem;
  height: 0.5rem;
  border-radius: 2px;
  background: oklch(var(--b3));
  overflow: hidden;
}
.mx-reach__boss--last {
  width: 1.3rem;
}
.mx-reach__boss > span {
  display: block;
  height: 100%;
  background: oklch(var(--p));
}
.mx-cost {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  background: oklch(var(--wa) / 0.14);
}
.mx-cost--free {
  background: oklch(var(--su) / 0.14);
}
.mx-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  max-width: 100%;
  padding: 0.15rem 0.5rem;
  border-radius: 9999px;
  border: 1px solid oklch(var(--bc) / 0.25);
  background: oklch(var(--b2));
  /* its own ground, so its own text colour: inside the warning box it took the box's dark text onto this ground */
  color: oklch(var(--bc));
  font-size: 0.75rem;
  line-height: 1.3;
  text-align: left;
  overflow-wrap: anywhere;
}
.mx-chip:hover {
  border-color: oklch(var(--bc) / 0.5);
}
.mx-bench {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 0.4rem 1rem;
}
.mx-bench li,
.mx-rows li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}
.mx-rows {
  display: flex;
  flex-direction: column;
}
.mx-rows li {
  padding: 0.35rem 0;
  border-top: 1px solid oklch(var(--b3));
}
.mx-rows li:first-child {
  border-top: 0;
}
.mx-fold {
  border: 1px solid oklch(var(--b3));
  border-radius: 0.75rem;
  background: oklch(var(--b1));
  padding: 0.6rem 0.75rem;
}
.mx-fold > summary {
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: 600;
}
.mx-fold[open] > summary {
  margin-bottom: 0.5rem;
}
/* phones: the four numbers two a row, the big ones on their own lines */
@media (max-width: 639px) {
  .mx-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .mx-stats {
    gap: 0.6rem 0.75rem;
  }
  /* "54,290,184" on half a 360 px card at 130 % text */
  .mx-stats dd {
    font-size: 1.1rem;
  }
}
</style>
