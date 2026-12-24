<template>
  <Nav cur-page="rotation" :disable-mobile-nav="true"></Nav>
  <div class="rotation-page plus-page" data-test-rotation-page>
    <RotationPicker
      v-if="!parsed.target"
      :teams="teamList"
      :blocked="blocked"
      :loading="listLoading"
      :error="listError"
      @retry="loadList"
    />

    <template v-else>
      <!-- one team: the bar every team page wears; its names say what the phone header cannot -->
      <TeamBar
        v-if="barMembers.length"
        :character-ids="barMembers"
        :team-id="savedId"
        :name="savedName"
        :here="parsed.tab === 'timeline' ? 'timeline' : 'play'"
        :rotation-target="toolsTarget"
        :hold="busy"
        :back="BACK"
        class="rotation-head"
        data-test-rotation-title>
        <template #end>
          <SegControl :model-value="parsed.tab" :options="TABS" label="View" class="rotation-head__tabs" data-test-rotation-tabs @update:model-value="setTab" />
        </template>
      </TeamBar>
      <PlusPageHeader v-else :title="heading" keep-title class="rotation-head" data-test-rotation-title>
        <template #icon>
          <RouterLink :to="BACK.to" class="plus-btn plus-btn--ghost" v-bind="BACK.attrs">{{ BACK.label }}</RouterLink>
        </template>
      </PlusPageHeader>

      <WorkStatus :busy="busy" busy-text="Working out this rotation" :done-text="problem ? problemTitle : 'Rotation ready'" />
      <!-- loading -->
      <div v-if="busy" class="plus-stack plus-stack--block" data-test-rotation-loading>
        <ProgressCard :title="phaseText" :done="progress.total > 1 ? progress.done : undefined" :total="progress.total > 1 ? progress.total : undefined" />
        <SkelRows :rows="6" avatar />
      </div>

      <!-- problems -->
      <Notice v-else-if="problem" :tone="problem.kind === 'error' ? 'error' : 'warn'" :title="problemTitle" :data-test-rotation-problem="problem.kind" actions-always>
        <p>{{ problemText }}</p>
        <template #actions>
          <a v-if="problem.kind === 'code' && parsed.target?.kind === 'code' && codeReadable" :href="`/rankings#team=${encodeURIComponent(parsed.target.code)}`" class="plus-btn" @click.prevent="openRankings(parsed.target.code)">Open on Team rankings</a>
          <RouterLink v-if="problem.kind === 'noBuild'" to="/rankings" class="plus-btn">Team rankings at fixed tiers</RouterLink>
          <RouterLink v-if="problem.kind === 'unknownTeam'" to="/rankings" class="plus-btn">Find it on Team rankings</RouterLink>
          <button v-if="problem.kind === 'error'" type="button" class="plus-btn plus-btn--primary" data-test-rotation-retry @click="reload">{{ TRY_AGAIN }}</button>
          <RouterLink :to="BACK.to" class="plus-btn">Pick another team</RouterLink>
        </template>
      </Notice>

      <!-- the run -->
      <template v-else-if="run && model && plan">
        <div v-if="notice || warning || notOwned.length" class="plus-notices rot-notices">
          <Notice v-if="notOwned.length" tone="warn" title="Not your whole team" :summary="notOwnedText" collapsible data-test-rotation-not-fieldable><p>{{ notOwnedText }}</p></Notice>
          <Notice v-if="notice" :summary="notice" data-test-rotation-notice />
          <Notice v-if="warning" role="note" :summary="warning" data-test-rotation-riley-warning />
        </div>
        <!-- what the player came for first; whose team it is and what it deals beside it on a desktop, under it on a phone -->
        <div class="rot-run" :class="`rot-run--${parsed.tab}`">
          <CueCard v-if="parsed.tab === 'cue'" ref="cueCard" :model="model" :plan="plan" :hues="hues" :prefs="prefs" :title="heading" :spread-label="spreadLabel" />
          <RotationTimeline v-else :model="model" :plan="plan" :hues="hues" :prefs="prefs" />
          <div class="rot-run__side">
            <RotationHeader
              :run="run"
              :off="off"
              :hues="hues"
              :variants="variants"
              :team-key="teamKey"
              :subs="exactRow ? rowSubs : parsed.subs"
              :exact-row="exactRow"
              :effort="effort"
              :stretch="stretch"
              @show="showOnCard"
              @subs="setSubs"
              @variant="setVariant"
            />
          </div>
        </div>
      </template>
    </template>

    <p class="plus-section-sub rot-credit">
      Rotations and timing: <a href="https://github.com/Riley31415/wuwa_calc" target="_blank" rel="noopener" class="plus-link">Riley31415's wuwa_calc</a> (ISC).
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { teamLabel } from "../display/names";
import WorkStatus from "../display/WorkStatus.vue";
import { rileyClient } from "../engine/rileyClient";
import type { RileyTeamInfo, SubsMode } from "../engine/rileyRun";
import { useRileyTeamAccounts } from "../engine/useRileyAccount";
import CueCard from "./CueCard.vue";
import { busiest, effortOf } from "./effort";
import { buildRotationHash, guardedTarget, parseRotationHash, rotationPath, type RotationTab, type RotationTarget } from "./hash";
import { readPrefs, writePrefs } from "./prefs";
import RotationHeader from "./RotationHeader.vue";
import RotationPicker from "./RotationPicker.vue";
import RotationTimeline from "./RotationTimeline.vue";
import { spreadTextOf } from "./exportText";
import { membersOfCode } from "./teamCode";
import { useRotationRun } from "./useRotationRun";
import Notice from "../ui/Notice.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import ProgressCard from "../ui/ProgressCard.vue";
import SkelRows from "../ui/SkelRows.vue";
import { TRY_AGAIN } from "../display/terms";
import SegControl from "../ui/SegControl.vue";
import TeamBar from "../teamLinks/TeamBar.vue";
import { lastTeam, startedOnLast, startOnLastTeam } from "../teamLinks/currentTeam";
import { savedRotationOf } from "../teamLinks/teamLinks";
import { savedTeamFor } from "../teamLinks/teamRef";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import "./rotation.css";

