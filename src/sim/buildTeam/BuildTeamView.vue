<template>
  <Nav cur-page="build-team" :disable-mobile-nav="true"></Nav>
  <div class="bt plus-page" data-test-build-team :data-phase="phase">
    <!-- one team open: the bar every team page wears, then the steps -->
    <div v-if="team && mode === 'team' && phase !== 'pick'" class="bt-open">
      <TeamBar :character-ids="memberIds" :team-id="team.id || null" :name="team.id ? team.name : null" here="gear" :hold="phase === 'loading'" :back="BACK" :dps-attrs="{ 'data-test-build-team-riley': '' }" data-test-build-team-team>
        <template #end>
          <ol class="bt-steps" aria-label="Steps">
            <li v-for="(s, i) in STEPS" :key="s" :class="{ 'bt-steps__on': stepIndex === i, 'bt-steps__done': stepIndex > i }" :aria-current="stepIndex === i ? 'step' : undefined">
              <span class="bt-steps__n">{{ i + 1 }}</span><span class="bt-steps__t"><span class="bt-steps__long">{{ s }}</span><span class="bt-steps__short">{{ STEPS_SHORT[i] }}</span></span>
            </li>
          </ol>
        </template>
        <p v-if="plans?.riley && plans.rileyWarning" class="bt-team__warning" role="note" data-test-build-team-riley-warning>{{ plans.rileyWarning }}</p>
        <p v-else-if="plans && !plans.riley && plans.rileyNote" class="bt-team__warning" data-test-build-team-riley-note>{{ plans.rileyNote }}</p>
      </TeamBar>
    </div>
    <PlusPageHeader v-else title="Build my team" :intro="mode === 'account' ? ACCOUNT_INTRO : TEAM_INTRO" class="bt-head">
      <template #nav>
        <nav class="plus-seg" aria-label="What to build" data-test-build-team-mode>
          <RouterLink :to="BACK.to" class="plus-seg__item" :aria-current="mode === 'team' ? 'page' : undefined" data-test-build-team-mode-team>One team</RouterLink>
          <RouterLink :to="{ path: '/build-team', query: { mode: 'account' } }" class="plus-seg__item" :aria-current="mode === 'account' ? 'page' : undefined" data-test-build-team-mode-account>Whole account</RouterLink>
        </nav>
      </template>
    </PlusPageHeader>

    <WorkStatus v-if="mode === 'team'" :busy="phase === 'running'" busy-text="Building your team" :done-text="phase === 'result' ? 'Your team\'s builds are ready' : phase === 'plan' ? 'Building stopped' : ''" />

    <!-- nothing to build from: the echoes come first, in both modes (batch 21 teamtools-08) -->
    <EmptyState
      v-if="noEchoes && (mode === 'account' || phase === 'pick')"
      title="Import your echoes first"
      :text="`Build my team re-gears ${mode === 'account' ? 'your teams' : 'a team'} from the echoes you own, and this browser has none yet.`"
      account
      compact
      class="mb-4"
      data-test-build-team-no-echoes
    />
    <!-- echoes, and fewer than three to give them to: the way on, not three lists with nothing in them -->
    <EmptyState v-else-if="few && (mode === 'account' || phase === 'pick')" :title="setUpTitle" text="A team needs three resonators with a weapon in the calculator. They may be without echoes: this page picks those." :ways="setUpWays" compact class="mb-4" data-test-build-team-few />
    <BuildAccountPanel v-if="mode === 'account' && !noEchoes && !few" />

    <Notice v-if="mode === 'team' && error && phase !== 'error'" tone="warn" :summary="error" role="alert" class="mb-4" data-test-build-team-error />
    <div v-if="mode === 'team' && only && team && phase !== 'pick'" role="status" class="bt-only" data-test-build-team-only>
      <span v-if="memberSlots.length > 1">{{ onlyBare ? "Picking echoes only for" : "Re-gearing only" }} <b>{{ shortName(only) }}</b>: teammates keep the echoes they wear.</span>
      <!-- a character in no team you can field: a team of one, nobody else to keep or build -->
      <span v-else-if="onlyBare">Picking echoes for <b>{{ shortName(only) }}</b> alone, from the echoes you own.</span>
      <span v-else>Re-gearing <b>{{ shortName(only) }}</b> alone (in no team you can field).</span>
      <button v-if="memberSlots.length > 1" type="button" class="plus-btn" :disabled="phase === 'running'" data-test-build-team-whole @click="wholeTeam">Build the whole team</button>
    </div>

    <div v-if="mode === 'team' && phase === 'pick'" class="plus-stack">
      <BuildTeamPicker v-if="teamStore.teams.length || !(noEchoes || few)" />
      <BuildTeamChooser v-if="!noEchoes && !few" :teams="teamStore.teams" :characters="characterStore.characters" />
    </div>

    <template v-else-if="mode === 'team' && team">
      <!-- loading the plan -->
      <section v-if="phase === 'loading'" class="bt-grid" aria-busy="true" data-test-build-team-loading>
        <div v-for="n in memberIds.length || 3" :key="n" class="bt-card bt-skel">
          <div class="flex items-center gap-3"><span class="skeleton size-11 rounded-full"></span><span class="skeleton h-4 w-28 rounded"></span></div>
          <span class="skeleton h-3 w-3/4 rounded"></span><span class="skeleton h-3 w-2/3 rounded"></span><span class="skeleton h-3 w-1/2 rounded"></span>
        </div>
        <p class="bt-grid__note">Working out the best sets and stats for each resonator…</p>
      </section>

      <Notice v-else-if="phase === 'error'" tone="error" title="This team could not be built." :summary="error ?? ''" role="alert" data-test-build-team-fatal>
        <template #actions>
          <button v-if="error === STALE_TAB_ERROR" type="button" class="plus-btn plus-btn--primary" data-test-build-team-reload @click="reloadPage">Reload page</button>
          <button v-else type="button" class="plus-btn plus-btn--primary" data-test-build-team-retry @click="retry">{{ TRY_AGAIN }}</button>
          <RouterLink :to="BACK.to" class="plus-btn">Choose another team</RouterLink>
        </template>
      </Notice>

      <!-- step 1: the plan -->
      <template v-if="phase === 'plan' && plans">
        <BuildTeamSwitch v-if="prioritySlots.length > 1" v-model="shown" :slots="prioritySlots" :ids="team.characterIds" />
        <section class="bt-grid">
          <BuildTeamPlanCard
            v-for="slot in prioritySlots"
            :key="slot"
            :class="{ 'bt-phone-hide': shown !== slot }"
            :plan="plans.plans[slot]!"
            :character-id="team.characterIds[slot]!"
            :priority="only ? 1 : order.indexOf(slot) + 1"
            :count="only ? 1 : order.length"
            :er-floor="erFloors[slot] ?? null"
            :current-er="currentEr[slot] ?? null"
            :current-main-echo="currentMainEcho(slot)"
            :options="options"
            :objective="objectiveOf(slot)"
            @move="(d: number) => move(slot, d)"
            @update:er-floor="(v: number | null) => (erFloors[slot] = v)" />
        </section>

        <section class="mt-4" data-test-build-team-options>
          <Fold title="Options" :note="optionsNote" card>
          <div class="bt-options__grid">
            <label class="bt-opt"><input v-model="options.useSets" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-build-team-opt="useSets" /><span><b>The plan's sets</b><small>Only echoes of each member's planned Sonata sets.</small></span></label>
            <label class="bt-opt"><input v-model="options.useMainStats" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-build-team-opt="useMainStats" /><span><b>The plan's main stats</b><small>Per cost, only the main stats the plan wears; eased when your echoes can't fill it.</small></span></label>
            <label class="bt-opt"><input v-model="options.keepMainEcho" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-build-team-opt="keepMainEcho" /><span><b>Keep current main echoes</b><small>Each member keeps the main echo worn now.</small></span></label>
            <label class="bt-opt"><input v-model="options.takeFromOthers" type="checkbox" class="toggle toggle-sm toggle-warning" data-test-build-team-opt="takeFromOthers" /><span><b>Take echoes other resonators wear</b><small>{{ wornOutsideCount }} echoes are worn by resonators outside this team. Off: they are left alone. On: a build may share them, and nothing is taken off anyone.</small></span></label>
            <label class="bt-opt"><input v-model="options.tryAllOrders" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-build-team-opt="tryAllOrders" /><span><b>Try every priority order</b><small>When members compete for the same echoes, all six orders are tried and the best team kept.</small></span></label>
          </div>
          </Fold>
        </section>

        <div ref="actionsBar" class="bt-actions wt-plus-bar">
          <button ref="runButton" type="button" class="plus-btn plus-btn--primary bt-actions__run" :disabled="!runnable" data-test-build-team-run @click="build">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" stroke-linejoin="round" /></svg>
            Build from my echoes
          </button>
          <span class="bt-actions__hint plus-section-sub">{{ only ? `Only ${shortName(only)}; teammates keep their echoes.` : `Picks in this order: ${order.map((s) => shortName(team!.characterIds[s]!)).join(", ")}.` }} Nothing is saved until you press Save.</span>
        </div>
      </template>

      <!-- step 2: running -->
      <section v-else-if="phase === 'running'" class="bt-card bt-run" data-test-build-team-running>
        <div class="bt-section-head">
          <h2 class="bt-h2">Building…</h2>
          <button ref="cancelButton" type="button" class="plus-btn" data-test-build-team-cancel @click="cancel">Cancel</button>
        </div>
        <ul class="bt-run__list">
          <li v-for="slot in prioritySlots" :key="slot" class="bt-run__row" :data-test-build-team-progress="team.characterIds[slot]">
            <CharacterAvatar :id="team.characterIds[slot]!" :size="32" />
            <div class="bt-run__body">
              <div class="bt-run__top">
                <span class="font-semibold">{{ shortName(team.characterIds[slot]!) }}</span>
                <span class="bt-run__phase">{{ phaseText(progress[slot]?.phase) }}</span>
              </div>
              <progress class="progress progress-primary w-full" :value="barValue(slot)" max="100"></progress>
              <span class="bt-run__n tabular-nums">{{ fmtInt(progress[slot]?.processed ?? 0) }} combinations checked</span>
            </div>
          </li>
        </ul>
        <p class="plus-section-sub">Settings › Preferences sets how much of this computer it uses.</p>
      </section>

      <!-- step 3: result -->
      <template v-else-if="phase === 'result' && result">
        <section class="bt-summary" data-test-build-team-summary>
          <h2 ref="resultHead" tabindex="-1" class="sr-only">Your team's new builds</h2>
          <div v-if="result.team" class="bt-kpi" :aria-busy="teamFigureBusy" data-test-build-team-team-total>
            <span class="bt-kpi__k">Team rotation</span>
            <span class="bt-kpi__v tabular-nums" :class="{ 'opacity-50': teamFigureBusy }">{{ compactNum(result.team.before) }} → {{ compactNum(teamFigure?.after) }}</span>
            <span class="bt-delta" :class="[`bt-delta--${deltaTone(result.team.before, teamFigure?.after)}`, { 'opacity-50': teamFigureBusy }]" data-test-build-team-team-delta>{{ deltaText(result.team.before, teamFigure?.after) }}</span>
            <span class="bt-kpi__s" data-test-build-team-team-source>avg damage per rotation in {{ OWN_ENGINE }}{{ teamFigure?.dpsAfter ? ` · ${compactNum(teamFigure.dpsAfter)} DPS` : "" }}</span>
          </div>
          <div v-if="rankedFigure" class="bt-kpi" data-test-build-team-ranked>
            <span class="bt-kpi__k">Team on My account</span>
            <span class="bt-kpi__v tabular-nums">{{ compactNum(rankedFigure.base) }} → {{ compactNum(rankedFigure.avgDamage) }}</span>
            <span class="bt-delta" :class="`bt-delta--${deltaTone(rankedFigure.base, rankedFigure.avgDamage)}`" data-test-build-team-ranked-delta>{{ deltaText(rankedFigure.base, rankedFigure.avgDamage) }}</span>
            <span class="bt-kpi__s">avg team damage per rotation, as My account scores it</span>
          </div>
          <div v-if="plans?.dpsMine" class="bt-kpi" data-test-build-team-riley-dps>
            <span class="bt-kpi__k">wuwa_calc at your account</span>
            <!-- a member who gets echoes here and wears none today: the DPS from before counts standard ones, nobody's figure -->
            <span class="bt-kpi__v tabular-nums">
              <template v-if="!standIns.length">{{ compactNum(plans.dpsMine) }} → </template><template v-if="rileyAfter != null">{{ compactNum(rileyAfter) }}</template><span v-else-if="rileyAfterBusy" class="loading loading-dots loading-xs align-middle"></span><template v-else>—</template>
            </span>
            <span v-if="rileyAfter != null && !standIns.length" class="bt-delta" :class="`bt-delta--${deltaTone(plans.dpsMine, rileyAfter)}`">{{ deltaText(plans.dpsMine, rileyAfter) }}</span>
            <span class="bt-kpi__s">team DPS with the ticked builds</span>
            <span v-if="standIns.length" class="bt-kpi__s" data-test-build-team-riley-stand-in>Today's DPS is left out. In it, {{ standIns.join(" ") }}</span>
          </div>
          <div v-if="plans?.dpsHigh" class="bt-kpi" data-test-build-team-high>
            <span class="bt-kpi__k">Gap to High Invest</span>
            <span class="bt-kpi__v tabular-nums">{{ highGap }}</span>
            <span class="bt-kpi__s">wuwa_calc's High Invest build: {{ compactNum(plans.dpsHigh) }} DPS</span>
          </div>
          <p v-if="tickNote" class="bt-summary__line" data-test-build-team-tick-note>{{ tickNote }}</p>
          <p v-if="changeNote" class="bt-summary__change" data-test-build-team-change-note>{{ changeNote.text }}</p>
          <p class="bt-summary__line">{{ runSummary(result) }}</p>
        </section>

        <BuildTeamSwitch v-if="prioritySlots.length > 1" v-model="shown" :slots="prioritySlots" :ids="team.characterIds" :deltas="switchDeltas" />

        <section class="bt-grid">
          <BuildTeamResultCard
            v-for="slot in prioritySlots"
            :key="slot"
            :class="{ 'bt-phone-hide': shown !== slot }"
            :outcome="reviewMembers[slot]!"
            :plan="plans?.plans[slot]"
            :priority="result.order.indexOf(slot) + 1 || order.indexOf(slot) + 1"
            :save="!!saveSlots[slot]"
            @update:save="(v: boolean) => (saveSlots[slot] = v)" />
        </section>

        <Notice v-if="applied" tone="ok" role="status" class="mt-4" :title="`Saved ${applied.created.length} build${applied.created.length === 1 ? '' : 's'}`" :summary="savedText" data-test-build-team-saved>
          <template #actions><RouterLink to="/teams" class="plus-btn">Open Teams</RouterLink></template>
        </Notice>
      </template>

      <!-- the save bar: sticky on a phone -->
      <div v-if="(phase === 'result' && result) || undoLive" ref="saveBar" class="bt-savebar wt-plus-bar" data-test-build-team-savebar>
        <button v-if="undoLive" type="button" class="plus-btn" data-test-build-team-undo @click="onUndo">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" stroke-linecap="round" stroke-linejoin="round" /></svg>
          Undo last build
        </button>
        <template v-if="phase === 'result' && result">
          <p v-if="conflicts.length && !applied" class="bt-savebar__warn" role="status" data-test-build-team-conflict>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class="size-4 shrink-0" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <span>{{ conflictText(conflicts) }}</span>
          </p>
          <!-- gone after the save: they had their say, and two switched-off rows took a fifth of a small phone -->
          <label v-if="savingBare.length && !applied" class="bt-savebar__active" title="Open the new build in the calculator and on Team rankings too: no echoes are worn there today, so there is nothing to lose">
            <input v-model="makeBareActive" type="checkbox" class="checkbox checkbox-sm" data-test-build-team-make-active-bare />
            <span>{{ activeLabels.bare }}</span>
          </label>
          <label v-if="!applied && (savingRest.length || !savingBare.length)" class="bt-savebar__active" :title="forOtherForm ? 'Your saved team names the other form of the Rover, so it plays the builds that are open. The builds worn now stay saved' : 'Switch to the new build everywhere (the build worn now stays saved)'">
            <input v-model="makeActive" type="checkbox" class="checkbox checkbox-sm" data-test-build-team-make-active />
            <span>{{ activeLabels.rest }}</span>
          </label>
          <button type="button" class="plus-btn" data-test-build-team-rebuild @click="backToPlan">Change plan</button>
          <button type="button" class="plus-btn plus-btn--primary bt-savebar__save" :disabled="!toSave.length || !!applied" data-test-build-team-save @click="onSave">
            {{ applied ? "Saved" : toSave.length ? (changeNote?.saveLabel ?? `Save ${toSave.length} team build${toSave.length === 1 ? "" : "s"}`) : "Nothing to save" }}
          </button>
        </template>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — "Build it for me" (batch 2, Roadmap Phase 4): /build-team. Opens on a saved team (?team=<id>),
