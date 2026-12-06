<template>
  <Nav cur-page="account" :disable-mobile-nav="true"></Nav>
  <div class="acc plus-page" data-test-account>
    <PlusPageHeader title="My account" intro="Your roster, the teams you can field and what to invest in next, scored by this app's engine on your real builds.">
      <template #badge>
        <span
          class="acc-source"
          :class="{ 'acc-source--partial': partial }"
          :data-state="sourceState"
          :data-saved-result="savedAt ?? undefined"
          role="status"
          data-test-account-source
          :title="sourceTitle">
          <span class="acc-source__dot" aria-hidden="true"></span>
          {{ sourceLabel }}
        </span>
      </template>
      <template #nav><PageGroupTabs current="account" :rankings-hash="rankingsMineHash()" /></template>
      <template v-if="setUpCount" #actions>
        <button
          type="button"
          class="plus-btn acc-refresh"
          :disabled="busy"
          :aria-label="busy ? 'Scoring…' : SCORE_AGAIN"
          :title="busy ? 'Scoring…' : 'Score everything again from the data as saved'"
          data-test-account-recompute
          @click="refresh(true)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" :class="{ 'acc-spin': busy }" aria-hidden="true">
            <path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span class="max-sm:hidden">{{ busy ? "Scoring…" : SCORE_AGAIN }}</span>
        </button>
      </template>
    </PlusPageHeader>

    <section v-if="!setUpCount" data-test-account-empty>
      <EmptyState
        account
        title="Your account, scored on your real builds"
        text="No character has a weapon equipped yet. Bring your account in or build someone, and this page lays out your roster, the teams you can field and what to invest in next." />
    </section>

    <template v-else>
      <div v-if="runError" role="alert" class="alert alert-error text-sm mb-3" data-test-account-error>
        <span>{{ runError }}</span>
        <button type="button" class="btn btn-sm" @click="refresh(true)">Try again</button>
      </div>
      <div v-if="partial" role="status" class="alert alert-warning text-left text-sm mb-3" data-test-account-partial>{{ PARTIAL_RANKING_TEXT }}</div>
      <AccountHero :kpis="kpis" :status="rankingStatus" :owned="ownedKeys" />
      <!-- Wuthering Tools+: the notices under the hero, not over it (batch 21, account-01: on a phone the best team sat
           2,034 px down, under five of them). Each is short until opened: the buff conflicts one line per build. -->
      <div class="plus-notices acc-notices" data-test-account-notices>
        <!-- saved teams from Team rankings read off an older engine (src/sim/syncNotice) -->
        <SyncNotice />
        <!-- builds with two buffs on that the game does not allow together, and what that does to the figures (src/sim/buffConflicts/) -->
        <BuffConflictNotices quiet compact :level="2" @changed="refresh()" />
        <BackupStatus variant="account" />
        <!-- What's new: one line while /whats-new holds something this browser has not seen -->
        <WhatsNewCard />
      </div>
      <TodayCard class="acc-energy" />
      <!-- Wuthering Tools+ energy check: "2 characters short on ER · 1 overcapping crit" (src/sim/energy/) -->
      <EnergySummaryTile class="acc-energy" data-test-account-energy />
      <!-- Wuthering Tools+ "What moved in your numbers": the three biggest moves since the last record (src/sim/numbersLog/) -->
      <NumbersMovedCard class="acc-energy" :scoring="rankingStatus.state === 'running'" />

      <div class="acc-grid">
        <AccountInvest
          class="acc-grid__invest"
          :items="shownItems"
          :status="planStatus"
          :ranking-ready="!!ranking"
          :owned="ownedKeys"
          :invest-by="prefs.investBy"
          @update:invest-by="prefs.investBy = $event"
          @open="openCharacter">
          <template #own>
            <AccountOwnUpgrades
              :rows="own.rows.value"
              :status="own.status.value"
              :check="own.check.value"
              :ranking-ready="!!ranking"
              :invest-by="prefs.investBy"
              :energy-busy="own.energyBusy.value"
              :tuner-running="own.tunerRunning.value"
              @check="own.checkEchoes"
              @cancel="own.cancel"
              @open="openCharacter" />
          </template>
        </AccountInvest>
        <AccountRoster
          v-model:filter="prefs.filter"
          v-model:sort="prefs.sort"
          class="acc-grid__roster"
          :cards="cards"
          :scoring="rankingStatus.state === 'running'"
          :owned="ownedKeys"
          @open="openCharacter" />
        <AccountTeams class="acc-grid__teams" :teams="teamRows" :scoring="rankingStatus.state === 'running'" :owned="ownedKeys" />
      </div>
      <!-- Wuthering Tools+ Gear map: every equipped echo coloured by Echo Lab's roll rating (src/sim/gearMap/) -->
      <GearMap :cards="cards" />

      <p v-if="ranking" class="acc-foot">
        Scored {{ new Date(ranking.computedAt).toLocaleString() }}{{ rankingStatus.savedAt ? " (saved in this browser)" : rankingStatus.restored ? " (kept for this tab)" : "" }} · average damage
        per rotation on each character's best rotation, enemy level 100, 20 % RES, no stacks on it (Teams scores a saved team at its own enemy) ·
        {{ ranking.characters.length }} characters, {{ ranking.teams.length }} team rotations.
      </p>
    </template>

    <AccountCharacterDrawer
      :card="drawerCard"
      :items="drawerItems"
      :rank="drawerRank"
      :roster-size="shownRanking?.characters.length ?? 0"
      :scoring="rankingStatus.state === 'running'"
      :owned="ownedKeys"
      :own="drawerOwn"
      :section="drawerSection"
      :ranking-teams="ranking?.teams"
      @close="closeDrawer"
      @calculator="toCalculator"
      @changed="refresh()" />
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /account, "My account": the account dashboard (the plus landing page in the nav hub). The
// Account State as KPI tiles, a roster grid of character cards (upstream's Build Score, the roster ranking's best
// rotation, the headline investment, the teams each one is in), "What to invest in next" (investPlan.ts: engine
// gains on each character's best rotation and their strongest fieldable team) and the teams the roster can field.
// Data and runs: useAccountData.ts; the view model: accountView.ts.
import { computed, defineAsyncComponent, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { rankingsMineHash } from "./accountState";
import { useAccountData } from "./useAccountData";
import { PREFS_KEY, accountKpis, fieldableTeams, readAccountPrefs, rosterCards, type AccountPrefs } from "./accountView";
import { sortInvestItems } from "./investPlan";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import PageGroupTabs from "../ui/PageGroupTabs.vue";
import EmptyState from "../ui/EmptyState.vue";
import { SCORE_AGAIN } from "../display/terms";
import { PARTIAL_RANKING_TEXT } from "../myRankings/rankingCache";
import AccountHero from "./AccountHero.vue";
import AccountInvest from "./AccountInvest.vue";
import AccountRoster from "./AccountRoster.vue";
import AccountTeams from "./AccountTeams.vue";
import AccountCharacterDrawer from "./AccountCharacterDrawer.vue";
import AccountOwnUpgrades from "./AccountOwnUpgrades.vue";
import { useOwnUpgrades } from "./useOwnUpgrades";
import { drawerOwnOf } from "./ownUpgrades";
import EnergySummaryTile from "../energy/EnergySummaryTile.vue";
import TodayCard from "../today/TodayCard.vue"; // Wuthering Tools+ /today at a glance
import WhatsNewCard from "../whatsNew/WhatsNewCard.vue";
import NumbersMovedCard from "../numbersLog/NumbersMovedCard.vue";
import BuffConflictNotices from "../buffConflicts/BuffConflictNotices.vue";
import SyncNotice from "../syncNotice/SyncNotice.vue";
import { useSavedNote } from "../persist/useSavedNote";
import { onAccountAdopted } from "../storage/crossTabSync";

// when a copy of the account last left this browser, with Share and Download; loaded after the page (src/sim/backup/)
const BackupStatus = defineAsyncComponent(() => import("../backup/BackupStatus.vue"));
// every equipped echo coloured by Echo Lab's roll rating, loaded after the page (src/sim/gearMap/)
const GearMap = defineAsyncComponent(() => import("../gearMap/GearMap.vue"));

useDocumentTitle(
  "My account — Wuthering Waves Calculator & Optimizer",
  "Your Wuthering Waves roster at a glance: builds, sequences, the teams you can field and what to invest in next, scored on your own builds.",
);

const route = useRoute();
const router = useRouter();
const data = useAccountData();
const { account, setUpCount, ownedKeys, ranking, shownRanking, rankingStatus, shownItems, planStatus, refresh } = data;
// "With what you own": better echoes in the inventory (on demand), the Tuner plan, Energy Regen shortfalls
const own = useOwnUpgrades(data);

// ---- preferences (per browser)
const prefs = reactive<AccountPrefs>(readStoredPrefs());
function readStoredPrefs(): AccountPrefs {
  try {
    return readAccountPrefs(localStorage.getItem(PREFS_KEY));
  } catch {
    return readAccountPrefs(null);
  }
}
watch(
  prefs,
  () => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable: the choice lasts this visit */
    }
  },
  { deep: true },
);

