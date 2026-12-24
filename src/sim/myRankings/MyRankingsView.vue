<template>
  <Nav cur-page="my-rankings" :disable-mobile-nav="true"></Nav>
  <div class="my-rankings plus-page plus-stack" data-test-my-rankings>
    <PlusPageHeader title="My roster rankings" intro="Who hits hardest on the builds they really wear, and what would raise each most.">
      <template #nav><PageGroupTabs current="my-rankings" /></template>
      <template v-if="characterCount" #actions>
        <RunStatus
          :state="runState"
          verb="Ranked"
          busy-verb="Ranking"
          :text="statusText"
          :at="rankedAt"
          :again="ranking || isRunning || opening ? RANK_AGAIN : 'Rank my roster'"
          failed-text="Ranking failed"
          :title="savedNote.text ? savedNote.title : undefined"
          :state-attrs="{ 'data-test-my-rankings-status': '', 'data-status': statusWord, 'data-saved-result': savedShown }"
          :again-attrs="{ 'data-test-my-rankings-compute': '' }"
          @again="compute" />
        <MyRankingsToolbar v-model:investment="investment" :running="isRunning" />
      </template>
    </PlusPageHeader>

    <MyRankingsEmpty v-if="!characterCount" />
    <template v-else>
      <WorkStatus :busy="isRunning" busy-text="Ranking your roster" :done-text="error ? '' : 'Your roster is ranked'" />
      <div v-if="error || partial" class="plus-notices">
        <Notice v-if="error" tone="error" title="The ranking did not finish" :summary="error" role="alert" data-test-my-rankings-error>
          <template #actions><button type="button" class="plus-btn" @click="compute">{{ TRY_AGAIN }}</button></template>
        </Notice>
        <Notice v-if="partial" tone="warn" :title="PARTIAL_RANKING_TEXT" role="status" data-test-my-rankings-partial />
      </div>

      <section class="plus-stack plus-stack--item" aria-label="Summary">
        <MyRankingsKpis :account="account" :strongest="strongest" :maxed="maxedCount" />
        <!-- the account's Energy Regen in one line, a link to /energy (src/sim/energy/) -->
        <EnergySummaryTile variant="inline" class="mr-energy-link" data-test-my-rankings-energy-link />
      </section>

      <section aria-labelledby="mr-characters">
        <SectionHead id="mr-characters" title="Resonators" :count="characterCount" :sub="charactersSub">
          <template #actions>
            <MyRankingsSwitch v-model="investment" label="Upgrade estimates" :running="isRunning" data-test-my-rankings-investment />
            <!-- a phone hides the column headers that sort -->
            <label class="mr-sortby">
              <span class="sr-only">Sort resonators by</span>
              <select v-model="sortChoice" class="select select-bordered select-sm" data-test-my-rankings-sortby>
                <option v-for="o in sortOptions" :key="o.key" :value="o.key">{{ o.label }}</option>
              </select>
            </label>
          </template>
        </SectionHead>
        <MyRankingsCharacters
          v-if="shown || isRunning || opening"
          v-model:sort="sort"
          :ranks="shown?.characters ?? []"
          :teams="shown?.teams ?? []"
          :investment="shownInvestment"
          :pending="pendingCharacters"
          :waiting="waiting"
          :grades="grades"
          :owned="ownedKeys"
          :focus="focus"
          @changed="refresh()" />
        <p v-if="errorCount" class="plus-section-sub mr-errors">
          {{ errorCount }} rotation{{ errorCount === 1 ? "" : "s" }} could not be worked out on these builds and {{ errorCount === 1 ? "was" : "were" }} left out. A resonator's Rotations list says which.
        </p>
      </section>

      <MyRankingsTeams v-if="shown || isRunning || opening" :teams="shown?.teams ?? []" :pending="pendingTeams" :running="isRunning" :owned="ownedKeys" />

      <NextLinks :links="NEXT" />
      <MyRankingsInfo :ranking="isRunning ? null : ranking" />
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
import { isSetUp, rankRoster, refinementOf, sequenceOf, type CharacterRank, type RosterRanking, type TeamRank } from "./rankRoster";
import { onlySetUp, PARTIAL_RANKING_TEXT, rankingFingerprint, readCachedRanking, readEarlierRanking, readSavedRanking, sharedRanking } from "./rankingCache";
import { DEFAULT_DIR, type SortDir, type SortKey } from "./rows";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { onAccountAdopted } from "../storage/crossTabSync";
import { accountStateOf, rankingsMineHash } from "../account/accountState";
import { ownKeyOf } from "../buildTeam/teamForAccount";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import PageGroupTabs from "../ui/PageGroupTabs.vue";
import EnergySummaryTile from "../energy/EnergySummaryTile.vue";
import NextLinks, { type NextLink } from "../ui/NextLinks.vue";
import Notice from "../ui/Notice.vue";
import RunStatus, { type RunState } from "../ui/RunStatus.vue";
import SectionHead from "../ui/SectionHead.vue";
import WorkStatus from "../display/WorkStatus.vue";
import { characterDisplayName, characterShortName } from "../display/names";
import { fmtEarlier } from "../display/format";
import { RANK_AGAIN, TRY_AGAIN } from "../display/terms";
import { useSavedNote } from "../persist/useSavedNote";
import { buildScoreOf, type BuildScore } from "../account/buildScore";
import MyRankingsInfo from "./MyRankingsInfo.vue";
import MyRankingsToolbar from "./MyRankingsToolbar.vue";
import MyRankingsKpis from "./MyRankingsKpis.vue";
import MyRankingsSwitch from "./MyRankingsSwitch.vue";
import MyRankingsEmpty from "./MyRankingsEmpty.vue";
import MyRankingsCharacters, { type WaitingRow } from "./MyRankingsCharacters.vue";
import MyRankingsTeams from "./MyRankingsTeams.vue";
import "../phone-tables.css";