// a composition (?members=A,B,C, optionally &key=<wuwa_calc team key>), or a picker. Three steps: the plan (wuwa_calc's
// pick per member, priority, ER floors, options), the run (upstream's optimizer workers, progress, cancel), the result
// (the calculator's numbers for every produced build) and a confirmed save as new team builds, with undo.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useConfirm } from "../../composables/useConfirm";
import { useToast } from "../../composables/useToast";
import { STALE_TAB_ERROR } from "../perf/chunkReload";
import { lazyPanel } from "../perf/lazyPanel";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterDisplayName, characterShortName } from "../display/names";
import { teamTitle } from "../display/teamName";
import BuildTeamChooser from "./BuildTeamChooser.vue";
import BuildTeamPicker from "./BuildTeamPicker.vue";
import BuildTeamPlanCard from "./BuildTeamPlanCard.vue";
import BuildTeamResultCard from "./BuildTeamResultCard.vue";
import BuildTeamSwitch from "./BuildTeamSwitch.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import EmptyState, { ACCOUNT_WAYS } from "../ui/EmptyState.vue";
import WorkStatus from "../display/WorkStatus.vue";
import Fold from "../ui/Fold.vue";
import Notice from "../ui/Notice.vue";
import { OWN_ENGINE, TRY_AGAIN } from "../display/terms";
import TeamBar from "../teamLinks/TeamBar.vue";
import { lastTeam, startOnLastTeam } from "../teamLinks/currentTeam";
import { buildTeamLinkOf } from "../teamLinks/teamLinks";
import { equippedEchoCount } from "../account/buildScore";
import { memberAfter, menuErPercent, teamSlotRotation } from "./buildTeam";
import { useRunFocus } from "./runFocus";
import { ownKeyOf } from "./teamForAccount";
import { buildNameFor, saveFailedText, UNDO_CHANGED_TEXT, UndoRefused } from "./apply";
import { compactNum, conflictText, deltaText, deltaTone, fmtInt, makeActiveLabels, openBuildsText, runSummary, teamChangeNote, teamTickNote, openBefore, undoConfirm, undoDoneText } from "./buildTeamView";
import { TEAM_CHANGED_TEXT, useBuildTeam, type MemberProgress } from "./useBuildTeam";
import { onAccountAdopted } from "../storage/crossTabSync";
import { usePlusBar } from "../shell/plusBar";
import "./buildTeam.css";