// ---- view model
const cards = computed(() =>
  rosterCards({
    state: account.value,
    characters: data.characters.value ?? {},
    inventoryEchoes: data.inventoryEchoes.value,
    ranking: shownRanking.value,
    plan: shownItems.value,
    favorites: data.favorites.value ?? [],
  }),
);
const kpis = computed(() => accountKpis(account.value, cards.value, shownRanking.value));
const teamRows = computed(() => fieldableTeams(shownRanking.value));
const busy = computed(() => rankingStatus.value.state === "running" || planStatus.value.state === "running");

const runError = computed(() =>
  rankingStatus.value.state === "error"
    ? `The roster could not be scored: ${rankingStatus.value.error}`
    : planStatus.value.state === "error"
      ? `The investment list could not be computed: ${planStatus.value.error}`
      : null,
);
const sourceState = computed(() => (busy.value ? "scoring" : ranking.value ? "live" : "idle"));
// Wuthering Tools+ saved results: a ranking or plan read back from this browser says when it was saved
const savedAt = computed(() => (busy.value ? null : (rankingStatus.value.savedAt ?? planStatus.value.savedAt)));
const savedNote = useSavedNote(() => savedAt.value, SCORE_AGAIN);
const sourceTitle = computed(() => {
  const device = "Read from this browser's saved data — characters, inventory and teams. Nothing leaves the device.";
  return savedNote.value.text ? `${savedNote.value.title} ${device}` : device;
});
const partial = computed(() => !busy.value && (!!ranking.value?.incomplete || !!planStatus.value.partial));
const sourceLabel = computed(() =>
  busy.value ? "Scoring · this browser" : partial.value ? "Partial · this visit only" : ranking.value ? (savedNote.value.text ? `Live · ${savedNote.value.text}` : "Live · this browser") : "This browser",
);