// each page sets its own tab title (Ryan's #672)
useDocumentTitle(
  "My roster rankings — Wuthering Waves Calculator & Optimizer",
  "Your own resonators and teams ranked by the calculator on your real builds, with what-if sequences, weapons and substat weights.",
);
// `?focus=<id>&tab=substats|whatif|rotations` (from /account's drawer) opens that row on that tab once it is scored
const route = useRoute();
const characterStore = useCharacterStore();
const focus = computed<{ id: string; tab: "whatif" | "substats" | "rotations" } | null>(() => {
  const id = typeof route?.query.focus === "string" ? ownKeyOf(route.query.focus, characterStore.characters as Record<string, unknown>) : null;
  const tab = route?.query.tab;
  if (!id) return null;
  return { id, tab: tab === "whatif" || tab === "rotations" ? tab : "substats" };
});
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
const ranking = shallowRef<RosterRanking | null>(null);
const rankedInvestment = ref(investment.value);
/** set when the ranking shown came from this browser's saved results (a new tab, another day), not this tab */
const savedAt = ref<number | null>(null);
const live = shallowRef<{ characters: CharacterRank[]; teams: TeamRank[]; investment: boolean } | null>(null);
const isRunning = ref(false);
/** the first moment, before it is known whether a saved ranking is there: the page has the ranking's shape already, so
 *  what stands below it does not jump (batch 31) */
const opening = ref(true);
const progress = ref({ done: 0, total: 0, label: "" });
const error = ref<string | null>(null);

/** the last whole ranking while the new one runs, or when it failed: without the resonators the account no longer has
 *  set up (another tab removed them, or brought another account in) */
const lastWhole = computed(() => (ranking.value && (isRunning.value || error.value) ? onlySetUp(ranking.value, ownedKeys.value) : null));
/** a new run over a ranking that is on screen: that one stays until the new one is whole, and the page says so */
const keepsLast = computed(() => isRunning.value && !!lastWhole.value);
const shown = computed(() => lastWhole.value ?? live.value ?? (error.value ? null : ranking.value));
const shownInvestment = computed(() => (live.value && !keepsLast.value ? live.value.investment : rankedInvestment.value));
/** rows still on their way are drawn as such */
const filling = computed(() => opening.value || (isRunning.value && !keepsLast.value));
// one placeholder per character still to score, so each scored row takes one's place: capped at eight, every row of a
// larger roster landed above eight that stayed and pushed them down (CLS 0.14 on a phone, batch 21 audit perf-04)
const pendingCharacters = computed(() => (filling.value ? Math.max(0, characterCount.value - (live.value?.characters.length ?? 0)) : 0));
const pendingTeams = computed(() => (filling.value && !(live.value?.teams.length ?? 0) ? 3 : 0));
const errorCount = computed(() => shown.value?.characters.reduce((n, c) => n + c.errors.length, 0) ?? 0);
const partial = computed(() => !isRunning.value && !!ranking.value?.incomplete);

// ---- the state in the header
const statusWord = computed(() => (isRunning.value ? "scoring" : ranking.value ? "live" : "idle"));
const runState = computed<RunState>(() => (isRunning.value || (opening.value && characterCount.value > 0) ? "working" : error.value ? "failed" : !ranking.value ? "idle" : partial.value ? "changed" : "fresh"));
const rankedAt = computed(() => (ranking.value ? Date.parse(ranking.value.computedAt) : null));
const savedShown = computed(() => (isRunning.value ? undefined : (savedAt.value ?? undefined)));
const savedNote = useSavedNote(() => savedShown.value, RANK_AGAIN);
/** the resonators first, then the teams: "Ranking 12 of 26", "Teams 40 of 129" (short: a longer line wrapped the header on a phone and moved the page) */
const statusText = computed<string | null>(() => {
  if (partial.value) return "Partly ranked";
  if (!isRunning.value) return opening.value && characterCount.value ? `Ranking 0 of ${characterCount.value}` : null;
  const { done, total } = progress.value;
  const n = characterCount.value;
  if (done < n || total <= n) return `Ranking ${Math.min(done, n)} of ${n}`;
  return `Teams ${done - n} of ${total - n}`;
});

