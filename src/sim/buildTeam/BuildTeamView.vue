<template>
  <Nav cur-page="build-team" :disable-mobile-nav="true"></Nav>
  <div class="bt plus-page" data-test-build-team :data-phase="phase">
    <PlusPageHeader title="Build my team" :intro="mode === 'account' ? ACCOUNT_INTRO : TEAM_INTRO" class="bt-head">
      <template #badge><span class="bt-tag">from your echoes</span></template>
      <template #nav>
        <nav class="bt-mode" aria-label="What to build" data-test-build-team-mode>
          <RouterLink to="/build-team" class="bt-mode__btn" :class="{ 'bt-mode__btn--on': mode === 'team' }" :aria-current="mode === 'team' ? 'page' : undefined" data-test-build-team-mode-team>One team</RouterLink>
          <RouterLink :to="{ path: '/build-team', query: { mode: 'account' } }" class="bt-mode__btn" :class="{ 'bt-mode__btn--on': mode === 'account' }" :aria-current="mode === 'account' ? 'page' : undefined" data-test-build-team-mode-account>Whole account</RouterLink>
        </nav>
      </template>
      <template v-if="team && mode === 'team'" #below>
        <ol class="bt-steps" aria-label="Steps">
          <li v-for="(s, i) in STEPS" :key="s" :class="{ 'bt-steps__on': stepIndex === i, 'bt-steps__done': stepIndex > i }" :aria-current="stepIndex === i ? 'step' : undefined">
            <span class="bt-steps__n">{{ i + 1 }}</span><span class="bt-steps__t"><span class="bt-steps__long">{{ s }}</span><span class="bt-steps__short">{{ STEPS_SHORT[i] }}</span></span>
          </li>
        </ol>
      </template>
    </PlusPageHeader>

    <!-- nothing to build from: the echoes come first, in both modes (batch 21 teamtools-08) -->
    <EmptyState
      v-if="noEchoes && (mode === 'account' || phase === 'pick')"
      title="Import your echoes first"
      text="Build my team re-gears a team from the echoes you own, and this browser has none yet. Then pick a team below."
      account
      compact
      class="mb-4"
      data-test-build-team-no-echoes
    />
    <BuildAccountPanel v-if="mode === 'account'" />

    <div v-if="mode === 'team' && error && phase !== 'error'" role="alert" class="alert alert-warning mb-3 text-sm" data-test-build-team-error>{{ error }}</div>
    <div v-if="mode === 'team' && only && team && phase !== 'pick'" role="status" class="bt-only" data-test-build-team-only>
      <span v-if="memberSlots.length > 1">Re-gearing only <b>{{ shortName(only) }}</b>: teammates keep the echoes they wear. This is the run behind My account's "With what you own" figure.</span>
      <!-- a character in no team you can field: a team of one, nobody else to keep or build -->
      <span v-else>Re-gearing <b>{{ shortName(only) }}</b> on their own (in no team you can field). This is the run behind My account's "With what you own" figure.</span>
      <button v-if="memberSlots.length > 1" type="button" class="btn btn-ghost btn-xs" :disabled="phase === 'running'" data-test-build-team-whole @click="wholeTeam">Build the whole team</button>
    </div>

    <BuildTeamPicker v-if="mode === 'team' && phase === 'pick'" :teams="teamStore.teams" :characters="characterStore.characters" />

    <template v-else-if="mode === 'team' && team">
      <!-- the team -->
      <section class="bt-team" data-test-build-team-team>
        <div class="bt-team__trio">
          <CharacterAvatar v-for="id in memberIds" :id="id" :key="id" :size="40" />
        </div>
        <div class="bt-team__text">
          <PresetNameLabel v-if="team.id" :name="team.name" source="yours" :owned="ownedKeys" :max-chips="2" />
          <span v-else class="bt-team__name">{{ team.name }}</span>
          <div class="bt-team__chips">
            <span class="bt-chip" :class="team.id ? 'bt-chip--saved' : 'bt-chip--adhoc'">{{ team.id ? `Saved team · ${team.actions?.length ?? 0} actions` : "Not a saved team" }}</span>
            <span v-if="plans?.riley" class="bt-chip bt-chip--riley" data-test-build-team-riley :title="`wuwa_calc team ${plans.riley.teamKey}, solved at your account's sequences, weapons and echoes`">
              wuwa_calc · your echoes · {{ fmtInt(plans.dpsMine) }} DPS
            </span>
            <span v-else-if="plans?.rileyNote" class="bt-chip bt-chip--muted" data-test-build-team-riley-note>{{ plans.rileyNote }}</span>
          </div>
          <p v-if="plans?.riley && plans.rileyWarning" class="bt-team__warning" role="note" data-test-build-team-riley-warning>{{ plans.rileyWarning }}</p>
        </div>
        <RouterLink to="/build-team" class="btn btn-ghost btn-sm bt-team__change" data-test-build-team-change>Change team</RouterLink>
      </section>

      <!-- loading the plan -->
      <section v-if="phase === 'loading'" class="bt-grid" aria-busy="true" data-test-build-team-loading>
        <div v-for="n in memberIds.length || 3" :key="n" class="bt-card bt-skel">
          <div class="flex items-center gap-3"><span class="skeleton size-11 rounded-full"></span><span class="skeleton h-4 w-28 rounded"></span></div>
          <span class="skeleton h-3 w-3/4 rounded"></span><span class="skeleton h-3 w-2/3 rounded"></span><span class="skeleton h-3 w-1/2 rounded"></span>
        </div>
        <p class="bt-grid__note">Asking wuwa_calc for its pick at your account…</p>
      </section>

      <section v-else-if="phase === 'error'" class="bt-card bt-fatal" role="alert" data-test-build-team-fatal>
        <p class="font-semibold">Something went wrong</p>
        <p class="text-sm opacity-80">{{ error }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button v-if="error === STALE_TAB_ERROR" type="button" class="btn btn-primary btn-sm" data-test-build-team-reload @click="reloadPage">Reload page</button>
          <button v-else type="button" class="btn btn-primary btn-sm" data-test-build-team-retry @click="retry">{{ TRY_AGAIN }}</button>
          <RouterLink to="/build-team" class="btn btn-ghost btn-sm">Pick another team</RouterLink>
        </div>
      </section>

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

        <section class="bt-options" data-test-build-team-options>
          <h2 class="bt-h2">Options</h2>
          <div class="bt-options__grid">
            <label class="bt-opt"><input v-model="options.useSets" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-build-team-opt="useSets" /><span><b>The plan's sets</b><small>Only echoes of each member's planned Sonata sets.</small></span></label>
            <label class="bt-opt"><input v-model="options.useMainStats" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-build-team-opt="useMainStats" /><span><b>The plan's main stats</b><small>Per cost, only the main stats the plan wears; relaxed automatically when your echoes can't fill it.</small></span></label>
            <label class="bt-opt"><input v-model="options.keepMainEcho" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-build-team-opt="keepMainEcho" /><span><b>Keep current main echoes</b><small>Each member keeps the main echo they wear.</small></span></label>
            <label class="bt-opt"><input v-model="options.takeFromOthers" type="checkbox" class="toggle toggle-sm toggle-warning" data-test-build-team-opt="takeFromOthers" /><span><b>Take echoes other characters wear</b><small>{{ wornOutsideCount }} echoes are worn by characters outside this team. Off: they stay out of the search. On: a build may share them (nothing is taken off anyone).</small></span></label>
            <label class="bt-opt"><input v-model="options.tryAllOrders" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-build-team-opt="tryAllOrders" /><span><b>Try every priority order</b><small>When members compete for the same echoes, all six orders are tried and the best team kept.</small></span></label>
          </div>
        </section>

        <div ref="actionsBar" class="bt-actions wt-plus-bar">
          <button type="button" class="btn btn-primary" :disabled="!runnable" data-test-build-team-run @click="build">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" stroke-linejoin="round" /></svg>
            Build from my echoes
          </button>
          <span class="bt-actions__hint text-xs opacity-65">{{ only ? `Only ${shortName(only)}; teammates keep their echoes.` : `Priority order: ${order.map((s) => shortName(team!.characterIds[s]!)).join(" → ")}.` }} Nothing is saved until you review it.</span>
        </div>
      </template>

      <!-- step 2: running -->
      <section v-else-if="phase === 'running'" class="bt-card bt-run" aria-live="polite" data-test-build-team-running>
        <div class="bt-section-head">
          <h2 class="bt-h2">Building…</h2>
          <button type="button" class="btn btn-sm" data-test-build-team-cancel @click="cancel">Cancel</button>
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
        <p class="text-xs opacity-60">Runs in the optimizer's workers (Settings › Preferences sets how many); the page stays usable.</p>
      </section>

      <!-- step 3: result -->
      <template v-else-if="phase === 'result' && result">
        <section class="bt-summary" data-test-build-team-summary>
          <div v-if="result.team" class="bt-kpi" :aria-busy="teamFigureBusy" data-test-build-team-team-total>
            <span class="bt-kpi__k">Team rotation</span>
            <span class="bt-kpi__v tabular-nums" :class="{ 'opacity-50': teamFigureBusy }">{{ compactNum(result.team.before) }} → {{ compactNum(teamFigure?.after) }}</span>
            <span class="bt-delta" :class="[`bt-delta--${deltaTone(result.team.before, teamFigure?.after)}`, { 'opacity-50': teamFigureBusy }]" data-test-build-team-team-delta>{{ deltaText(result.team.before, teamFigure?.after) }}</span>
            <span class="bt-kpi__s" data-test-build-team-team-source>avg damage per rotation in {{ OWN_ENGINE }}{{ teamFigure?.dpsAfter ? ` · ${compactNum(teamFigure.dpsAfter)} DPS` : "" }}</span>
            <span v-if="tickNote" class="bt-kpi__s" data-test-build-team-tick-note>{{ tickNote }}</span>
          </div>
          <div v-if="rankedFigure" class="bt-kpi" data-test-build-team-ranked>
            <span class="bt-kpi__k">Team on My account</span>
            <span class="bt-kpi__v tabular-nums">{{ compactNum(rankedFigure.base) }} → {{ compactNum(rankedFigure.avgDamage) }}</span>
            <span class="bt-delta" :class="`bt-delta--${deltaTone(rankedFigure.base, rankedFigure.avgDamage)}`" data-test-build-team-ranked-delta>{{ deltaText(rankedFigure.base, rankedFigure.avgDamage) }}</span>
            <span class="bt-kpi__s">avg team damage per rotation, as My account scores it</span>
          </div>
          <div v-if="plans?.dpsMine" class="bt-kpi" data-test-build-team-riley-dps>
            <span class="bt-kpi__k">wuwa_calc at your account</span>
            <span class="bt-kpi__v tabular-nums">
              {{ compactNum(plans.dpsMine) }} → <template v-if="rileyAfter != null">{{ compactNum(rileyAfter) }}</template><span v-else-if="rileyAfterBusy" class="loading loading-dots loading-xs align-middle"></span><template v-else>—</template>
            </span>
            <span v-if="rileyAfter != null" class="bt-delta" :class="`bt-delta--${deltaTone(plans.dpsMine, rileyAfter)}`">{{ deltaText(plans.dpsMine, rileyAfter) }}</span>
            <span class="bt-kpi__s">team DPS in Riley's engine with the ticked builds</span>
          </div>
          <div v-if="plans?.dpsHigh" class="bt-kpi" data-test-build-team-high>
            <span class="bt-kpi__k">Gap to High Invest</span>
            <span class="bt-kpi__v tabular-nums">{{ highGap }}</span>
            <span class="bt-kpi__s">wuwa_calc's High Invest reference build: {{ compactNum(plans.dpsHigh) }} DPS</span>
          </div>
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

        <div v-if="applied" role="status" class="alert alert-success mt-3 text-sm" data-test-build-team-saved>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5 shrink-0" aria-hidden="true"><path d="M5 12l5 5 9-10" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <span>
            Saved {{ applied.created.length }} build{{ applied.created.length === 1 ? "" : "s" }}<template v-if="team.id">, pinned in “{{ teamTitle(team.name, memberIds) }}”</template><template v-if="applied.activated.length"> and made active</template>.
            <template v-if="applied.undoInMemoryOnly"> Undo lasts until you leave this page (this browser would not store it).</template>
          </span>
          <RouterLink to="/teams" class="btn btn-sm">Open Teams</RouterLink>
        </div>
        <!-- the same team on the other team pages (batch 21 S5): practise it on the cue card, check its Energy, its buffs -->
        <TeamPlusLinks :character-ids="memberIds" :team-id="team.id || null" omit="build" links-only class="mt-4" />
      </template>

      <!-- the save bar: sticky on a phone -->
      <div v-if="(phase === 'result' && result) || undoLive" ref="saveBar" class="bt-savebar wt-plus-bar" data-test-build-team-savebar>
        <button v-if="undoLive" type="button" class="btn btn-ghost btn-sm" data-test-build-team-undo @click="onUndo">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" stroke-linecap="round" stroke-linejoin="round" /></svg>
          Undo last build
        </button>
        <template v-if="phase === 'result' && result">
          <p v-if="conflicts.length && !applied" class="bt-savebar__warn" role="status" data-test-build-team-conflict>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class="size-4 shrink-0" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <span>{{ conflictText(conflicts) }}</span>
          </p>
          <label class="bt-savebar__active" title="Switch each saved member to the new build everywhere (the build they wear now stays saved)">
            <input v-model="makeActive" type="checkbox" class="checkbox checkbox-sm" data-test-build-team-make-active />
            <span>Also make active</span>
          </label>
          <button type="button" class="btn btn-ghost btn-sm" data-test-build-team-rebuild @click="backToPlan">Change plan</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="!toSave.length || !!applied" data-test-build-team-save @click="onSave">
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
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useConfirm } from "../../composables/useConfirm";
import { useToast } from "../../composables/useToast";
import { STALE_TAB_ERROR } from "../perf/chunkReload";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import PresetNameLabel from "../display/PresetNameLabel.vue";
import { characterDisplayName, characterShortName } from "../display/names";
import { teamTitle } from "../display/teamName";
import BuildTeamPicker from "./BuildTeamPicker.vue";
import BuildTeamPlanCard from "./BuildTeamPlanCard.vue";
import BuildTeamResultCard from "./BuildTeamResultCard.vue";
import BuildTeamSwitch from "./BuildTeamSwitch.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import EmptyState from "../ui/EmptyState.vue";
import { OWN_ENGINE, TRY_AGAIN } from "../display/terms";
import TeamPlusLinks from "../teamLinks/TeamPlusLinks.vue";
import { memberAfter, menuErPercent, teamSlotRotation } from "./buildTeam";
import { buildNameFor, saveFailedText, UNDO_CHANGED_TEXT, UndoRefused } from "./apply";
import { compactNum, conflictText, deltaText, deltaTone, fmtInt, runSummary, teamChangeNote, teamTickNote, undoConfirm, undoDoneText } from "./buildTeamView";
import { TEAM_CHANGED_TEXT, useBuildTeam, type MemberProgress } from "./useBuildTeam";
import { onAccountAdopted } from "../storage/crossTabSync";
import { usePlusBar } from "../shell/plusBar";
import "./buildTeam.css";