// ---- the character drawer
const drawerId = ref<string | null>(null);
const drawerCard = computed(() => cards.value.find((c) => c.id === drawerId.value) ?? null);
const drawerItems = computed(() => sortInvestItems((shownItems.value ?? []).filter((i) => i.characterId === drawerId.value), prefs.investBy));
const drawerRank = computed(() => shownRanking.value?.characters.find((c) => c.id === drawerId.value) ?? null);
const drawerOwn = computed(() => (drawerId.value ? drawerOwnOf(drawerId.value, own.rows.value, own.check.value, own.status.value.state, prefs.investBy) : null));
function openCharacter(id: string): void {
  drawerId.value = id;
  // a drawer opened by a press goes in the address too (replace: Back is not one more step), so Back from one of its
  // tools returns to it (journeys J3); one opened from the address already carries it, with its &section
  if (route.query.focus === id) return;
  const query = { ...route.query };
  query.focus = id;
  delete query.section;
  void router.replace({ query });
}
/** `?focus=<character>` (the palette's "Cost to max: <name>"): that drawer, once their card is in. `&section=cost` (or
 *  `levels`, "What each level is worth") opens it at that section. Closing takes both off the address, so the same link opens it again and a reload doesn't. */
const drawerSection = computed(() => (typeof route.query.section === "string" ? route.query.section : null));
function openFocused(): void {
  const focus = route.query.focus;
  if (typeof focus === "string" && drawerId.value !== focus && cards.value.some((c) => c.id === focus)) openCharacter(focus);
}
watch([() => route.query.focus, () => cards.value.length], openFocused);
function closeDrawer(): void {
  drawerId.value = null;
  if (route.query.focus === undefined) return;
  const query = { ...route.query };
  delete query.focus;
  delete query.section;
  void router.replace({ query });
}
function toCalculator(id: string): void {
  data.setActiveCharacter(id);
  void router.push("/");
}

onMounted(() => {
  void refresh();
  openFocused(); // after the mount: the drawer opens on a change of its card, and a stored account has its cards already
});
onAccountAdopted(() => void refresh());
</script>