// ---- what the page knows before (and beside) the figures
const strongest = computed(() => {
  let best: { name: string; damage: number } | null = null;
  for (const c of shown.value?.characters ?? []) if (c.best && c.best.avgDamage > (best?.damage ?? 0)) best = { name: characterShortName(c.id) || c.name, damage: c.best.avgDamage };
  return best;
});
const maxedCount = computed(() => ownedKeys.value.filter((id) => sequenceOf(characters.value[id]) >= 6 && refinementOf(characters.value[id]) >= 5).length);
const grades = computed(() => {
  const out = new Map<string, BuildScore>();
  for (const id of ownedKeys.value) {
    const score = buildScoreOf(id, characters.value[id], inventoryStore.echoes ?? []);
    if (score) out.set(id, score);
  }
  return out;
});
/** the resonators still to rank, in the order they are ranked (by id): each row is there with their name and build, and
 *  only its figure is on its way */
const waiting = computed<WaitingRow[]>(() => {
  if (!filling.value) return [];
  const landed = new Set((live.value?.characters ?? []).map((c) => c.id));
  return [...ownedKeys.value]
    .filter((id) => !landed.has(id))
    .sort()
    .map((id) => ({ id, name: characterDisplayName(id) || id, sequence: sequenceOf(characters.value[id]), refinement: refinementOf(characters.value[id]), weapon: (characters.value[id]?.weapon as string | undefined) ?? null }));
});

/** the ranking on screen is the last whole one: how old it is, once that is more than a moment */
const lastText = computed(() => {
  const age = fmtEarlier(rankedAt.value);
  const what = age === "updating" ? "Your last ranking" : `Your last ranking, ${age}`;
  if (!isRunning.value) return `${what}: the new one did not finish.`;
  return `${what}, until the new one is ready.`;
});
const charactersSub = computed(() =>
  lastWhole.value ? lastText.value : shownInvestment.value ? "Damage per rotation, and the next upgrade." : "Damage per rotation.",
);
const SORT_LABELS: Record<SortKey, string> = { damage: "By damage", upgrade: "By next upgrade", name: "By name" };
const sortOptions = computed(() => (["damage", "upgrade", "name"] as const).filter((k) => k !== "upgrade" || shownInvestment.value || sort.value.key === k).map((key) => ({ key, label: SORT_LABELS[key] })));
const sortChoice = computed<SortKey>({ get: () => sort.value.key, set: (key) => (sort.value = { key, dir: DEFAULT_DIR[key] }) });

const NEXT: NextLink[] = [
  { title: "Build my team", text: "The best echoes you own for three resonators", to: "/build-team" },
  { title: "Team rankings", text: "Every team your account can field, by wuwa_calc", to: { path: "/rankings", hash: rankingsMineHash() } },
  { title: "Weapon value", text: "What a signature or a refinement is worth to each of them", to: "/weapons" },
];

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
  opening.value = false;
  error.value = null;
  const key = fingerprint();
  const withInvestment = investment.value;
  live.value = { characters: [], teams: [], investment: withInvestment };
  progress.value = { done: 0, total: 0, label: "starting" };
  if (!ranking.value) void showEarlier(key);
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
        // hand each scored row to the table (the same objects as the final result's); they come a few times a second,
        // several at once (rankingCache.ts), so the table is drawn once for all of them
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
    savedAt.value = null; // the run wrote (and saved) the cache itself
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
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

/** The page was opened after the account changed: the last whole ranking this browser saved is on screen while the new
 *  one is worked out, as it is when the page was open all along (batch 31 audit, perf-04). */
async function showEarlier(key: string): Promise<void> {
  const last = await readEarlierRanking(key, ownedKeys.value);
  if (!last || unmounted || ranking.value || !isRunning.value || fingerprint() !== key) return;
  rankedInvestment.value = investment.value;
  ranking.value = last.ranking;
}

function show(cached: RosterRanking, saved: number | null): void {
  opening.value = false;
  error.value = null; // an earlier run's, over figures that are whole
  ranking.value = cached;
  rankedInvestment.value = investment.value;
  savedAt.value = saved;
}

let refreshes = 0;
/** Show the cached ranking for the data as it is now (this tab's, else the one this browser saved), else score it. */
async function refresh(): Promise<void> {
  if (!characterCount.value) {
    opening.value = false;
    return;
  }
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
  /* the tables size their columns by this page's width (MyRankingsCharacters.vue), which the docked assistant narrows */
  container: mr / inline-size;
}
.mr-energy-link {
  justify-self: start;
  font-size: var(--plus-fs-small);
}
.mr-errors {
  margin-top: 0.6rem;
}
@media (min-width: 768px) {
  .mr-sortby {
    display: none;
  }
}
@media (max-width: 767px) {
  /* one line while the check runs, two with its verdict: both kept from the start, so the table stays where it is */
  .mr-energy-link {
    min-height: 2.4rem;
    align-items: flex-start;
  }
}
</style>