const TEAM_INTRO =
  "Re-gear a whole team from the echoes you own: wuwa_calc's pick at your account for each member (sets, main echo, main stats, the Energy Regen their loop needs), this app's optimizer on your inventory, never one echo twice.";
const ACCOUNT_INTRO =
  "Gear several teams at once from one echo inventory, so no echo is worn by two characters: each member gets the optimizer's best build from what higher teams left, then a contested echo goes to whoever gains more weighted team damage.";

// "Whole account" (?mode=account): its own panel, loaded when asked for
const BuildAccountPanel = defineAsyncComponent(() => import("./account/BuildAccountPanel.vue"));

useDocumentTitle(
  "Build my team — Wuthering Waves Calculator & Optimizer",
  "Re-gear a Wuthering Waves team from your own echo inventory: wuwa_calc's pick per member, the app's optimizer, no echo used twice, saved as team builds with undo.",
);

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
const { phase, error, team, plans, order, erFloors, options, progress, result, reviewMembers, teamFigure, teamFigureBusy, rileyAfter, rileyAfterBusy, rankedFigure, saveSlots, saveWhy, applied, undoLive, wornOutsideCount, toSave, conflicts } = bt;
const { move, run, cancel, only } = bt;

const makeActive = ref(false);
const shown = ref(0);
const currentEr = ref<Array<number | null>>([]);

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
const ownedKeys = computed(() => Object.keys(characterStore.characters ?? {}));
const runnable = computed(() => !!plans.value && memberSlots.value.some((s) => !!characterStore.characters?.[team.value!.characterIds[s]!]?.weapon));
const shortName = (id: string): string => characterShortName(id) || characterDisplayName(id);

