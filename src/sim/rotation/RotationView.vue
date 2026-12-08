<template>
  <Nav cur-page="rotation" :disable-mobile-nav="true"></Nav>
  <div class="rotation-page plus-page" data-test-rotation-page>
    <RotationPicker
      v-if="!parsed.target"
      :teams="teamList"
      :blocked="blocked"
      :loading="listLoading"
      :error="listError"
      :hues="huesAll"
      :last="last"
      @retry="loadList"
    />

    <template v-else>
      <!-- the team's names say what the phone header cannot: kept on screen at every width -->
      <PlusPageHeader :title="heading" keep-title class="rotation-head" data-test-rotation-title>
        <template #icon>
          <RouterLink to="/rotation" class="plus-btn plus-btn--ghost rotation-head__back" aria-label="All rotations" data-test-rotation-back-to-teams>
            <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <span class="rotation-head__back-text">All rotations</span>
          </RouterLink>
        </template>
        <template #actions>
          <SegControl :model-value="parsed.tab" :options="TABS" label="View" data-test-rotation-tabs @update:model-value="setTab" />
        </template>
      </PlusPageHeader>

      <WorkStatus :busy="busy" busy-text="Working out this rotation" :done-text="problem ? problemTitle : 'Rotation ready'" />
      <!-- loading -->
      <div v-if="busy" class="flex flex-col gap-3" data-test-rotation-loading>
        <div class="flex items-center gap-2 text-sm opacity-80">
          <span class="loading loading-spinner loading-sm"></span>
          <span>{{ phaseText }}</span>
        </div>
        <div class="grid gap-2 sm:grid-cols-3">
          <div v-for="i in 3" :key="i" class="skeleton h-[5.5rem] rounded-box"></div>
        </div>
        <div class="skeleton h-40 rounded-box"></div>
        <div class="skeleton h-40 rounded-box"></div>
      </div>

      <!-- problems -->
      <div
        v-else-if="problem"
        class="alert flex flex-col items-start gap-3 text-start text-base-content sm:flex-row sm:items-center"
        :class="problem.kind === 'error' ? 'bg-error/10 border-error/40' : 'bg-warning/10 border-warning/40'"
        :data-test-rotation-problem="problem.kind"
      >
        <div class="flex-1">
          <div class="font-semibold">{{ problemTitle }}</div>
          <div class="text-sm">{{ problemText }}</div>
        </div>
        <div class="flex flex-wrap gap-2">
          <a v-if="problem.kind === 'code' && parsed.target?.kind === 'code' && codeReadable" :href="`/rankings#team=${encodeURIComponent(parsed.target.code)}`" class="btn btn-sm" @click.prevent="openRankings(parsed.target.code)">Open on Team rankings</a>
          <RouterLink v-if="problem.kind === 'noBuild'" to="/rankings" class="btn btn-sm">Team rankings at fixed tiers</RouterLink>
          <RouterLink v-if="problem.kind === 'unknownTeam'" to="/rankings" class="btn btn-sm">Find it on Team rankings</RouterLink>
          <button v-if="problem.kind === 'error'" type="button" class="btn btn-sm" data-test-rotation-retry @click="reload">Retry</button>
          <RouterLink to="/rotation" class="btn btn-sm btn-ghost">Pick another team</RouterLink>
        </div>
      </div>

      <!-- the run -->
      <template v-else-if="run && model && plan">
        <div v-if="notice" class="alert bg-info/10 text-base-content border-info/40 py-2 mb-3 text-sm grid-flow-col justify-items-start text-start" data-test-rotation-notice>
          <svg viewBox="0 0 24 24" class="size-5 shrink-0 text-info" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 16v-5m0-3h.01" stroke-linecap="round" /></svg>
          <span>{{ notice }}</span>
        </div>
        <div v-if="warning" role="note" class="alert bg-info/10 text-base-content border-info/40 py-2 mb-3 text-sm grid-flow-col justify-items-start text-start" data-test-rotation-riley-warning>
          <svg viewBox="0 0 24 24" class="size-5 shrink-0 text-info" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 16v-5m0-3h.01" stroke-linecap="round" /></svg>
          <span>{{ warning }}</span>
        </div>
        <div v-if="notOwned.length" class="alert alert-warning bg-warning/10 text-base-content border-warning/40 py-2 mb-3 text-sm grid-flow-col justify-items-start text-start" data-test-rotation-not-fieldable>
          <svg viewBox="0 0 24 24" class="size-5 shrink-0 text-warning" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <span>{{ notOwnedText }}</span>
        </div>
        <RotationHeader
          :run="run"
          :hues="hues"
          :variants="variants"
          :team-key="teamKey"
          :subs="exactRow ? rowSubs : parsed.subs"
          :exact-row="exactRow"
          :effort="effort"
          class="mb-4"
          @subs="setSubs"
          @variant="setVariant"
        />
        <!-- the same team on the other team pages (batch 21 S5): Energy, Build my team, its buffs, ToA; this page's two tabs left out -->
        <TeamPlusLinks :character-ids="memberKeys" :team-id="savedId" :rotation-target="toolsTarget" :buffs-for="mainDpsKey" :omit="['cue', 'timeline']" links-only class="mb-4" />
        <CueCard v-if="parsed.tab === 'cue'" :model="model" :plan="plan" :hues="hues" :prefs="prefs" :title="heading" :spread-label="spreadLabel" />
        <RotationTimeline v-else :model="model" :plan="plan" :hues="hues" :prefs="prefs" />
      </template>
    </template>

    <p class="mt-6 text-xs opacity-60">
      Rotations, engine and kits by
      <a href="https://github.com/Riley31415/wuwa_calc" target="_blank" rel="noopener" class="link">Riley31415/wuwa_calc</a> (ISC), running in your
      browser. Released characters only.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { teamLabel } from "../display/names";