const TABS: Array<{ value: RotationTab; label: string; title: string }> = [
  { value: "cue", label: "Cue card", title: "One line per swap, with a play-along timer" },
  { value: "timeline", label: "Fight timeline", title: "Who is on field when, buff uptime and kill times" },
];

const route = useRoute();
const router = useRouter();
const parsed = computed(() => parseRotationHash(route.hash));
// a team you saved runs at the builds it pins, as on Teams and /energy; any other team at your active builds
const accounts = useRileyTeamAccounts();
const account = accounts.base;
const client = rileyClient();

const { phase, run, off, exactRow, model, plan, problem, notice, warning, variants, hues, progress, teamKey, reload } = useRotationRun(
  computed(() => parsed.value.target),
  computed(() => parsed.value.subs),
  account,
  client,
  accounts,
);

// the team's three as the other team pages name them, and the saved team they are (the one the link names, where two are)
const memberKeys = computed(() => run.value?.members.map((m) => m.appKey) ?? []);
const teamsStore = useTeamRotationsStore();
/** the saved team the link names, where its trio is saved twice */
const savedHere = computed(() => (parsed.value.target?.kind === "code" ? undefined : parsed.value.target?.saved));
const keepSaved = (t: RotationTarget): RotationTarget => (t.kind !== "code" && savedHere.value ? { ...t, saved: savedHere.value } : t);
type SavedTeam = { id: string; name?: string; characterIds: Array<string | null> };
const savedTeams = computed(() => (teamsStore.teams ?? []) as SavedTeam[]);
/** the bar's three from the first moment: the run's once it is there, till then the ones the address names */
const barMembers = computed<readonly string[]>(() => {
  if (memberKeys.value.length === 3) return memberKeys.value;
  const t = parsed.value.target;
  return t?.kind === "chars" ? t.chars : t?.kind === "team" ? (t.members ?? []) : [];
});
const savedHereTeam = computed(() => (barMembers.value.length === 3 ? savedTeamFor(savedTeams.value, barMembers.value, { id: savedHere.value }) : null));
const savedId = computed(() => savedHereTeam.value?.id ?? null);
const savedName = computed(() => savedHereTeam.value?.name ?? null);
const BACK = { to: "/rotation?pick=1", label: "All teams", attrs: { "data-test-rotation-back-to-teams": "" } };
const toolsTarget = computed(() => guardedTarget(parsed.value.target, memberKeys.value));
// what the loop asks of the hands: inputs a minute off the cue card's own chips (effort.ts)
const effort = computed(() => (model.value ? effortOf(model.value) : null));
const stretch = computed(() => (model.value ? busiest(model.value, 5, (row) => run.value?.rows[row]?.frame) : null));
const cueCard = ref<{ showAt: (frame: number) => void } | null>(null);
let pendingShow: number | null = null;
watch(cueCard, (card) => {
  if (!card || pendingShow === null) return;
  const frame = pendingShow;
  pendingShow = null;
  void nextTick(() => card.showAt(frame));
});
/** "Busiest": Play along, at the swap the stretch starts in */
function showOnCard(frame: number): void {
  if (parsed.value.tab !== "cue") {
    pendingShow = frame; // the card is not there yet: its ref says when
    setTab("cue");
    return;
  }
  cueCard.value?.showAt(frame);
}
const rowSubs = computed<SubsMode>(() => {
  const s = new Set(run.value?.members.map((m) => m.subs));
  return s.size === 1 ? [...s][0]! : ("" as SubsMode);
});
const notOwnedMembers = computed(() => (run.value?.members ?? []).filter((m) => !m.owned));
const notOwned = computed(() => notOwnedMembers.value.map((m) => m.name));
/** "A", "A and B", "A, B and C" */
const listText = (items: string[]): string => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0] ?? "");
// what the run really wore (a /rankings row keeps its own sequences and ranks; a solve at the account runs a member
// it lacks at Wave 0's stand-in) — read off the run, never assumed
const notOwnedText = computed(() => {
  const list = notOwnedMembers.value;
  if (!list.length) return "";
  const who = listText(list.map((m) => m.name));
  const verb = list.length > 1 ? "are" : "is";
  // one member: their weapon by name; several at the same S / R: said once; else member by member
  const same = list.every((m) => m.sequence === list[0]!.sequence && m.refinement === list[0]!.refinement);
  const worn =
    list.length > 1 && same
      ? `them at S${list[0]!.sequence} with their weapons at R${list[0]!.refinement}`
      : listText(list.map((m) => `${m.name} at S${m.sequence} with ${m.weapon} R${m.refinement}`));
  return exactRow.value
    ? `${who} ${verb} not set up in the calculator: the Team rankings row you opened runs ${worn}, not your account's state.`
    : `Not fieldable at your account yet: ${who} ${verb} not set up in the calculator, so wuwa_calc runs ${worn}.`;
});
// every plus page names a team the same way: main DPS first, short names (display/names.ts teamLabel)
const mainDpsKey = computed(() => run.value?.members.find((m) => m.mainDps)?.appKey ?? null);
const names = computed(() => (run.value ? teamLabel(run.value.members.map((m) => m.appKey), mainDpsKey.value ?? undefined) : ""));
const heading = computed(() => names.value || "Rotation");
// the spread the run wore, for the copied text: a /rankings row carries its own (mixed where its members differ)
const spreadLabel = computed(() => spreadTextOf(exactRow.value ? rowSubs.value : parsed.value.subs, exactRow.value, run.value));
/** A problem's message as a sentence (the solver's own messages start lower-case and carry no full stop). */
const sentence = (s: string): string => {
  const t = s.trim();
  if (!t) return "";
  const head = /^wuwa_calc\b/.test(t) ? t : `${t[0]!.toUpperCase()}${t.slice(1)}`; // the name stays lower-case
  return /[.!?]$/.test(head) ? head : `${head}.`;
};

