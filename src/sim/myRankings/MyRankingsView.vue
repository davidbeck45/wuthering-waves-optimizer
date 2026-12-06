<template>
  <Nav cur-page="my-rankings" :disable-mobile-nav="true"></Nav>
  <div class="my-rankings plus-page" data-test-my-rankings>
    <PlusPageHeader title="My roster rankings" class="mr-head">
      <template #nav><PageGroupTabs current="my-rankings" /></template>
      <template #actions>
        <MyRankingsInfo />
        <MyRankingsToolbar
          v-if="characterCount"
          ref="toolbar"
          v-model:investment="investment"
          v-model:sort="sort"
          :running="isRunning"
          :can-compute="characterCount > 0"
          :has-ranking="!!ranking"
          @compute="compute" />
      </template>
      Your characters and teams scored on their real builds by this app's engine; the best rotation counts.
    </PlusPageHeader>

    <MyRankingsEmpty v-if="!characterCount" />
    <template v-else>
      <MyRankingsKpis :account="account" :status="status" />
      <!-- Wuthering Tools+ energy check: the account's ER summary, a link to /energy (src/sim/energy/) -->
      <EnergySummaryTile variant="inline" class="mr-energy-link" data-test-my-rankings-energy-link />

      <section class="mr-section">
        <div class="mr-section-head">
          <h2 class="mr-h2">
            Characters
            <span v-if="shown" class="mr-count">{{ shown.characters.length }}</span>
          </h2>
          <span class="mr-section-head__meta max-md:hidden">{{ sortLabel }}</span>
          <!-- a phone hides the sorting column headers: the line opens Options at "Sort characters by" (batch 21 audit, account-14) -->
          <button type="button" class="mr-sortby md:hidden" aria-haspopup="dialog" data-test-my-rankings-sortby @click="toolbar?.openOptions()">
            {{ sortLabel }}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5" aria-hidden="true"><path d="M7 10l5 5 5-5" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        </div>
        <div v-if="error" class="alert alert-error text-sm mb-2">{{ error }}</div>
        <div v-if="partial" role="status" class="alert alert-warning text-left text-sm mb-2" data-test-my-rankings-partial>{{ PARTIAL_RANKING_TEXT }}</div>
        <div v-if="isRunning" class="mr-progress" aria-hidden="true"><span :style="{ width: `${progress.total ? (progress.done / progress.total) * 100 : 3}%` }"></span></div>
        <MyRankingsCharacters
          v-if="shown || isRunning"
          v-model:sort="sort"
          :ranks="shown?.characters ?? []"
          :investment="shownInvestment"
          :pending="pendingCharacters"
          :owned="ownedKeys"
          :focus="focus"
          @changed="refresh()" />
        <p v-if="errorCount" class="text-xs text-warning mt-2">
          {{ errorCount }} rotation{{ errorCount === 1 ? "" : "s" }} could not be scored (unknown actions on this build) and
          {{ errorCount === 1 ? "was" : "were" }} skipped — open a row's Rotations tab for which.
        </p>
      </section>

      <MyRankingsTeams
        v-if="shown || isRunning"
        class="mr-section"
        :teams="shown?.teams ?? []"
        :pending="pendingTeams"
        :teams-skipped="ranking && !isRunning ? ranking.teamsSkipped : 0"
        :owned="ownedKeys" />

      <p v-if="ranking && !isRunning" class="mr-foot">
        Computed {{ new Date(ranking.computedAt).toLocaleString() }} · enemy level {{ ranking.enemy.enemyLevel }},
        {{ Math.round(ranking.enemy.enemyResist * 100) }} % RES · {{ rotationsScored }} rotations and {{ ranking.teams.length }} teams scored.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ phase E — /my-rankings, the app's own engine ranking the roster you have set up
