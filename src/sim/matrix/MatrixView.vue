<template>
  <Nav cur-page="matrix" :disable-mobile-nav="true"></Nav>
  <div class="mx plus-page plus-stack" data-test-matrix>
    <PlusPageHeader title="Matrix plan" :intro="`${opensLine}The teams that deal the most damage within everyone's Vigor.`">
      <template v-if="hasAccount" #actions>
        <RunStatus
          :state="runState"
          verb="Planned"
          busy-verb="Planning"
          :at="check?.computedAt"
          :again="check && !running ? SOLVE_AGAIN : ''"
          :state-attrs="savedAt ? { 'data-test-matrix-saved': '' } : {}"
          :again-attrs="{ 'data-test-matrix-recompute': '' }"
          @again="compute()" />
      </template>
    </PlusPageHeader>
    <WorkStatus :busy="running" busy-text="Working out your Matrix plan" :done-text="cancelled ? 'Matrix plan stopped' : error ? '' : 'Matrix plan finished'" />

    <!-- account / engine state -->
    <EmptyState
      v-if="!hasAccount"
      account
      title="Set up your resonators to plan your teams"
      text="The plan fields the teams you can make: resonators with a weapon equipped count as owned, their echoes as their build."
      data-test-matrix-empty
    />
    <WorkFailed v-if="error" what="The plan" :error="error" :again-attrs="{ 'data-test-matrix-retry': '' }" data-test-matrix-error @again="retry" />
    <Notice
      v-if="hasAccount && check && !running && !check.teams.length"
      title="No team to field"
      :summary="`None of the ${check.scanned} teams checked has three resonators your account owns.`"
      data-test-matrix-no-team
    >
      <template #actions><RouterLink to="/account" class="plus-btn">My account</RouterLink></template>
    </Notice>
    <Notice v-if="hasAccount && !running && !check && !error && cancelled" tone="neutral" title="Stopped." summary="The teams worked out so far are kept for this visit." data-test-matrix-idle>
      <template #actions><button type="button" class="plus-btn plus-btn--primary" data-test-matrix-start @click="compute()">Go on planning</button></template>
    </Notice>

    <ProgressCard
      v-if="running"
      :title="progress?.label ?? 'Starting'"
      :done="progress?.phase === 'solve' ? progress.done : null"
      :total="progress?.phase === 'solve' ? progress.total : null"
      :seconds-left="eta"
      note="You can leave this page: the plan goes on while you use the app, and is here when you come back."
      stop="Stop"
      :title-attrs="{ 'data-test-matrix-progress-label': '' }"
      :note-attrs="{ 'data-test-matrix-progress-note': '' }"
      :stop-attrs="{ 'data-test-matrix-cancel': '' }"
      data-test-matrix-progress
      @stop="stop" />

    <!-- the first plan is on its way: what is known already -->
    <section v-if="running && !(check && plan)" aria-labelledby="mx-sofar" data-test-matrix-sofar>
      <SectionHead id="mx-sofar" title="Strongest teams so far" sub="Not the plan yet: a stronger team may still come, and a resonator can stand in several of these." />
      <ol v-if="soFar.length" class="plus-card mx-rows mx-sofar">
        <li v-for="t in soFar.slice(0, SO_FAR)" :key="t.id" data-test-matrix-sofar-team>
          <TeamFaces :ids="facesOf(t)" :size="32" />
          <span class="mx-rows__name">{{ labelOf(t) }}</span>
          <span class="mx-rows__fig plus-num">{{ fmtInt(t.dpr) }}</span>
        </li>
      </ol>
      <SkelRows v-else class="mx-sofar" :rows="SO_FAR" avatar height="3.1rem" />
    </section>

    <template v-if="check && plan && check.teams.length">
      <!-- the plan in four numbers -->
      <div class="plus-stats" :class="{ 'mx-old': running }" data-test-matrix-summary>
        <StatTile label="Damage per rotation" sub="all teams together"><span data-test-matrix-total>{{ fmtInt(plan.total) }}</span></StatTile>
        <StatTile label="Teams to field" :sub="`of ${fmtInt(check.teams.length)} you can make`">
          <span data-test-matrix-team-count>{{ plan.teams.length }}<span v-if="plan.maxTeams" class="plus-stat__unit"> of {{ plan.maxTeams }}</span></span>
        </StatTile>
        <StatTile label="Vigor used" :meter="plan.vigor.of ? plan.vigor.used / plan.vigor.of : 0">
          <span data-test-matrix-vigor>{{ plan.vigor.used }}<span class="plus-stat__unit"> of {{ plan.vigor.of }}</span></span>
        </StatTile>
        <StatTile label="Neutral score" :sub="`round ${plan.reach.round}, boss ${plan.reach.boss}`">
          <span data-test-matrix-score>{{ fmtInt(plan.score) }}</span>
          <template #info>
            <InfoPop id="matrix-score" label="Neutral score" align="right">
              <p>A yardstick for comparing two plans, not a forecast. It lets every team play {{ MATRIX_ROTATIONS }} perfect rotations with the default Power Circuit's +{{ Math.round((MATRIX_CIRCUIT - 1) * 100) }}%, against bosses without attributes, resistances or phase effects. Your score in game will be lower.</p>
            </InfoPop>
          </template>
        </StatTile>
      </div>

      <!-- what the player chose, and what it costs -->
      <section v-if="cost || leftOut.length || ruledOut.length || droppedPins.length" class="plus-card mx-choices" aria-label="Your choices">
        <div v-if="cost" class="mx-choices__line" data-test-matrix-cost>
          <p>
            <template v-if="cost.dpr"
              ><b>Your choices cost {{ fmtInt(cost.dpr) }} damage ({{ costShare(cost.share) }}).</b> The best plan reaches {{ fmtInt(best!.total) }}.</template
            >
            <template v-else><b>Your choices cost nothing:</b> this is also the best plan.</template>
          </p>
          <button type="button" class="plus-btn" data-test-matrix-reset @click="choose(resetChoices, 'Choices reset.')">Reset choices</button>
        </div>
        <ul v-if="leftOut.length" class="mx-chips" data-test-matrix-excluded>
          <li class="mx-chips__what">Left out:</li>
          <li v-for="r in leftOut" :key="r.appKey">
            <button type="button" class="mx-chip" :title="`Bring ${r.name} back`" :aria-label="`${r.name}: bring back${r.cost ? `, ${r.cost < 0 ? MINUS : '+'}${fmtCompact(Math.abs(r.cost))}` : ''}`" :data-test-matrix-excluded-chip="r.appKey" @click="choose(() => toggleExclude(r.appKey), `${r.name} is back.`)">
              {{ r.name }}<span v-if="r.cost" class="plus-num" :title="r.cost < 0 ? `A team you pinned comes back with ${r.name} and takes the place of stronger ones` : undefined"> ({{ r.cost < 0 ? MINUS : "+" }}{{ fmtCompact(Math.abs(r.cost)) }} if back)</span><span aria-hidden="true"> ×</span>
            </button>
          </li>
        </ul>
        <ul v-if="ruledOut.length" class="mx-chips" data-test-matrix-banned>
          <li class="mx-chips__what">Ruled out:</li>
          <li v-for="t in ruledOut" :key="t.id">
            <button type="button" class="mx-chip" :title="`Allow ${t.label} again`" :aria-label="`${t.label}: allow again`" :data-test-matrix-banned-chip="t.id" @click="onBan(t.id)">{{ t.label }}<span aria-hidden="true"> ×</span></button>
          </li>
        </ul>
        <div v-if="droppedPins.length" role="status" data-test-matrix-dropped-pins>
          <p class="mx-choices__warn"><b>{{ droppedPins.length === 1 ? "A pinned team is not fielded." : `${droppedPins.length} pinned teams are not fielded.` }}</b></p>
          <ul class="mx-chips">
            <li v-for="t in droppedPins" :key="t.id">
              <button type="button" class="mx-chip" :title="`Unpin ${t.label}`" :data-test-matrix-dropped-pin="t.id" @click="onPin(t.id)">{{ t.label }}: {{ t.why }}<span aria-hidden="true"> ×</span></button>
            </li>
          </ul>
        </div>
      </section>

      <!-- the teams -->
      <section aria-labelledby="mx-teams">
        <SectionHead id="mx-teams" :title="plan.teams.length === 1 ? 'Field this team' : 'Field these teams'" :sub="prefs.maxTeams ? `Stability Accords: at most ${STABILITY_TEAMS} teams.` : 'Singularity Expansion: any number of teams.'">
          <template #actions><SegControl v-model="prefs.maxTeams" label="Mode" :options="MODES" /></template>
        </SectionHead>
        <Fold v-model:open="controlsOpen" card title="Change the plan" :note="controlsNote" class="mx-controls" data-test-matrix-controls>
          <div class="mx-controls__grid">
            <label>
              <span class="mx-label">Emergency Agent (+1 Vigor)</span>
              <select v-model="emergencyModel" class="select select-bordered w-full" data-test-matrix-emergency>
                <option value="">None</option>
                <option v-for="r in pools" :key="r.appKey" :value="r.appKey">{{ poolName(r.appKey) }}</option>
              </select>
              <span class="mx-help" data-test-matrix-emergency-note>{{ emergencyNote }}</span>
            </label>
            <div>
              <label>
                <span class="mx-label">Leave a resonator out of every team</span>
                <select ref="excludeSelect" class="select select-bordered w-full" data-test-matrix-exclude @change="onExclude">
                  <option value="">Choose a resonator</option>
                  <option v-for="r in excludable" :key="r.appKey" :value="r.appKey">{{ nameOf(r.appKey) }}</option>
                </select>
              </label>
              <button v-if="unbuiltLeft.length" type="button" class="plus-btn mt-2" :title="unbuiltLeft.map(nameOf).join(', ')" data-test-matrix-exclude-unbuilt @click="choose(excludeUnbuilt, 'Those with no echoes yet are left out.', excludeSelect)">
                Leave out the {{ unbuiltLeft.length }} with no echoes yet
              </button>
            </div>
          </div>
          <p class="mx-help">Pin a team to keep it in the plan, or rule it out, on its card. Vigor is counted separately for the two modes.</p>
        </Fold>

        <ol v-if="plan.teams.length" class="mx-teams" :class="{ 'mx-old': running }" data-test-matrix-teams>
          <MatrixTeamCard v-for="(t, i) in plan.teams" :key="t.id" :team="t" :rank="i + 1" :share="plan.total ? t.dpr / plan.total : 0" :characters="characters" @pin="onPin" @ban="onBan" />
        </ol>
        <EmptyState v-else title="Your choices leave no team to field" text="Bring a resonator back, or allow a team again." compact data-test-matrix-nothing-left>
          <template #actions><button type="button" class="plus-btn plus-btn--primary" @click="choose(resetChoices, 'Choices reset.')">Reset choices</button></template>
        </EmptyState>
        <p v-if="unbuiltFielded.length" class="mx-note" data-test-matrix-unbuilt-note>
          <b>No echoes yet:</b> {{ list(unbuiltFielded.map(nameOf)) }} {{ unbuiltFielded.length === 1 ? "has" : "have" }} none in your account, so a standard build stands in. "Build my team" on the card picks real ones.
        </p>
        <p v-if="freeFielded.length" class="mx-note" data-test-matrix-free-note>
          The plan counts resonators everyone gets, even if you have not set them up: {{ list(freeFielded.map(nameOf)) }}.
        </p>
      </section>

      <!-- who is left -->
      <section v-if="plan.bench.length" aria-labelledby="mx-bench" data-test-matrix-bench>
        <SectionHead id="mx-bench" title="Resonators with Vigor left" :count="benchAtLimit ? null : plan.bench.length" />
        <!-- at the team limit everyone else is left over: one line, not thirty rows -->
        <p v-if="benchAtLimit" class="plus-section-sub" data-test-matrix-bench-limit>The team limit is reached: {{ plan.bench.length }} other resonators keep their Vigor.</p>
        <ul v-else class="mx-bench">
          <li v-for="b in plan.bench" :key="b.appKey" :data-test-matrix-bench-row="b.appKey">
            <CharacterAvatar :id="keyOf(b.appKey)" :size="28" />
            <span class="min-w-0 flex-1 leading-tight">
              <span class="mx-bench__name">{{ poolName(b.appKey) }}</span>
              <span class="mx-bench__why">{{ BENCH_WHY[b.reason] }}</span>
            </span>
            <span class="plus-num text-sm shrink-0">{{ b.vigor - b.used }} of {{ b.vigor }} left</span>
          </li>
        </ul>
      </section>

      <div class="plus-stack plus-stack--item">
        <!-- what each fielded resonator carries: worked out while it is open (a pinned team's members cost a plan each) -->
        <Fold v-if="plan.teams.length" v-model:open="worthOpen" card title="What each resonator adds to this plan" data-test-matrix-worth>
          <template v-if="worthOpen">
            <p class="mx-help mb-2">
              The damage the plan would lose without the resonator, planned again around the gap.
              <template v-if="worthRows.some((w) => w.pinned)"> Without someone of a pinned team that pin goes too, so a pin that costs more than the resonator adds reads below zero.</template>
            </p>
            <ul class="mx-rows">
              <li v-for="w in worthRows" :key="w.appKey" :data-test-matrix-worth-row="w.appKey">
                <CharacterAvatar :id="keyOf(w.appKey)" :size="28" />
                <span class="mx-rows__name">{{ nameOf(w.appKey) }}<span v-if="w.pinned" class="plus-tag ml-1.5">pinned team</span></span>
                <span class="mx-rows__fig plus-num">{{ fmtInt(w.dpr) }}</span>
                <span class="mx-rows__pct plus-num">{{ fmtPct(plan.total ? w.dpr / plan.total : 0) }}</span>
              </li>
            </ul>
          </template>
        </Fold>

        <!-- every other team -->
        <Fold v-model:open="othersOpen" card title="Every other team you can field" :note="fmtInt(others.length)" data-test-matrix-others>
          <template v-if="othersOpen">
            <label class="mx-filter">
              <span>With</span>
              <select v-model="otherFilter" class="select select-bordered min-w-0" aria-label="Show only the teams with this resonator" data-test-matrix-others-filter>
                <option value="">anyone</option>
                <option v-for="r in pools" :key="r.appKey" :value="r.appKey">{{ poolName(r.appKey) }}</option>
              </select>
              <span class="mx-filter__count plus-num">{{ otherRows.length }} of {{ otherMatches.length }}</span>
            </label>
            <ul class="mx-rows">
              <!-- a team ruled out: grey portraits and a struck name, not a dim of the row (its small print is dimmed already) -->
              <li v-for="t in otherRows" :key="t.id" class="flex-wrap" :data-test-matrix-other="t.id">
                <TeamFaces :ids="facesOf(t)" :size="28" :class="{ grayscale: isBanned(t.id) }" />
                <span class="mx-rows__name basis-40">
                  <span :class="{ 'line-through': isBanned(t.id) }">{{ labelOf(t) }}</span>
                  <span class="mx-bench__why plus-num">{{ fmtInt(t.dpr) }} damage per rotation<template v-if="isBanned(t.id)">, ruled out</template></span>
                </span>
                <span class="flex items-center gap-1 ml-auto">
                  <button v-if="!isBanned(t.id)" type="button" class="plus-btn" :aria-label="`Pin ${labelOf(t)}`" :data-test-matrix-other-pin="t.id" @click="onPin(t.id)">Pin</button>
                  <button type="button" class="plus-btn plus-btn--ghost" :aria-label="`${isBanned(t.id) ? 'Allow' : 'Rule out'} ${labelOf(t)}`" :data-test-matrix-other-ban="t.id" @click="onBan(t.id)">{{ isBanned(t.id) ? "Allow" : "Rule out" }}</button>
                </span>
              </li>
            </ul>
            <button v-if="otherRows.length < otherMatches.length" type="button" class="plus-btn mt-2" data-test-matrix-others-more @click="otherLimit += OTHERS_STEP">Show {{ Math.min(OTHERS_STEP, otherMatches.length - otherRows.length) }} more</button>
          </template>
        </Fold>

        <Fold v-if="skippedText || check.stopped.length" card title="Teams that could not be counted" data-test-matrix-skipped>
          <p v-if="skippedText" class="mx-help">{{ skippedText }}</p>
          <template v-if="check.stopped.length">
            <p class="mx-help mt-1">wuwa_calc could not run {{ check.skipped.error === 1 ? "one team" : `${check.skipped.error} teams` }} on your account:</p>
            <ul class="mx-help list-disc pl-5">
              <li v-for="(s, i) in check.stopped" :key="i">{{ s.message || s.names.join(", ") }}</li>
            </ul>
          </template>
        </Fold>
      </div>
    </template>

    <!-- the phase the game is running (the game's data): under the plan, so nothing above moves when it arrives -->
    <MatrixPhaseCard
      v-if="gamePhase.detail.value && gamePhase.running.value"
      :detail="gamePhase.detail.value"
      :running="gamePhase.running.value"
      :name-of="nameOf"
      :is-known="isKnown"
      :owns="ownsPool"
      :planner="accountKnown ? buffs : null"
      :start-open="phaseOpen"
    />
    <p v-else-if="gamePhase.opens.value" class="mx-note" data-test-matrix-phase-opens>
      Phase {{ gamePhase.opens.value.number }} of {{ gamePhase.opens.value.cycle }} opens {{ fmtWhen(gamePhase.opens.value.atMs, gamePhase.now.value, "local", 0) }} your time. Its bosses, Matrix Buffs and Emergency Agent show here once it has.
    </p>
    <p v-else-if="gamePhase.error.value" class="mx-note" data-test-matrix-phase-error>This phase's bosses and buffs: {{ gamePhase.error.value }}</p>

    <Fold card title="New in 4.0" note="three rules" data-test-matrix-new-rules>
      <ul class="mx-help list-disc pl-5">
        <li>Stage rewards count the enemy waves you defeat in total. Up to 3.8 they counted points.</li>
        <li>Reach 56,000 points in Singularity Expansion during Nightmare's End, and you can skip Stability Accords in the next phase of this cycle: its rewards unlock at once.</li>
        <li>Computational Support, in Singularity Expansion, twice per phase: choose three 5★ resonators you own with full Vigor. It uses up all their Vigor, and enemies take 45% more damage.<template v-if="supporters >= 3"> Under "Resonators with Vigor left" you have {{ supporters }} of them.</template> This plan does not count it.</li>
      </ul>
      <p class="mx-help">From <a :href="KURO_NOTICE_URL(MATRIX_4_0_ARTICLE)" target="_blank" rel="noopener noreferrer" class="plus-link">Kuro's notice on Endstate Matrix in version 4.0</a>, read on Dec 24, 2026.</p>
    </Fold>

    <NextLinks v-if="hasAccount" :links="NEXT" />

    <!-- the rules and the credits -->
    <Fold card data-test-matrix-rules>
      <div class="plus-prose mx-rules">
        <p v-if="check" data-test-matrix-checked>{{ fmtInt(check.scanned) }} team builds worked out, {{ fmtInt(check.teams.length) }} teams you can field, at your own sequences, weapons and substats, each on the best set for the team, with Matrix Buffs on. The figures come from a simulation played perfectly.</p>
        <p><b>The game's rules this plan follows.</b> A team is 3 resonators. Each time a resonator takes part in a challenge, 1 Vigor is spent, and a resonator with 0 Vigor cannot be deployed. Stability Accords takes at most 3 teams, Singularity Expansion any number, and Vigor is counted separately for the two. The plan reads each team's run as one challenge, so a resonator with 2 Vigor may stand in two teams.</p>
        <p>
          <b>Vigor per resonator:</b> 2 for {{ twoVigorText }}, 1 for everyone else, and Rover is one resonator whatever the element.
          The Emergency Agent's extra point is filled in from the game's data where it names one for the running phase, and is yours to change above. Check in game.
        </p>
        <p v-if="buffs.modelled.length || buffs.none.length" data-test-matrix-buffs>
          <b>Matrix Buffs.</b> A resonator's own Matrix Buff is in the figures only where Riley's simulator models one: among your teams, for {{ buffs.modelled.length ? list(buffs.modelled.map(nameOf).sort()) : "nobody" }} (▲ on a card).
          <template v-if="buffs.none.length">The simulator models none for {{ list(buffs.none.map(nameOf).sort()) }}, so they play without one here, also where the game gives them one.</template>
        </p>
        <p><b>Weapons and echoes.</b> The game lets no two resonators use the same weapon or echo, and gear a resonator has already fought with in the phase stays theirs. Everyone is read with the weapon and the substats they wear in your account, which cannot clash. The echo sets are the best for each team, so a set may still have to be farmed. "No echoes yet" and "≈" (a stand-in weapon) mark gear a team still needs.</p>
        <p>
          <b>Not in the plan:</b> this phase's bosses, their attributes and resistances, the Power Circuits, trial resonators, and which team meets which boss.
          Kits, rotations, the way the teams are shared out and the neutral score are Riley31415's wuwa_calc.
          <RouterLink to="/roster-value" class="plus-link">Roster value</RouterLink> plans the same way on a standard build, so its total differs from this one.
        </p>
      </div>
    </Fold>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /matrix: the Endstate Matrix plan (src/sim/README.md § Matrix plan). The teams to field for the
// most damage within each resonator's Vigor, on Riley's engine at the account's own state with Matrix Buffs on, and
// the player's say over it: the mode's team limit, the phase's Emergency Agent, teams pinned or ruled out, resonators
// left out.
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import { announce } from "../a11y/announcer";
import { keepPlace } from "../a11y/keepPlace";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterMeta, characterShortName, teamLabel } from "../display/names";
import WorkStatus from "../display/WorkStatus.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import EmptyState from "../ui/EmptyState.vue";
import Fold from "../ui/Fold.vue";
import InfoPop from "../ui/InfoPop.vue";
import NextLinks, { type NextLink } from "../ui/NextLinks.vue";
import Notice from "../ui/Notice.vue";
import ProgressCard from "../ui/ProgressCard.vue";
import RunStatus, { type RunState } from "../ui/RunStatus.vue";
import SectionHead from "../ui/SectionHead.vue";
import SegControl from "../ui/SegControl.vue";
import SkelRows from "../ui/SkelRows.vue";
import StatTile from "../ui/StatTile.vue";
import TeamFaces from "../ui/TeamFaces.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import { fmtCompact, fmtInt, fmtPct, MINUS } from "../display/format";
import { SOLVE_AGAIN } from "../display/terms";
import { accountKeyOf } from "../rankings/rileyNames";
import MatrixTeamCard from "./MatrixTeamCard.vue";
import { matrixBuffsOf, supportReady, vigorPool, type BenchEntry, type MatrixTeam, type PinDrop } from "./matrixPlan";
import { MATRIX_CIRCUIT, MATRIX_ROTATIONS } from "./matrixScore";
import { STABILITY_TEAMS, useMatrix } from "./useMatrix";
import MatrixPhaseCard from "./MatrixPhaseCard.vue";
import { allCharactersList } from "../../characters/characters";
import { useMatrixPhase } from "./useMatrixPhase";
import { fmtWhen } from "../today/format";
import { emergencyNoteOf } from "./matrixPhase";
import { KURO_NOTICE_URL } from "../today/rules";

/** Kuro's 4.0 notice: its rules stand in pictures, copied by hand into "New in 4.0" */
const MATRIX_4_0_ARTICLE = 5956;

useDocumentTitle(
  "Matrix plan — Wuthering Waves Calculator & Optimizer",
  "Endstate Matrix team planner: the teams to field for the most damage within each resonator's Vigor, solved on your own sequences, weapons and substats with Matrix Buffs on.",
);

/** the phase the game is running, out of the game-data feed: null until the guard is sure (useMatrixPhase) */
const gamePhase = useMatrixPhase();
/** when the next phase opens, first in the head (a phone shows two lines of it): the note about it stands under the plan */
const opensLine = computed(() => (gamePhase.opens.value ? `${gamePhase.opens.value.cycle} opens ${fmtWhen(gamePhase.opens.value.atMs, gamePhase.now.value, "local", 0)} your time. ` : ""));
const { prefs, hasAccount, check, savedAt, stale, running, progress, eta, soFar, error, compute, retry, cancel, roster, pools, plan, best, cost, worth, unbuilt, others, togglePin, toggleBan, toggleExclude, excludeUnbuilt, resetChoices, emergency, chooseEmergency } = useMatrix({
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
/** the portraits in the order of the name: the main DPS first */
const facesOf = (t: MatrixTeam): string[] => [...t.members].sort((a, b) => Number(b.mainDps) - Number(a.mainDps)).map((m) => keyOf(m.appKey));
const labelOf = (t: MatrixTeam): string => teamLabel(t.appKeys.map(keyOf), mainKey(t));
const byId = computed(() => new Map((check.value?.teams ?? []).map((t) => [t.id, t])));
/** a team id as words, also for one the check no longer has */
const labelOfId = (id: string): string => {
  const t = byId.value.get(id);
  return t ? labelOf(t) : id.split("+").map(nameOf).join(" · ");
};

const list = (items: string[]): string => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const runState = computed<RunState>(() => (running.value ? "working" : error.value ? "failed" : !check.value ? "idle" : stale.value ? "changed" : "fresh"));
/** rows of the list shown while the first plan is worked out */
const SO_FAR = 6;
const MODES = [
  { value: 0 as const, label: "Any number", title: "Singularity Expansion", attrs: { "data-test-matrix-mode": "expansion" } },
  { value: STABILITY_TEAMS as 3, label: `${STABILITY_TEAMS} teams`, title: "Stability Accords", attrs: { "data-test-matrix-mode": "stability" } },
];
const NEXT: NextLink[] = [
  { title: "Tower of Adversity", text: "How many crests your teams reach this season", to: "/endgame" },
  { title: "Roster value", text: "Which resonator would add the most to your account", to: "/roster-value" },
  { title: "Energy check", text: "Whether each build has the Energy Regen its team needs", to: "/energy" },
];

/* the phase's facts and the player's choices */
const emergencyModel = computed({
  get: () => {
    const k = emergency.value.appKey;
    return (k && pools.value.find((r) => vigorPool(r.appKey) === vigorPool(k))?.appKey) || "";
  },
  set: (v: string) => chooseEmergency(v || null),
});
/** where the Emergency Agent in the plan came from, said beside the picker */
const emergencyNote = computed(() =>
  emergencyNoteOf({ phase: gamePhase.detail.value, source: emergency.value.source, chosenFor: prefs.emergencyPhase ?? null, agent: emergency.value.appKey, agentName: phaseAgentName.value, accountKnown: accountKnown.value }),
);
/** what the page knows of the account: a check of the account as it is now (before the first solve ends, or while the
 *  check on screen is of an earlier state of the account, it says nothing about who is or is not on it) */
const accountKnown = computed(() => !!check.value && !stale.value);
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
  const key = select.value;
  if (key) void choose(() => toggleExclude(key), `${nameOf(key)} is left out.`);
  select.value = "";
}
const onRoster = computed(() => new Set((check.value?.roster ?? []).map((r) => r.appKey)));
const leftOut = computed(() => prefs.exclude.filter((k) => onRoster.value.has(k)).map((k) => ({ appKey: k, name: nameOf(k), cost: plan.value?.excludedCost[k] ?? 0 })));
const unbuiltLeft = computed(() => unbuilt.value.filter((k) => !prefs.exclude.includes(k)));
const unbuiltFielded = computed(() => {
  const none = new Set(unbuilt.value);
  return [...new Set((plan.value?.teams ?? []).flatMap((t) => t.appKeys))].filter((k) => none.has(k));
});
/** resonators everyone gets, fielded without having been set up (the calculator holds no weapon for them) */
const freeFielded = computed(() => {
  const owned = characters.value ?? {};
  return [...new Set((plan.value?.teams ?? []).flatMap((t) => t.appKeys))].filter((k) => !owned[keyOf(k)]?.weapon);
});
const controlsOpen = ref(false);
/** what the pickers are set to, on the closed line */
const controlsNote = computed(() => (emergency.value.appKey ? `Emergency Agent: ${poolName(emergency.value.appKey)}` : ""));
const ruledOut = computed(() => prefs.banned.filter((id) => byId.value.has(id)).map((id) => ({ id, label: labelOfId(id) })));
const isBanned = (id: string): boolean => prefs.banned.includes(id);
/** The player's say over the plan: the card or the chip pressed is gone after it, so the keyboard goes on from what took its
 *  place, and a screen reader hears what was done and what the choices cost now (batch 36, reach-06). */
const excludeSelect = ref<HTMLElement | null>(null);
async function choose(change: () => void, done: string, spare?: HTMLElement | null): Promise<void> {
  await keepPlace(change, () => [spare, document.getElementById("mx-teams")]);
  const c = cost.value;
  announce(`${done} ${!c ? "This is the best plan." : c.dpr ? `Your choices cost ${fmtInt(c.dpr)} damage, ${costShare(c.share)}.` : "Your choices cost nothing."}`);
}
const onBan = (id: string): Promise<void> => choose(() => toggleBan(id), `${labelOfId(id)} is ${isBanned(id) ? "allowed again" : "ruled out"}.`);
const onPin = (id: string): Promise<void> => choose(() => togglePin(id), `${labelOfId(id)} is ${prefs.pinned.includes(id) ? "no longer pinned" : "pinned"}.`);
const costShare = (share: number): string => (share < 0.001 ? "under 0.1%" : fmtPct(share));
const PIN_WHY: Record<PinDrop, string> = {
  gone: "no longer a team you can field",
  banned: "you also ruled it out",
  excluded: "a member is left out",
  limit: "the team limit was full with earlier pins",
  vigor: "an earlier pin uses a member's Vigor",
};
const droppedPins = computed(() => (plan.value?.droppedPins ?? []).map((id) => ({ id, label: labelOfId(id), why: PIN_WHY[plan.value!.droppedWhy[id] ?? "gone"] })));

const BENCH_WHY: Record<BenchEntry["reason"], string> = {
  excluded: "left out by you",
  noTeam: "no team you can field",
  partnerOut: "every team needs someone you left out",
  limit: "the team limit is reached",
  spent: "no team fits the Vigor left",
};

// at the limit everyone not fielded is left over, whatever else is true of them
const benchAtLimit = computed(() => !!plan.value && plan.value.maxTeams !== null && plan.value.teams.length >= plan.value.maxTeams);

/** three are needed; at the team limit the bench is one line and names nobody */
const supporters = computed(() => (hasAccount.value && plan.value && !benchAtLimit.value ? supportReady(plan.value.bench, (key) => characterMeta(key)?.rarity ?? 0).length : 0));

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
/* a plan being worked out again: the old one stays, quieter */
.mx-old {
  opacity: 0.6;
}
/* two and two on a phone; one under the other where a tile would be under 6.5 rem (200 % text): the score ran out of its tile */
@media (max-width: 479.98px) {
  .mx > .plus-stats {
    grid-template-columns: repeat(auto-fit, minmax(max(50% - 0.3rem, min(100%, 6.5rem)), 1fr));
  }
}
.mx-teams {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 26rem), 1fr));
  gap: var(--plus-gap-item, 0.6rem);
  margin-top: var(--plus-gap-item, 0.6rem);
}
.mx-controls__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: 1rem;
}
.mx-label {
  display: block;
  margin-bottom: 0.3rem;
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
}
.mx-help,
.mx-note {
  display: block;
  max-width: 75ch;
  margin-top: 0.4rem;
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.45;
  color: oklch(var(--bc) / 0.75);
}
.mx-choices {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  font-size: var(--plus-fs-body, 0.9rem);
}
.mx-choices__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}
.mx-choices__line p {
  flex: 1 1 14rem;
}
.mx-choices__warn {
  margin-bottom: 0.4rem;
  padding-left: 0.6rem;
  border-left: 3px solid oklch(var(--wa));
}
.mx-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.mx-chips__what {
  align-self: center;
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
}
.mx-chip {
  max-width: 100%;
  min-height: 2rem;
  padding: 0.25rem 0.65rem;
  border: 1px solid oklch(var(--bc) / 0.25);
  border-radius: 0.55rem;
  background: oklch(var(--b2));
  color: oklch(var(--bc));
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.3;
  text-align: left;
  overflow-wrap: anywhere;
}
.mx-chip:hover {
  border-color: oklch(var(--bc) / 0.5);
}
.mx-bench {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  gap: 0.5rem 1.25rem;
}
.mx-bench li,
.mx-rows li {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
}
.mx-bench__name {
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 600;
}
.mx-bench__why {
  display: block;
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.72);
}
.mx-rows li {
  padding: 0.5rem 0;
  border-top: 1px solid oklch(var(--bc) / 0.1);
}
.mx-rows li:first-child {
  border-top: 0;
}
.mx-rows.plus-card {
  padding-block: 0.25rem;
}
/* wide: two columns, so a name and its figure stand together; the ranks go down the first, then the second */
@media (min-width: 1024px) {
  .mx-sofar {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(3, auto);
    grid-auto-columns: minmax(0, 1fr);
    column-gap: 2.5rem;
  }
  .mx-sofar li:nth-child(3n + 1) {
    border-top: 0;
  }
}
.mx-rows__name {
  flex: 1 1 0;
  min-width: 0;
  font-size: var(--plus-fs-body, 0.9rem);
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.mx-rows__name.basis-40 {
  flex-basis: 10rem;
}
.mx-rows__fig {
  flex: none;
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 600;
}
.mx-rows__pct {
  flex: none;
  width: 3.4rem;
  font-size: var(--plus-fs-small, 0.8rem);
  text-align: right;
  color: oklch(var(--bc) / 0.72);
}
.mx-filter {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  font-size: var(--plus-fs-small, 0.8rem);
}
.mx-filter__count {
  margin-left: auto;
  white-space: nowrap;
  color: oklch(var(--bc) / 0.72);
}
.mx-rules p + p {
  margin-top: 0.6rem;
}
/* the narrowest phones: the figures go under the name, which was broken inside a word beside them */
@media (max-width: 389.98px) {
  .mx-rows li:has(> .mx-rows__fig) {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 0 0.6rem;
  }
  .mx-rows li > :first-child:has(~ .mx-rows__fig) {
    grid-row: 1 / span 2;
  }
  .mx-rows li > .mx-rows__name:has(~ .mx-rows__fig) {
    grid-column: 2 / -1;
  }
  .mx-rows li > .mx-rows__fig {
    grid-column: 2;
    justify-self: start;
  }
}
/* eight digits at 130 % text ran 18 px out of a half-width tile at 360 px */
@media (max-width: 480px) {
  [data-test-matrix-total] {
    font-size: min(1em, 6vw);
  }
}
</style>