const TEAM_INTRO = "The best builds for a team from the echoes you own, with no echo used twice.";
const ACCOUNT_INTRO = "Builds for several teams at once from the echoes you own, so no two resonators wear the same one.";

// "Whole account" (?mode=account): its own panel, loaded when asked for
const BuildAccountPanel = lazyPanel(() => import("./account/BuildAccountPanel.vue"));

useDocumentTitle(
  "Build my team — Wuthering Waves Calculator & Optimizer",
  "Re-gear a Wuthering Waves team from your own echo inventory: wuwa_calc's pick per member, the app's optimizer, no echo used twice, saved as team builds with undo.",
);

const BACK = { to: "/build-team?pick=1", label: "All teams", attrs: { "data-test-build-team-change": "" } };
const STEPS = ["Plan", "Build", "Review & save"];
const STEPS_SHORT = ["Plan", "Build", "Review"];
const route = useRoute();
const mode = computed<"team" | "account">(() => (route.query.mode === "account" ? "account" : "team"));
const router = useRouter();
// the phone's pinned run / save bars lift the Ask button above their buttons (src/sim/shell/plusBar.ts)
const actionsBar = ref<HTMLElement | null>(null);
const saveBar = ref<HTMLElement | null>(null);
usePlusBar(actionsBar);
usePlusBar(saveBar);
const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const teamStore = useTeamRotationsStore();
const { confirm } = useConfirm();
const { showToast } = useToast();
const bt = useBuildTeam();
const { phase, error, team, plans, order, erFloors, options, progress, result, reviewMembers, teamFigure, teamFigureBusy, rileyAfter, rileyAfterBusy, rankedFigure, saveSlots, saveWhy, applied, undoLive, wornOutsideCount, toSave, conflicts, makeBareActive, makeActive, forOtherForm, savingBare, savingRest, opening } = bt;
const { move, run, cancel, only } = bt;