import WorkStatus from "../display/WorkStatus.vue";
import { rileyClient } from "../engine/rileyClient";
import type { RileyTeamInfo, SubsMode } from "../engine/rileyRun";
import { useRileyTeamAccounts } from "../engine/useRileyAccount";
import CueCard from "./CueCard.vue";
import { effortOf } from "./effort";
import { buildRotationHash, guardedTarget, parseRotationHash, unguardedKey, type RotationTab, type RotationTarget } from "./hash";
import { readPrefs, writePrefs } from "./prefs";
import RotationHeader from "./RotationHeader.vue";
import RotationPicker from "./RotationPicker.vue";
import RotationTimeline from "./RotationTimeline.vue";
import { membersOfCode } from "./teamCode";
import { useRotationRun } from "./useRotationRun";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import SegControl from "../ui/SegControl.vue";
import TeamPlusLinks from "../teamLinks/TeamPlusLinks.vue";
import { savedTeamOf } from "../teamLinks/teamLinks";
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

const { phase, run, model, plan, problem, notice, warning, variants, hues, progress, teamKey, reload } = useRotationRun(
  computed(() => parsed.value.target),
  computed(() => parsed.value.subs),
  account,
  client,
  accounts,
);

// the team's three as the other team pages name them, and the saved team they are (when exactly one is)
const memberKeys = computed(() => run.value?.members.map((m) => m.appKey) ?? []);
const teamsStore = useTeamRotationsStore();
const savedId = computed(() => (memberKeys.value.length === 3 ? savedTeamOf(memberKeys.value, (teamsStore.teams ?? []) as Array<{ id: string; characterIds: Array<string | null> }>) : null));
const toolsTarget = computed(() => guardedTarget(parsed.value.target, memberKeys.value));
const exactRow = computed(() => parsed.value.target?.kind === "team" && !!parsed.value.target.rowKey);
// what the loop asks of the hands: inputs a minute off the cue card's own chips (effort.ts)
const effort = computed(() => (model.value ? effortOf(model.value) : null));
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
// the spread the run wore: a /rankings row carries its own (mixed where its members differ)
const spreadLabel = computed(() => {
  const subs = exactRow.value ? rowSubs.value : parsed.value.subs;
  const spread = subs === "standard" ? "ChemX32 substats" : subs === "high" ? "High Invest substats" : subs === "mine" ? "my echoes" : "mixed substats";
  return exactRow.value ? `Team rankings row, ${spread}` : spread;
});
/** A problem's message as a sentence (the solver's own messages start lower-case and carry no full stop). */
const sentence = (s: string): string => {
  const t = s.trim();
  if (!t) return "";
  const head = /^wuwa_calc\b/.test(t) ? t : `${t[0]!.toUpperCase()}${t.slice(1)}`; // his name stays lower-case
  return /[.!?]$/.test(head) ? head : `${head}.`;
};