<style scoped>
.acc-source {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.15rem 0.6rem 0.15rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
  color: oklch(var(--bc) / 0.75);
  background: oklch(var(--bc) / 0.06);
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.08);
}
.acc-source__dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.35);
}
.acc-source[data-state="live"] .acc-source__dot {
  background: oklch(var(--su));
  box-shadow: 0 0 0 3px oklch(var(--su) / 0.2);
}
.acc-source--partial[data-state="live"] .acc-source__dot {
  background: oklch(var(--wa));
  box-shadow: 0 0 0 3px oklch(var(--wa) / 0.2);
}
.acc-source[data-state="scoring"] .acc-source__dot {
  background: oklch(var(--in));
  animation: acc-pulse 1s ease-in-out infinite;
}
@keyframes acc-pulse {
  50% {
    box-shadow: 0 0 0 5px oklch(var(--in) / 0.15);
  }
}
.acc-spin {
  animation: acc-spin 1s linear infinite;
}
@keyframes acc-spin {
  to {
    transform: rotate(360deg);
  }
}
.acc-notices {
  margin-top: 0.9rem;
}
/* the roster beside a rail (invest, then teams) on wide screens; one column, invest first, below that */
.acc-grid {
  display: grid;
  gap: 1.5rem;
  margin-top: 1.5rem;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas:
    "invest"
    "roster"
    "teams";
}
.acc-grid__invest {
  grid-area: invest;
}
.acc-grid__roster {
  grid-area: roster;
}
.acc-grid__teams {
  grid-area: teams;
}
@media (min-width: 1280px) {
  .acc-grid {
    grid-template-columns: minmax(0, 1fr) 25rem;
    grid-template-rows: auto 1fr;
    grid-template-areas:
      "roster invest"
      "roster teams";
    align-items: start;
  }
}
.acc-foot {
  margin-top: 1.5rem;
  font-size: 0.72rem;
  color: oklch(var(--bc) / 0.45);
}
@media (max-width: 767px) {
  .acc-grid {
    gap: 1.1rem;
    margin-top: 1.1rem;
  }
}
</style>

<style>
/* shared by the /account children: section heads, counts, segmented controls */
.acc .acc-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: 0.6rem;
}
.acc .acc-h2 {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.05rem;
  font-weight: 700;
}
.acc .acc-count {
  padding: 0.05rem 0.45rem;
  border-radius: 9999px;
  font-size: 0.7rem;
  font-weight: 700;
  color: oklch(var(--bc) / 0.6);
  background: oklch(var(--bc) / 0.08);
}
.acc .acc-meta {
  font-size: 0.72rem;
  color: oklch(var(--bc) / 0.5);
}
.acc .acc-seg {
  display: inline-flex;
  max-width: 100%;
  padding: 0.15rem;
  border-radius: 0.55rem;
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.acc .acc-seg__btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.6rem;
  border-radius: 0.4rem;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
  color: oklch(var(--bc) / 0.6);
}
.acc .acc-seg__btn:hover {
  color: oklch(var(--bc));
}
.acc .acc-seg__btn--on {
  color: oklch(var(--bc));
  background: oklch(var(--b1));
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
}
.acc .acc-seg__n {
  font-size: 0.65rem;
  opacity: 0.85; /* the segment's text is muted already: 0.6 on top of it read at 2.1 : 1 (a11y audit M2) */
}
.acc .acc-panel {
  border-radius: 0.9rem;
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.acc .acc-gain-up {
  color: oklch(var(--su));
}
.acc .acc-gain-down {
  color: oklch(var(--er));
}
.acc-energy {
  margin-top: 0.75rem;
}
</style>
<style>
/* phones: 40 px tap targets at 130 % text (the audit measured 28 px kind chips, 32 px filters, a 22 px "How these are
   scored"); the selectors outrank the children's own scoped rules */
@media (max-width: 767px) {
  .acc .acc-seg .acc-seg__btn {
    min-height: 40px;
  }
  .acc .inv__kinds .inv-chip {
    min-height: 40px;
    padding-left: 0.75rem;
    padding-right: 0.75rem;
  }
  .acc .inv .inv__help > summary {
    display: flex;
    align-items: center;
    min-height: 40px;
  }
  .acc .roster__elements .roster__el {
    width: 40px;
    height: 40px;
  }
}
</style>
