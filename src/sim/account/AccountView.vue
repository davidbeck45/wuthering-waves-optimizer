<template>
  <Nav cur-page="account" :disable-mobile-nav="true"></Nav>
  <div class="acc plus-page" data-test-account>
    <PlusPageHeader title="My account" intro="How you are doing, and what to do next.">
      <template #nav><PageGroupTabs current="account" :rankings-hash="rankingsMineHash()" /></template>
      <template v-if="setUpCount" #actions>
        <RunStatus
          :state="runState"
          verb="Scored"
          busy-verb="Scoring"
          :at="scoredAt"
          :text="partial ? 'Scored in part' : null"
          :title="sourceTitle"
          :again="SCORE_AGAIN"
          again-title="Score everything again from your account as it is now"
          :state-attrs="{ 'data-test-account-source': '', 'data-state': sourceState, 'data-saved-result': savedAt ?? undefined }"
          :again-attrs="{ 'data-test-account-recompute': '', class: 'acc-refresh' }"
          @again="refresh(true)" />
      </template>
    </PlusPageHeader>
    <WorkStatus :busy="busy && !!setUpCount" busy-text="Scoring your account" :done-text="runError ? '' : 'Your account is scored'" />

    <Notice v-if="goneNote" tone="info" :title="goneNote" dismissible class="acc-gone" role="status" data-test-account-gone @dismiss="goneNote = ''" />

    <section v-if="!setUpCount" data-test-account-empty>
      <EmptyState
        account
        title="Your account, scored on your real builds"
        text="No resonator has a weapon equipped yet. Bring your account in or build someone, and this page shows your best team, what to do next and how every build is doing." />
    </section>

    <template v-else>
      <WorkFailed v-if="runError" :what="runError.what" :error="runError.error" class="acc-block" data-test-account-error @again="refresh(true)" />
      <Notice v-if="partial" tone="warn" :title="PARTIAL_RANKING_TEXT" class="acc-block" data-test-account-partial />

      <!-- the first screen: how the account is doing, and the one thing to do next -->
      <div class="acc-top">
        <AccountHero class="acc-top__hero" :kpis="kpis" :status="rankingStatus" :owned="ownedKeys" :cards="cards" :earlier-at="earlierAt" />
        <div class="acc-top__side">
          <AccountNextStep :step="nextStep" @check="own.checkEchoes" @open="openCharacter" @all="showSteps" />
          <AccountTiles :kpis="kpis" :scoring="filling" />
        </div>
      </div>

      <!-- under the answer, never over it (batch 21, account-01), and one block for all of them, a row each: a saved team
           read before an update, a build with two buffs that cannot be on together, an account with no copy outside this browser. -->
      <section class="plus-card acc-block acc-look" aria-labelledby="acc-look-title" data-test-account-notices>
        <SectionHead id="acc-look-title" title="Worth a look" />
        <!-- each row draws itself and is not there while it has nothing to say; without a row the block is not there (CSS below) -->
        <div class="acc-look__rows">
          <SyncNotice />
          <!-- builds with two buffs on that the game does not allow together, and what that does to the figures (src/sim/buffConflicts/) -->
          <BuffConflictNotices quiet compact :level="3" @changed="refresh()" />
          <BackupStatus variant="account" />
        </div>
      </section>

      <div class="acc-lines acc-block">
        <SinceLastVisit />
        <WhatsNewCard />
        <TodayCard />
        <!-- Wuthering Tools+ energy check: who is short on Energy Regen (src/sim/energy/) -->
        <EnergySummaryTile data-test-account-energy />
      </div>

      <div class="acc-grid">
        <AccountInvest
          id="next-steps"
          ref="invest"
          class="acc-grid__invest"
          tabindex="-1"
          :items="shownItems"
          :earlier-at="earlierItemsAt"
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
        <div class="acc-grid__roster">
          <AccountRoster v-model:filter="prefs.filter" v-model:sort="prefs.sort" :cards="cards" :scoring="filling" :owned="ownedKeys" @open="openCharacter" />
        </div>
        <AccountTeams class="acc-grid__teams" :teams="teamRows" :scoring="filling" :owned="ownedKeys" :cards="cards" />
      </div>
      <!-- Wuthering Tools+ "What moved in your numbers": the three biggest moves since the last record (src/sim/numbersLog/) -->
      <NumbersMovedCard class="acc-section" :scoring="rankingStatus.state === 'running'" />
      <!-- Wuthering Tools+ Gear map: every equipped echo coloured by Echo Lab's roll rating (src/sim/gearMap/) -->
      <GearMap :cards="cards" />

      <Fold card class="acc-section" data-test-account-method>
        <p>
          Every figure is {{ DMG_ROT_LONG }} from {{ OWN_ENGINE }}, on your own builds and each resonator's best rotation, on {{ ONE_ENEMY_TEXT }}. Teams scores a saved team on the
          enemy saved with it, so a team built on negative statuses reads higher there.
        </p>
        <p v-if="ranking">
          Scored {{ fmtDateTime(ranking.computedAt) }}{{ rankingStatus.savedAt ? " and saved in this browser" : rankingStatus.restored ? " and kept for this tab" : "" }}:
          {{ ranking.characters.length }} resonators, {{ ranking.teams.length }} team rotations.
        </p>
        <p>Your account is read from this browser. Nothing leaves this device.</p>
      </Fold>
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
import { computed, defineAsyncComponent, nextTick, onMounted, reactive, ref, watch } from "vue";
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
import Fold from "../ui/Fold.vue";
import Notice from "../ui/Notice.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import RunStatus from "../ui/RunStatus.vue";
import WorkStatus from "../display/WorkStatus.vue";
import { fmtDateTime } from "../display/format";
import { ONE_ENEMY_TEXT } from "../display/ownEnemy";
import { DMG_ROT_LONG, OWN_ENGINE, SCORE_AGAIN } from "../display/terms";
import { PARTIAL_RANKING_TEXT } from "../myRankings/rankingCache";
import AccountHero from "./AccountHero.vue";
import AccountNextStep from "./AccountNextStep.vue";
import AccountTiles from "./AccountTiles.vue";
import SinceLastVisit from "./SinceLastVisit.vue";
import { focusTarget } from "./focusLink";
import { nextStepOf } from "./nextStep";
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
import SectionHead from "../ui/SectionHead.vue";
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
const { account, setUpCount, ownedKeys, ranking, shownRanking, rankingStatus, shownItems, freshItems, earlierAt, earlierItemsAt, planStatus, refresh } = data;
/** the first figures are still landing; with the last whole ones on screen nothing is missing, they are only older */
const filling = computed(() => rankingStatus.value.state === "running" && !earlierAt.value);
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
const nextStep = computed(() =>
  nextStepOf({
    rows: own.rows.value,
    check: own.status.value,
    items: freshItems.value,
    rankingReady: !!ranking.value,
    planRunning: planStatus.value.state === "running",
    investBy: prefs.investBy,
  }),
);
const invest = ref<{ $el: HTMLElement } | null>(null);
/** "All next steps": to the list, with the focus, so a keyboard goes on from there */
async function showSteps(): Promise<void> {
  await nextTick();
  const el = invest.value?.$el;
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "start" });
}
const busy = computed(() => rankingStatus.value.state === "running" || planStatus.value.state === "running");