const shown = ref(0);
const currentEr = ref<Array<number | null>>([]);

/** what the closed Options line says: how many of the five are on */
const optionsNote = computed(() => `${[options.useSets, options.useMainStats, options.keepMainEcho, options.takeFromOthers, options.tryAllOrders].filter(Boolean).length} of 5 on`);
const savedText = computed(() => {
  const a = applied.value;
  if (!a || !team.value) return "";
  const where = [team.value.id ? `pinned in “${teamTitle(team.value.name, memberIds.value)}”` : "", a.activated.length ? `active for ${a.activated.map(shortName).join(" and ")}` : ""].filter(Boolean).join(" and ");
  return `${where ? `Now ${where}.` : ""}${a.undoInMemoryOnly ? " Undo lasts until you leave this page: this browser would not store it." : ""}`.trim();
});

const stepIndex = computed(() => (phase.value === "running" ? 1 : phase.value === "result" ? 2 : 0));
const memberSlots = computed(() => (team.value?.characterIds ?? []).map((id, i) => (id ? i : -1)).filter((i) => i >= 0));
const memberIds = computed(() => memberSlots.value.map((i) => team.value!.characterIds[i]!) );
const prioritySlots = computed(() => {
  const o = result.value?.order.length ? [...result.value.order, ...order.value.filter((s) => !result.value!.order.includes(s))] : order.value;
  const all = [...o, ...memberSlots.value.filter((s) => !o.includes(s))];
  // `?only=`: the page plans, runs and saves that member alone
  return only.value ? all.filter((s) => team.value?.characterIds[s] === only.value) : all;
});
/** "Build the whole team": drop `?only=` (the route watch reloads the page on every member) */
function wholeTeam(): void {
  const query = { ...route.query };
  delete query.only;
  delete query.rankedTeam;
  void router.replace({ query });
}
const runnable = computed(() => !!plans.value && memberSlots.value.some((s) => !!characterStore.characters?.[team.value!.characterIds[s]!]?.weapon));
const shortName = (id: string): string => characterShortName(id) || characterDisplayName(id);
/** the one to gear wears nothing: there is nothing to re-gear, and no run on My account it could be */
const onlyBare = computed(() => !!only.value && equippedEchoCount((characterStore.characters as Record<string, any>)[only.value]) === 0);