useDocumentTitle(
  computed(() => (names.value ? `${names.value} rotation — Wuthering Waves Calculator & Optimizer` : "Rotation cue cards — Wuthering Waves Calculator & Optimizer")),
  "Any wuwa_calc team's frame-timed rotation at your own account: one line per swap with R and Outro checkpoints, a play-along timer, and a fight timeline of field time, buff uptime and kill times.",
);

const busy = computed(() => phase.value === "engine" || phase.value === "solving" || phase.value === "tracing");
const phaseText = computed(() =>
  phase.value === "engine"
    ? "Getting ready"
    : phase.value === "solving"
      ? "Working out this team at your account"
      : "Timing the rotation, frame by frame",
);
/** a /rankings team code it can decode (a retired team), against garbage in the hash */
const codeReadable = computed(() => parsed.value.target?.kind === "code" && membersOfCode(parsed.value.target.code) !== null);
const problemTitle = computed(() =>
  ({
    code: codeReadable.value ? "This team link is from an older version" : "Not a team link",
    notInApp: "Not released in this app",
    noBuild: "Not fieldable at your account",
    unknownTeam: "Not a wuwa_calc rotation",
    error: "This rotation could not be worked out",
  })[problem.value?.kind ?? "error"],
);
const problemText = computed(() => {
  const p = problem.value;
  if (!p) return "";
  if (p.kind === "noBuild") return `${sentence(p.message)} Team rankings can run it at a fixed investment tier.`;
  if (p.kind === "notInApp") return `${sentence(p.message)} Only released resonators run here.`;
  return sentence(p.message);
});