// (rankRoster.ts does the scoring). This file only orchestrates: the cache (rankingCache.ts), the
// progressive run, the options; the tables and panels are the MyRankings*.vue children.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from "vue";
import { useRoute } from "vue-router";
import { storeToRefs } from "pinia";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { isSetUp, rankRoster, type CharacterRank, type RosterRanking, type TeamRank } from "./rankRoster";
import { PARTIAL_RANKING_TEXT, rankingFingerprint, readCachedRanking, readSavedRanking, sharedRanking } from "./rankingCache";
import type { SortDir, SortKey } from "./rows";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { onAccountAdopted } from "../storage/crossTabSync";
import { accountStateOf } from "../account/accountState";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import PageGroupTabs from "../ui/PageGroupTabs.vue";
import MyRankingsInfo from "./MyRankingsInfo.vue";
import MyRankingsToolbar from "./MyRankingsToolbar.vue";
import MyRankingsKpis, { type RankingStatus } from "./MyRankingsKpis.vue";
import EnergySummaryTile from "../energy/EnergySummaryTile.vue";
import MyRankingsEmpty from "./MyRankingsEmpty.vue";
import MyRankingsCharacters from "./MyRankingsCharacters.vue";
import MyRankingsTeams from "./MyRankingsTeams.vue";
import "../phone-tables.css";

// each page sets its own tab title (Ryan's #672)
useDocumentTitle(
  "My roster rankings — Wuthering Waves Calculator & Optimizer",
  "Your own characters and teams ranked by the calculator's engine on your real builds, with what-if sequences, weapons and substat weights.",
);
// `?focus=<id>&tab=substats|whatif|rotations` (from /account's drawer) opens that row on that tab once it is scored
const route = useRoute();
const focus = computed<{ id: string; tab: "whatif" | "substats" | "rotations" } | null>(() => {
  const id = typeof route?.query.focus === "string" ? route.query.focus : null;
  const tab = route?.query.tab;
  if (!id) return null;
  return { id, tab: tab === "whatif" || tab === "rotations" ? tab : "substats" };
});
const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const teamStore = useTeamRotationsStore();
const { characters } = storeToRefs(characterStore) as unknown as { characters: { value: Record<string, Record<string, unknown>> } };
const { teams } = storeToRefs(teamStore) as unknown as { teams: { value: Array<Record<string, unknown>> } };

// ---- preferences (per browser)
const PREFS_KEY = "wtplus:myRankings:prefs";
interface Prefs {
  investment: boolean;
  sort: { key: SortKey; dir: SortDir };
}
function readPrefs(): Prefs {
  const fallback: Prefs = { investment: true, sort: { key: "damage", dir: "desc" } };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
    const key = raw?.sort?.key;
    return {
      investment: typeof raw?.investment === "boolean" ? raw.investment : fallback.investment,
      sort: key === "damage" || key === "upgrade" || key === "name" ? { key, dir: raw?.sort?.dir === "asc" ? "asc" : "desc" } : fallback.sort,
    };
  } catch {
    return fallback;
  }
}
const prefs = readPrefs();
const investment = ref(prefs.investment);
const sort = ref<Prefs["sort"]>(prefs.sort);
watch([investment, sort], () => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ investment: investment.value, sort: sort.value }));
  } catch {
    /* storage unavailable: the choice lasts this visit */
  }
});

// ---- the data the ranking reads
const characterCount = computed(() => Object.values(characters.value ?? {}).filter((c) => isSetUp(c)).length);
const ownedKeys = computed(() => Object.keys(characters.value ?? {}).filter((k) => isSetUp(characters.value[k])));
// the Account State (src/sim/account): what the `mine` cost on /rankings runs, summarised
const account = computed(() =>
  accountStateOf(characters.value ?? {}, { echoes: inventoryStore.echoes ?? [], equipped: inventoryStore.equipped ?? {} }, teams.value ?? []),
);
const fingerprint = (): string =>
  rankingFingerprint({
    characters: toRaw(characters.value ?? {}),
    echoes: toRaw(inventoryStore.echoes ?? []),
    teams: toRaw(teams.value ?? []),
    investment: investment.value,
    autoTeamBuffs: autoTeamBuffs.value,
  });

// ---- results: the finished ranking, and the rows of a run in progress
const toolbar = ref<InstanceType<typeof MyRankingsToolbar> | null>(null);
const ranking = shallowRef<RosterRanking | null>(null);
const rankedInvestment = ref(investment.value);
const restored = ref(false);
/** set when the ranking shown came from this browser's saved results (a new tab, another day), not this tab */
const savedAt = ref<number | null>(null);
const live = shallowRef<{ characters: CharacterRank[]; teams: TeamRank[]; investment: boolean } | null>(null);
const isRunning = ref(false);
const progress = ref({ done: 0, total: 0, label: "" });
const error = ref<string | null>(null);