function objectiveOf(slot: number): string {
  if (!team.value) return "";
  const rot = teamSlotRotation(team.value, slot);
  return rot ? `Their part of the team rotation · ${rot.actions.length} actions` : "Their best rotation (as roster rankings picks it)";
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
const tickNote = computed(() => (result.value ? teamTickNote(result.value, saveSlots.value, saveWhy.value) : null));
/** same echoes and a set bonus switched on, or new echoes plus a buff: said before the figure, and on the Save button */
const changeNote = computed(() =>
  result.value ? teamChangeNote(result.value.members, saveSlots.value, result.value.team && teamFigure.value ? deltaText(result.value.team.before, teamFigure.value.after) : "") : null,
);
const switchDeltas = computed(() =>
  reviewMembers.value.map((m) => (m?.after && m.before ? { text: deltaText(m.before.value, memberAfter(m)), tone: deltaTone(m.before.value, memberAfter(m)) } : { text: m?.status === "ok" ? "" : "—", tone: "flat" })),
);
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
async function build(): Promise<void> {
  if (bt.planIsCurrent()) return run();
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
    return `${shortName(m.characterId)}: new build “${name}”${team.value!.id ? `, pinned in slot ${m.slot + 1}` : ""}${makeActive.value ? ", made active" : ""}`;
  });
  // echoes a new build takes from a teammate whose build here stays: named, so the save is a choice, not a surprise
  for (const c of conflicts.value) items.push(`${c.echo}: also stays in ${characterDisplayName(c.teammate)}'s build in this team (${characterDisplayName(c.characterId)}'s new build wears it)`);
  const ok = await confirm(
    makeActive.value
      ? "These builds become each member's active build everywhere. The builds they wear now stay saved."
      : "New builds only: every member's active build stays as it is, and no echo is taken off anyone.",
    { title: `Save ${toSave.value.length} team build${toSave.value.length === 1 ? "" : "s"}?`, items, confirmLabel: "Save", variant: makeActive.value ? "warning" : "primary" },
  );
  if (!ok) return;
  try {
    const out = await bt.save(makeActive.value);
    if (out) showToast(`Saved ${out.created.length} build${out.created.length === 1 ? "" : "s"} for ${team.value?.name}. Undo is on this page.`, "success", 6000);
  } catch (e) {
    showToast(saveFailedText(e), "error", 10000);
    if (!result.value) void loadFromRoute(); // the review went with the account it was planned on
  }
}

async function onUndo(): Promise<void> {
  const fates = bt.undoPreview();
  const rec = bt.undoRecord.value; // the record the words describe: the last save's, another tab's included
  const words = undoConfirm(fates, (n) => `${n} build${n === 1 ? "" : "s"} saved for “${teamTitle(rec?.teamName)}”`, "put the team's pins back");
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
onMounted(() => void loadFromRoute());
onBeforeUnmount(() => bt.cancel());
</script>