function objectiveOf(slot: number): string {
  if (!team.value) return "";
  const rot = teamSlotRotation(team.value, slot);
  return rot ? `The resonator's part of the team rotation, ${rot.actions.length} actions` : "The best rotation";
}
const currentMainEcho = (slot: number): string | null => characterStore.characters?.[team.value?.characterIds[slot] ?? ""]?.mainEcho?.echo ?? null;

const PHASE_TEXT: Record<MemberProgress["phase"], string> = { waiting: "Waiting", prepare: "Setting up", search: "Searching your echoes", swap: "Trying swaps", verify: "Checking the build", done: "Done" };
const phaseText = (p: MemberProgress["phase"] | undefined): string => PHASE_TEXT[p ?? "waiting"];
function barValue(slot: number): number {
  const p = progress.value[slot];
  if (!p) return 0;
  if (p.phase === "done" || p.phase === "verify") return 100;
  if (p.phase === "swap") return 92;
  if (p.phase === "search" && p.generated > 0) return Math.min(88, 8 + (p.processed / Math.max(p.generated, 1)) * 80);
  return p.phase === "prepare" ? 5 : 0;
}

/** the inventory holds no echo: nothing for either mode to build with */
const noEchoes = computed(() => !(inventoryStore.echoes?.length ?? 0));
/** resonators with a weapon: what a team is made of */
const setUpCount = computed(() => Object.values((characterStore.characters ?? {}) as Record<string, { weapon?: string } | undefined>).filter((c) => c?.weapon).length);
const setUpTitle = computed(() => (setUpCount.value ? `${setUpCount.value} of 3 resonators set up` : "No resonator set up yet"));
const few = computed(() => setUpCount.value < 3);
const setUpWays = computed(() => ACCOUNT_WAYS.filter((w) => w.id !== "echoes").map((w) => (w.id === "build" && setUpCount.value ? { ...w, title: "Set up another resonator" } : w)));
const tickNote = computed(() => (result.value ? teamTickNote(result.value, saveSlots.value, saveWhy.value, teamFigure.value?.after ?? null) : null));
/** same echoes and a set bonus switched on, or new echoes plus a buff: said before the figure, and on the Save button */
const changeNote = computed(() =>
  result.value ? teamChangeNote(result.value.members, saveSlots.value, result.value.team && teamFigure.value ? deltaText(result.value.team.before, teamFigure.value.after) : "") : null,
);
const switchDeltas = computed(() =>
  reviewMembers.value.map((m) => (m?.after && m.before ? { text: deltaText(m.before.value, memberAfter(m)), tone: deltaTone(m.before.value, memberAfter(m)) } : { text: m?.status === "ok" ? "" : "—", tone: "flat" })),
);
/** re-geared members whose DPS "from before" stood on standard echoes, in Energy check's words */
const standIns = computed(() => (plans.value?.noEchoes ?? []).filter((n) => toSave.value.some((m) => m.characterId === n.characterId)).map((n) => n.text));
const activeLabels = computed(() => makeActiveLabels(savingBare.value, savingRest.value, !!forOtherForm.value));
const highGap = computed(() => {
  const high = plans.value?.dpsHigh;
  const after = rileyAfter.value ?? plans.value?.dpsMine;
  if (!high || !after) return "—";
  const d = (after / high - 1) * 100;
  return Math.abs(d) < 0.05 ? "level" : d > 0 ? `${d.toFixed(1)}% above` : `${Math.abs(d).toFixed(1)}% below`;
});