const shown = computed(() => live.value ?? ranking.value);
const shownInvestment = computed(() => (live.value ? live.value.investment : rankedInvestment.value));
// one placeholder per character still to score, so each scored row takes one's place: capped at eight, every row of a
// larger roster landed above eight that stayed and pushed them down (CLS 0.14 on a phone, batch 21 audit perf-04)
const pendingCharacters = computed(() => (isRunning.value ? Math.max(0, characterCount.value - (live.value?.characters.length ?? 0)) : 0));
const pendingTeams = computed(() => (isRunning.value && !(live.value?.teams.length ?? 0) ? 3 : 0));
const errorCount = computed(() => shown.value?.characters.reduce((n, c) => n + c.errors.length, 0) ?? 0);
const rotationsScored = computed(() => ranking.value?.characters.reduce((n, c) => n + c.rotationsEvaluated, 0) ?? 0);
const sortLabel = computed(() => {
  const by = sort.value.key === "damage" ? "damage" : sort.value.key === "upgrade" ? "best upgrade" : "name";
  return `sorted by ${by}${sort.value.dir === "asc" ? " ↑" : " ↓"}`;
});
const partial = computed(() => !isRunning.value && !!ranking.value?.incomplete);
const status = computed<RankingStatus>(() => ({
  state: isRunning.value ? "scoring" : ranking.value ? "live" : "idle",
  partial: partial.value,
  done: progress.value.done,
  total: progress.value.total,
  label: progress.value.label,
  computedAt: ranking.value?.computedAt ?? null,
  restored: restored.value,
  savedAt: isRunning.value ? null : savedAt.value,
}));

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(toRaw(value) ?? null)) as T;
let rerun = false;
let unmounted = false;
let leaveRanking: (() => void) | null = null;
onBeforeUnmount(() => {
  unmounted = true;
  leaveRanking?.(); // the run goes on and fills the cache for the next page that asks
});