useDocumentTitle(
  computed(() => (names.value ? `${names.value} rotation — Wuthering Waves Calculator & Optimizer` : "Rotation cue cards — Wuthering Waves Calculator & Optimizer")),
  "Any wuwa_calc team's frame-timed rotation at your own account: one line per swap with R and Outro checkpoints, a play-along timer, and a fight timeline of field time, buff uptime and kill times.",
);

const busy = computed(() => phase.value === "engine" || phase.value === "solving" || phase.value === "tracing");
const phaseText = computed(() =>
  phase.value === "engine"
    ? "Starting the rankings engine…"
    : phase.value === "solving"
      ? `Solving at your account${progress.value.total > 1 ? ` (${progress.value.done} of ${progress.value.total} loadouts)` : ""}…`
      : "Tracing the rotation frame by frame…",
);
/** a /rankings team code it can decode (a retired team), against garbage in the hash */
const codeReadable = computed(() => parsed.value.target?.kind === "code" && membersOfCode(parsed.value.target.code) !== null);
const problemTitle = computed(() =>
  ({
    code: codeReadable.value ? "A team code this engine does not know" : "Not a team link",
    notInApp: "Not released in this app",
    noBuild: "Not fieldable at your account",
    unknownTeam: "Not a wuwa_calc rotation",
    error: "The engine stopped",
  })[problem.value?.kind ?? "error"],
);
const problemText = computed(() => {
  const p = problem.value;
  if (!p) return "";
  if (p.kind === "noBuild") return `${sentence(p.message)} Team rankings can run it at a fixed investment tier.`;
  if (p.kind === "notInApp") return `${sentence(p.message)} Only released characters run here.`;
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
  if (t?.kind === "team" && t.rowKey) go({ kind: "team", teamKey: t.teamKey, rowKey: null, picks: null }, { subs });
  else go(t, { subs });
}
const setVariant = (key: string): void => go({ kind: "team", teamKey: key, rowKey: null, picks: null });
const openRankings = (code: string): void => void router.push({ path: "/rankings", hash: `#team=${encodeURIComponent(code)}` });

/* preferences (beep, text size, pace, HP line, last team) */
const prefs = reactive(readPrefs());
watch(prefs, () => writePrefs({ ...prefs }), { deep: true });
watch(
  () => [phase.value, route.fullPath],
  () => {
    if (phase.value === "ready" && names.value) {
      // a team key goes in with its three members beside it: his keys move with his updates, the members do not
      const t = guardedTarget(parsed.value.target, run.value?.members.map((m) => m.appKey) ?? []);
      prefs.last = t?.kind === "team" ? buildRotationHash({ target: t, subs: parsed.value.subs, tab: parsed.value.tab }) : route.hash;
      prefs.lastTitle = names.value;
    }
  },
);
// a key stored with no members (production's build wrote them so) may name another team since his last update: not
// offered under the old team's name
const last = computed(() =>
  prefs.last && prefs.lastTitle && !unguardedKey(parseRotationHash(prefs.last).target) ? { path: `/rotation${prefs.last}`, title: prefs.lastTitle } : null,
);

/* the picker: his team list (the hues too) */
const teamList = shallowRef<RileyTeamInfo[]>([]);
const blocked = ref<string[]>([]);
const listLoading = ref(true);
const listError = ref<string | null>(null);
const huesAll = computed(() => {
  const map = new Map<string, string>();
  for (const t of teamList.value) for (const m of t.members) if (m.hue && !map.has(m.name)) map.set(m.name, m.hue);
  return map;
});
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