async function loadFromRoute(): Promise<void> {
  if (mode.value === "account") {
    bt.cancel();
    return;
  }
  const q = route.query;
  const teamId = typeof q.team === "string" ? q.team : null;
  const members = typeof q.members === "string" ? q.members.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const key = typeof q.key === "string" ? q.key : null;
  // opened without a team: the one last looked at (teamLinks/currentTeam.ts)
  // not where nothing could be built for it: the first steps and the list of teams answer there
  const last = noEchoes.value ? null : lastTeam(teamStore.teams);
  const buildable = last?.chars.some((id) => characterStore.characters?.[ownKeyOf(id, characterStore.characters)]?.weapon) ? last : null;
  if (!teamId && !members.length && startOnLastTeam(route, router, buildable, (t) => buildTeamLinkOf(t.chars, { savedTeamId: t.saved }))) return;
  // /account's "Check my echoes" row: re-gear that member alone, teammates keeping their echoes
  const onlyId = typeof q.only === "string" ? q.only : null;
  const rankedTeam = typeof q.rankedTeam === "string" ? q.rankedTeam : null;
  await bt.load({ teamId, members, key, only: onlyId, rankedTeam });
  shown.value = only.value ? Math.max(0, team.value?.characterIds.indexOf(only.value) ?? 0) : order.value[0] ?? 0;
  void loadCurrentEr();
}