async function compute(): Promise<void> {
  if (isRunning.value) {
    rerun = true; // an option changed mid-run: run again with it when this one ends
    return;
  }
  isRunning.value = true;
  error.value = null;
  const key = fingerprint();
  const withInvestment = investment.value;
  live.value = { characters: [], teams: [], investment: withInvestment };
  progress.value = { done: 0, total: 0, label: "starting" };
  // one run per fingerprint in this tab: /account or /weapons may have started it, and it writes the cache itself
  // (rankingCache.ts); joining hands over the rows scored so far at once
  const shared = sharedRanking(
    key,
    (onProgress) =>
      rankRoster(clone(characters.value ?? {}), clone(inventoryStore.echoes ?? []), clone(teams.value ?? []), {
        investment: withInvestment,
        autoTeamBuffs: autoTeamBuffs.value,
        onProgress,
      }),
    {
      onProgress: ({ done, total, label }, finished) => {
        progress.value = { done, total, label };
        const run = live.value;
        if (!run || !finished) return;
        // hand each scored row to the table as it lands (the same objects as the final result's)
        if (finished.kind === "character") live.value = { ...run, characters: [...run.characters, finished.rank] };
        else live.value = { ...run, teams: [...run.teams, finished.rank] };
      },
    },
  );
  leaveRanking = shared.leave;
  try {
    const result = await shared.promise;
    if (unmounted) return;
    // an option moved during the run (the palette's team-buff switch is not disabled): these are the other state's numbers
    if (key !== fingerprint()) {
      rerun = true;
      return;
    }
    ranking.value = result;
    rankedInvestment.value = withInvestment;
    restored.value = false;
    savedAt.value = null; // the run wrote (and saved) the cache itself
  } catch (err) {
    error.value = `Ranking failed: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    shared.leave();
    live.value = null;
    isRunning.value = false;
    if (rerun && !unmounted) {
      rerun = false;
      void refresh();
    }
  }
}

function show(cached: RosterRanking, saved: number | null): void {
  ranking.value = cached;
  rankedInvestment.value = investment.value;
  restored.value = true;
  savedAt.value = saved;
}

let refreshes = 0;
/** Show the cached ranking for the data as it is now (this tab's, else the one this browser saved), else score it. */
async function refresh(): Promise<void> {
  if (!characterCount.value) return;
  const gen = ++refreshes;
  const key = fingerprint();
  const cached = readCachedRanking(key);
  if (cached) return show(cached, null);
  if (!isRunning.value) {
    const saved = await readSavedRanking(key);
    if (gen !== refreshes) return; // an option moved meanwhile: the newer refresh owns the page
    if (saved && fingerprint() === key) return show(saved.ranking, saved.savedAt);
  }
  void compute();
}

onMounted(() => void refresh());
watch([investment, autoTeamBuffs], () => void refresh());
onAccountAdopted(() => void refresh());
</script>

<style scoped>
.my-rankings {
  /* the column is .plus-page's (the same 88rem as /account, so the Account · My roster switch does not move);
     the tables size their columns by this page's width (MyRankingsCharacters.vue), which the docked assistant narrows */
  container: mr / inline-size;
}
/* the intro on a line of its own: ui.css gives .plus-head__sub flex-basis 100% and max-width 75ch, so with a short
   actions slot (the empty page: the (i) alone) the 75ch intro fitted beside the title on a wide screen
   (for the coordinator: the same fix belongs in ui.css) */
.mr-head :deep(.plus-head__sub) {
  max-width: none;
}
.mr-head :deep(.plus-head__text) {
  max-width: 75ch;
}
.mr-sortby {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  min-height: var(--plus-tap);
  padding: 0 0.25rem;
  font-size: var(--plus-fs-small);
  font-weight: 600;
  color: oklch(var(--bc) / 0.7);
}
.mr-sortby:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
  border-radius: 0.3rem;
}
.mr-energy-link {
  margin-top: 0.6rem;
  font-size: 0.8rem;
}
.mr-section {
  margin-top: 1.5rem;
}
.mr-progress {
  height: 2px;
  margin-bottom: -2px;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.06);
  overflow: hidden;
}
.mr-progress > span {
  display: block;
  height: 100%;
  background: oklch(var(--in));
  transition: width 0.2s ease;
}
.mr-foot {
  margin-top: 1.25rem;
  font-size: 0.72rem;
  color: oklch(var(--bc) / 0.45);
}
@media (max-width: 767px) {
  .mr-section {
    margin-top: 1.1rem;
  }
  /* the energy line is one line while the ranking scores and two once it has its verdict ("1 character short on ER ·
     1 overcapping crit"): its two lines are kept from the start, so the table does not move down when scoring ends
     (batch 21 audit, perf-04) */
  .my-rankings .mr-energy-link {
    min-height: 2.4rem;
    align-items: flex-start;
  }
}
</style>

<style>
/* shared by the /my-rankings children (section heads, counts, segmented filters) */
.my-rankings .mr-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: 0.4rem;
}
.my-rankings .mr-section-head__meta {
  font-size: 0.72rem;
  color: oklch(var(--bc) / 0.45);
}
.my-rankings .mr-h2 {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.05rem;
  font-weight: 700;
}
.my-rankings .mr-count {
  padding: 0.05rem 0.45rem;
  border-radius: 9999px;
  font-size: 0.7rem;
  font-weight: 700;
  color: oklch(var(--bc) / 0.6);
  background: oklch(var(--bc) / 0.08);
}
.my-rankings .mr-note {
  font-size: 0.85rem;
  color: oklch(var(--bc) / 0.65);
}
.my-rankings .mr-seg {
  display: inline-flex;
  padding: 0.15rem;
  border-radius: 0.55rem;
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
@media (max-width: 767px) {
  /* 40 px tap targets at 130 % text (the team filter measured 32 px) */
  .my-rankings .mr-seg .mr-seg__btn {
    min-height: 40px;
  }
}
.my-rankings .mr-seg__btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.6rem;
  border-radius: 0.4rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: oklch(var(--bc) / 0.6);
}
.my-rankings .mr-seg__btn--on {
  color: oklch(var(--bc));
  background: oklch(var(--b1));
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
}
.my-rankings .mr-seg__n {
  font-size: 0.65rem;
  opacity: 0.85; /* the segment's text is muted already: 0.6 on top of it read at 2.1 : 1 (a11y audit M2) */
}
</style>