function go(target: RotationTarget | null, patch: { subs?: SubsMode; tab?: RotationTab } = {}): void {
  const hash = buildRotationHash({ target, subs: patch.subs ?? parsed.value.subs, tab: patch.tab ?? parsed.value.tab });
  void router.replace({ path: "/rotation", hash });
}
const setTab = (tab: RotationTab): void => go(parsed.value.target, { tab });
function setSubs(subs: SubsMode): void {
  const t = parsed.value.target;
  // a Team rankings row carries its own spread in its picks: another spread is the team's best row in that spread
  if (t?.kind === "team" && t.rowKey) go(keepSaved({ kind: "team", teamKey: t.teamKey, rowKey: null, picks: null }), { subs });
  else go(t, { subs });
}
const setVariant = (key: string): void => go(keepSaved({ kind: "team", teamKey: key, rowKey: null, picks: null }));
const openRankings = (code: string): void => void router.push({ path: "/rankings", hash: `#team=${encodeURIComponent(code)}` });

/* preferences (beep, text size, pace, HP line) */
const prefs = reactive(readPrefs());
watch(prefs, () => writePrefs({ ...prefs }), { deep: true });
// opened without a team: the one last looked at (teamLinks/currentTeam.ts)
watch(
  () => route.fullPath,
  () => {
    if (route.path === "/rotation" && !parsed.value.target) startOnLastTeam(route, router, lastTeam(savedTeams.value), (t) => rotationPath(savedRotationOf(t.chars, t.saved, savedTeams.value)));
  },
  { immediate: true },
);

// the team last looked at can be one wuwa_calc does not play (Build my team and Teams take any three): the player asked
// for a rotation, not for that team, so the list answers, not a page that says no
watch(problem, (p) => {
  if (p && p.kind !== "error" && startedOnLast()) void router.replace(BACK.to);
});

/* the picker: wuwa_calc's team list */
const teamList = shallowRef<RileyTeamInfo[]>([]);
const blocked = ref<string[]>([]);
const listLoading = ref(true);
const listError = ref<string | null>(null);
async function loadList(): Promise<void> {
  listLoading.value = true;
  listError.value = null;
  for (let attempt = 0; ; attempt++) {
    try {
      teamList.value = await client.teams();
      blocked.value = await client.blocked();
      break;
    } catch (e) {
      // the team list is one shared request: a run that started it and was then cancelled (the Teams link pressed
      // while the engine was starting) rejects it for every reader — ask again, the client has forgotten it by now
      if ((e as { name?: string })?.name === "AbortError" && attempt < 2) continue;
      listError.value = e instanceof Error ? e.message : String(e);
      break;
    }
  }
  listLoading.value = false;
}
onMounted(() => void loadList());
</script>