async function loadCurrentEr(): Promise<void> {
  const ids = team.value?.characterIds ?? [];
  const chars = JSON.parse(JSON.stringify(characterStore.characters));
  const echoes = JSON.parse(JSON.stringify(inventoryStore.echoes));
  const out: Array<number | null> = [];
  for (const id of ids) out.push(id ? await menuErPercent(id, chars, echoes).catch(() => null) : null);
  currentEr.value = out;
}

function retry(): void {
  if (plans.value) void build();
  else void loadFromRoute();
}

/** Build: on a team another tab changed since it was read, the page reads it again first and says so (2026-11-08 hunt
 *  H1: a run on the old members pinned one character's build in another's slot). */
const runButton = ref<HTMLElement | null>(null);
const cancelButton = ref<HTMLElement | null>(null);
const resultHead = ref<HTMLElement | null>(null);
const { moveToRun } = useRunFocus(phase, { busy: (p) => p === "running", back: "plan" }, { run: runButton, cancel: cancelButton, result: resultHead });
async function build(): Promise<void> {
  if (bt.planIsCurrent()) {
    const pressed = runButton.value === document.activeElement;
    const done = run();
    if (pressed) void moveToRun();
    return done;
  }
  await readTeamAgain();
}
async function readTeamAgain(): Promise<void> {
  await loadFromRoute();
  if (phase.value === "plan") error.value = TEAM_CHANGED_TEXT;
}
onAccountAdopted(() => {
  if (mode.value === "team" && phase.value === "plan" && !bt.planIsCurrent()) void readTeamAgain();
});