const runError = computed(() =>
  rankingStatus.value.state === "error"
    ? { what: "The scoring of your account", error: rankingStatus.value.error }
    : planStatus.value.state === "error"
      ? { what: "The list of what to invest in next", error: planStatus.value.error }
      : null,
);
const sourceState = computed(() => (busy.value ? "scoring" : ranking.value ? "live" : "idle"));
// Wuthering Tools+ saved results: a ranking or plan read back from this browser says when it was saved
const savedAt = computed(() => (busy.value ? null : (rankingStatus.value.savedAt ?? planStatus.value.savedAt)));
const savedNote = useSavedNote(() => savedAt.value, SCORE_AGAIN);
const sourceTitle = computed(() => savedNote.value.text ? savedNote.value.title : "");
const partial = computed(() => !busy.value && (!!ranking.value?.incomplete || !!planStatus.value.partial));
const runState = computed(() => (busy.value ? "working" : runError.value ? "failed" : partial.value ? "changed" : ranking.value ? "fresh" : "idle"));
const scoredAt = computed(() => (ranking.value?.computedAt ? Date.parse(ranking.value.computedAt) : null));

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
const goneNote = ref("");
function openFocused(): void {
  const focus = route.query.focus;
  if (typeof focus !== "string" || drawerId.value === focus) return;
  const { open, note } = focusTarget(focus, cards.value.map((c) => c.id));
  goneNote.value = note;
  if (open) return openCharacter(open);
  if (note) closeDrawer(); // said once, and off the address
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
.acc-block {
  margin-top: var(--plus-gap-item);
}
/* one block, one weight: only a row's icon is amber. The rows bring their own frames (a Notice, the conflicts' box): off here */
.acc-look:not(:has(> .acc-look__rows > *)) {
  display: none;
}
.acc-look__rows :deep(> * + *) {
  border-top: 1px solid oklch(var(--bc) / 0.1);
}
.acc-look__rows :deep(:is(.plus-notice, .wt-syncn)) {
  align-items: center;
  margin: 0;
  padding: 0.5rem 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
}
.acc-look__rows :deep(.plus-notice__actions) {
  margin-top: 0.4rem;
}
.acc-look__rows :deep(.plus-notice__icon) {
  align-self: flex-start;
}
@media (min-width: 768px) {
  .acc-look__rows :deep(.plus-notice__icon) {
    align-self: center;
    margin-top: 0;
  }
  .acc-look__rows :deep(.plus-notice__main) {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .acc-look__rows :deep(.plus-notice__line) {
    flex: 1;
  }
  .acc-look__rows :deep(.plus-notice__actions) {
    flex: none;
    margin-top: 0;
  }
}
.acc-gone {
  margin-bottom: var(--plus-gap-item);
}
.acc-section {
  margin-top: var(--plus-gap-section);
}
/* the best team, and beside it (under it on a phone) the next step and the tiles */
.acc-top {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--plus-gap-item);
}
.acc-top__side {
  display: flex;
  flex-direction: column;
  gap: var(--plus-gap-item);
  min-width: 0;
}
.acc-lines {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 26rem), 1fr));
  gap: var(--plus-gap-item);
}
@media (min-width: 1024px) {
  .acc-top {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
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
  scroll-margin-top: 5.5rem;
}
.acc-grid__invest:focus {
  outline: none;
}
.acc-grid__roster {
  display: grid;
  gap: var(--plus-gap-item);
  align-content: start;
  min-width: 0;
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
  .acc .roster__elements .roster__el {
    width: 40px;
    height: 40px;
  }
}
</style>