const reloadPage = (): void => location.reload();

function backToPlan(): void {
  bt.backToPlan();
}

async function onSave(): Promise<void> {
  if (!team.value || !result.value) return;
  const items = toSave.value.map((m) => {
    const existing = (characterStore.characters?.[m.characterId]?.builds ?? []).map((b: { name?: string }) => String(b.name ?? ""));
    const name = buildNameFor(m.characterId, team.value!.characterIds, existing);
    return `${shortName(m.characterId)}: new build “${name}”${team.value!.id ? `, pinned in slot ${m.slot + 1}` : ""}${opening.value.includes(m.characterId) ? ", made active" : ""}`;
  });
  // echoes a new build takes from a teammate whose build here stays: named, so the save is a choice, not a surprise
  for (const c of conflicts.value) items.push(`${c.echo}: also stays in ${characterDisplayName(c.teammate)}'s build in this team (${characterDisplayName(c.characterId)}'s new build wears it)`);
  const ok = await confirm(
    openBuildsText(toSave.value.map((m) => m.characterId), opening.value, savingBare.value),
    { title: `Save ${toSave.value.length} team build${toSave.value.length === 1 ? "" : "s"}?`, items, confirmLabel: "Save", variant: opening.value.some((id) => savingRest.value.includes(id)) ? "warning" : "primary" },
  );
  if (!ok) return;
  try {
    const out = await bt.save();
    if (out) showToast(`Saved ${out.created.length} build${out.created.length === 1 ? "" : "s"} for ${teamTitle(team.value?.name, memberIds.value)}. Undo is on this page.`, "success", 6000);
  } catch (e) {
    showToast(saveFailedText(e), "error", 10000);
    if (!result.value) void loadFromRoute(); // the review went with the account it was planned on
  }
}

async function onUndo(): Promise<void> {
  const fates = bt.undoPreview();
  const rec = bt.undoRecord.value; // the record the words describe: the last save's, another tab's included
  const words = undoConfirm(fates, (n) => `${n} build${n === 1 ? "" : "s"} saved for “${teamTitle(rec?.teamName)}”`, `put ${rec?.activated.length ? `${openBefore(rec.activated.length)} and ` : ""}the team's pins back`);
  const ok = await confirm(rec ? words.message : "Undo the last build?", {
    title: "Undo last build",
    items: rec ? words.items : undefined,
    confirmLabel: "Undo",
    variant: "warning",
  });
  if (!ok) return;
  let out;
  try {
    out = bt.undo(rec);
  } catch (e) {
    showToast(e instanceof UndoRefused ? UNDO_CHANGED_TEXT : String(e), "error", 9000);
    return;
  }
  if (!out) return;
  const done = undoDoneText(out);
  showToast(done.text, done.tone, done.tone === "success" ? 6000 : 9000);
  // the plan and any review were read from what the undo just changed: only a review of the undone save itself stands
  if (!result.value) void loadFromRoute();
}

watch(() => route.fullPath, () => {
  if (route.path === "/build-team") void loadFromRoute();
});
// a phone: the result starts under the team's card, behind the save bar, and nothing said that the build costs damage
watch(phase, async (now, was) => {
  if (now !== "result" || was !== "running" || !window.matchMedia("(max-width: 767px)").matches) return;
  await nextTick();
  document.querySelector("[data-test-build-team-summary]")?.scrollIntoView({ block: "start" });
});
onMounted(() => void loadFromRoute());
onBeforeUnmount(() => bt.cancel());
</script>
