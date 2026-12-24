<template>
  <Nav cur-page="endgame" :disable-mobile-nav="true"></Nav>
  <div class="toa plus-page plus-page--wide" data-test-toa>
    <PlusPageHeader title="Tower of Adversity" intro="The crests your teams can earn, and which team to send where.">
      <template v-if="hasAccount && season" #actions>
        <RunStatus
          :state="runState"
          verb="Checked"
          busy-verb="Checking"
          :at="check?.computedAt"
          :done="progress?.done"
          :total="progress?.total"
          stop="Stop"
          :stop-attrs="{ 'data-test-toa-cancel': '' }"
          @stop="stop()"
          :again="running ? '' : check ? CHECK_AGAIN : 'Check my teams'"
          :disabled="!status.current || !canTime"
          :again-attrs="{ 'data-test-toa-recompute': '' }"
          @again="compute()" />
      </template>
      <template v-if="status.entry" #below>
        <SeasonCard
          v-model:region="prefs.region"
          mode="Tower of Adversity"
          hooks="toa"
          :name="`Season ${status.entry.season}`"
          :starts-at="status.startsAt"
          :ends-at="status.endsAt"
          :now="now"
          :ended="!status.current"
          :reset-hour="status.entry.resetHour ?? 4" />
      </template>
    </PlusPageHeader>
    <WorkStatus :busy="running" busy-text="Working out your Tower of Adversity plan" :done-text="cancelled ? 'Tower of Adversity check stopped' : error ? '' : failedCount ? `Tower of Adversity plan finished without ${failedCount} ${failedCount === 1 ? 'team' : 'teams'} it could not time` : 'Tower of Adversity plan finished'" />

    <!-- season data older than the game -->
    <Notice v-if="status.entry && !status.current" tone="warn" :title="`Season ${status.next} is not on this page yet.`" data-test-toa-stale>
      Season {{ status.entry.season }} has ended. Its floors stay below, greyed, until S{{ status.next }}'s arrive: enemies, HP and effects change every season.
    </Notice>
    <Notice v-else-if="!status.entry" title="No Tower of Adversity season has started yet." data-test-toa-no-season />
    <Notice v-if="seasonError" tone="error" title="This season's floors could not be read." :summary="seasonError" />
    <!-- the season is here, its HP is not: the HP sheet gets a new season's block some time after the reset -->
    <Notice
      v-if="season && status.current && pending.length"
      tone="warn"
      :title="canTime ? `Floor HP is not published yet for ${pending.length} of Season ${season.season}'s floors.` : `Season ${season.season}'s floor HP is not published yet.`"
      data-test-toa-hp-pending-note
    >
      The enemies, effects and crest goals below are this season's. Kill times, crests and the plan come once the HP is known.
    </Notice>

    <!-- account / engine state -->
    <EmptyState
      v-if="status.entry && !hasAccount"
      account
      title="Set up your resonators to time your own teams"
      text="Every floor is timed against the teams you can make: resonators with a weapon equipped count as owned, their echoes as their build."
      class="toa-new"
      data-test-toa-empty
    />
    <Notice
      v-else-if="check && !running && !check.candidates.length"
      title="No team to field"
      :summary="`None of the ${check.scanned} teams checked has three resonators your account owns.`"
      data-test-toa-no-team
    >
      <template #actions><RouterLink to="/account" class="plus-btn">My account</RouterLink></template>
    </Notice>
    <WorkFailed v-if="error" what="The Tower check" :error="error" data-test-toa-error @again="compute()" />
    <Notice
      v-if="check && !running && !check.partial && failedCount"
      tone="warn"
      :title="`${failedCount} ${failedCount === 1 ? 'team' : 'teams'} could not be timed`"
      data-test-toa-failed
    >
      The floors and the plan leave {{ failedCount === 1 ? "it" : "them" }} out. On a phone this is usually memory. This check is not kept: try again now, or on your next visit.
      <template #actions><button type="button" class="plus-btn" data-test-toa-failed-retry @click="compute()">{{ TRY_AGAIN }}</button></template>
    </Notice>
    <Notice
      v-if="check && !running && !check.partial && stopped.length"
      :title="`${stopped.length} ${stopped.length === 1 ? 'team' : 'teams'} could not be played at your account's state`"
      data-test-toa-stopped
    >
      The floors and the plan leave {{ stopped.length === 1 ? "it" : "them" }} out:
      <ul class="toa-stopped">
        <li v-for="s in stopped" :key="s.teamId">{{ s.message }}</li>
      </ul>
    </Notice>

    <template v-if="season">
      <!-- which part of the page; without an account only the floors have anything to show (newcomer-13) -->
      <div v-if="hasAccount" class="toa-bar">
        <SegControl v-model="shownTab" :options="tabs" label="Show" class="toa-bar__tabs" data-test-toa-tabs />
        <p v-if="check && (!running || check.partial)" class="toa-bar__note" data-test-toa-summary>{{ summary }}</p>
      </div>

      <!-- floors -->
      <div v-show="shownTab === 'floors'" data-test-toa-floors>
        <p v-if="check && check.results.some((r) => r.odds)" class="text-xs opacity-75 leading-snug mb-3 max-w-3xl" data-test-toa-odds-intro>
          <b>Crit luck:</b> each hit crits or not, so a real run kills a little either side of the average time shown.
          “N%” is how many runs in 100 clear the floor or earn that crest (crits only, not enemy actions or your timing).
        </p>
        <h2 class="toa-h2">Hazard Tower</h2>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2 mb-5">
          <ToaFloorCard
            v-for="f in hazardFloors"
            :key="f.id"
            :floor="f"
            tower-name="Hazard Tower"
            :rows="ranked.get(f.id) ?? []"
            :has-account="hasAccount"
            :running="running"
            :stale="!status.current"
            :pace-of="ownPace"
          />
        </div>
        <h2 class="toa-h2">Side towers, floor 4</h2>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2 mb-3">
          <ToaFloorCard
            v-for="f in sideFloors"
            :key="f.id"
            :floor="f"
            :tower-name="towerName(f)"
            :rows="ranked.get(f.id) ?? []"
            :has-account="hasAccount"
            :running="running"
            :stale="!status.current"
            :pace-of="ownPace"
          />
        </div>
        <Fold card title="Side floors 1 to 3" note="any spare team, level 70 to 80" data-test-toa-low>
          <div class="grid gap-2 md:grid-cols-2">
            <div v-for="f in lowFloors" :key="f.id" class="toa-lowfloor" :data-test-toa-low-floor="f.id">
              <p><b>{{ towerName(f) }} {{ f.floor }}</b></p>
              <p class="toa-lowfloor__sub plus-num">Level {{ f.level }} · {{ f.cost }} Vigor · {{ f.goals.map((g) => (g ? `${g}s left` : "clear")).join(" / ") }}</p>
              <p class="toa-lowfloor__sub">{{ f.enemies.map((e) => e.name).join(", ") }}</p>
            </div>
          </div>
        </Fold>
      </div>

      <!-- plan -->
      <div v-if="shownTab === 'plan'">
        <ToaPlan
          v-if="plan && check && check.candidates.length"
          v-model:use-pace="prefs.usePace"
          :season="season"
          :plan="plan"
          :stand-ins="standIns"
          :alternatives="alternatives"
          :misses="misses"
          :candidates="check.candidates"
          :results="check.results"
          :pace-of="prefs.usePace && hasClears ? paceFor : undefined"
          :has-clears="hasClears"
          :vigor="VIGOR_PER_RESONATOR"
        />
        <template v-else>
          <p class="toa-empty" data-test-toa-plan-empty>{{ planEmptyText({ season: season.season, ended: !status.current, next: status.next, pending: pending.length, running }) }}</p>
          <SkelRows v-if="running" :rows="8" avatar height="3.1rem" />
        </template>
      </div>

      <!-- calibrate -->
      <div v-if="shownTab === 'calibrate'">
        <ToaCalibrate
          v-if="check && check.candidates.length"
          v-model:reading="prefs.reading"
          :candidates="check.candidates"
          :results="check.results"
          :floors="timed"
          :plan="plan"
          :featured="featured"
          :clears="clears.clears"
          @log="logClear"
          @forget="forgetClear"
        />
        <p v-else class="toa-empty">Your teams appear here once they have been checked.</p>
      </div>

      <!-- the check at work, under what it has found so far: the header says how far it is and stops it -->
      <ProgressCard
        v-if="running"
        :title="progress?.label ?? 'Starting'"
        :done="progress?.done ?? null"
        :total="progress?.total ?? null"
        :note="PROGRESS_NOTE"
        :title-attrs="{ 'data-test-toa-progress-label': '' }"
        :note-attrs="{ 'data-test-toa-progress-note': '' }"
        class="toa-progress"
        data-test-toa-progress />

      <NextLinks
        class="toa-next"
        :links="[
          { title: 'Matrix plan', to: '/matrix' },
          { title: 'Whimpering Wastes', to: '/wastes' },
          { title: 'Energy check', to: '/energy' },
        ]" />

      <!-- the rules and the credits -->
      <footer class="toa-foot" data-test-toa-credits>
        <p class="toa-foot__credit">
          <a v-if="season.credits.hpUrl" :href="season.credits.hpUrl" target="_blank" rel="noopener" class="plus-link">{{ season.credits.hp }}</a
          ><template v-else>{{ season.credits.hp }}</template>. Fights: Riley31415's wuwa_calc.
        </p>
        <Fold>
          <div class="toa-rules">
            <p>Every team you can field fights every floor's real HP and effects at your sequences, weapons and echoes, with a standard build for anyone who wears none. The time it takes gives the crests; the plan then picks one team per stage so that no resonator spends more than {{ VIGOR_PER_RESONATOR }} Vigor. Your saved teams go first wherever they earn as many crests.</p>
            <p>Vigor per resonator: side floors 1 to 4 cost 1, 2, 3 and 4, Hazard Tower floors 5. Check in game. The low side floors take any spare team and are counted as three crests.</p>
            <p>The fights are played perfectly against one target: no dodging, boss phases or invulnerable windows, and waves are added up as one HP pool. A kill time past the end of the simulated fight (the opener and 3 loops) carries on at the last loop's damage. Real clears take longer; log one under Calibrate to plan at your own pace.</p>
            <p>Crit luck: each hit crits on its own at that moment's Crit Rate, and the chances come from how far a run's damage spreads around the average. Nothing else varies in them.</p>
            <p>Resonators everyone gets (every 4-star and the Rover forms) are counted even if you have not set them up.</p>
            <p>{{ resCredit }}</p>
          </div>
        </Fold>
      </footer>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /endgame: the ToA clear check (src/sim/endgame/README in src/sim/README.md). Plan tab (first since
// batch 31: the crests in reach, all 12 stages within Vigor), Floors tab (one card per timed floor, the low side floors
// folded), Calibrate tab (your own clears against the check's times).
import { computed, ref, watch } from "vue";
import { CHECK_AGAIN, TRY_AGAIN } from "../display/terms";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import WorkStatus from "../display/WorkStatus.vue";
import SeasonCard from "../gameData/SeasonCard.vue";
import Fold from "../ui/Fold.vue";
import NextLinks from "../ui/NextLinks.vue";
import Notice from "../ui/Notice.vue";
import ProgressCard from "../ui/ProgressCard.vue";
import RunStatus, { type RunState } from "../ui/RunStatus.vue";
import SegControl from "../ui/SegControl.vue";
import SkelRows from "../ui/SkelRows.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import EmptyState from "../ui/EmptyState.vue";
import { hpExpected, resSource, timedFloors, VIGOR_PER_RESONATOR, type ToaFloor } from "./toaData";
import { planEmptyText } from "./planEmpty";
import { useToa } from "./useToa";
import ToaFloorCard from "./ToaFloorCard.vue";
import ToaPlan from "./ToaPlan.vue";
import ToaCalibrate from "./ToaCalibrate.vue";

useDocumentTitle(
  "Tower of Adversity — Wuthering Waves Calculator & Optimizer",
  "Tower of Adversity clear check: every Hazard Zone floor's HP, level and effects against your own teams — kill time, crests and a Vigor-legal plan for all 12 stages.",
);

type Tab = "plan" | "floors" | "calibrate";
/** what the player picked; until then the plan where there can be one, else the season's floors */
const picked = ref<Tab | null>(null);
const PROGRESS_NOTE = "You can leave this page: the check goes on while you use the app, and is here when you come back.";

const {
  prefs,
  now,
  status,
  season,
  seasonError,
  hasAccount,
  pending,
  canTime,
  check,
  stale,
  failedCount,
  stopped,
  running,
  progress,
  error,
  compute,
  cancel,
  ranked,
  plan,
  standIns,
  alternatives,
  misses,
  clears,
  hasClears,
  ownPace,
  paceFor,
  logClear,
  forgetClear,
} = useToa();
const shownTab = computed<Tab>({
  get: () => (!hasAccount.value ? "floors" : (picked.value ?? (status.value.current && canTime.value ? "plan" : "floors"))),
  set: (t) => (picked.value = t),
});
const tabs = computed(() => [
  // with no team the plan is only the low floors assumed clear: 12★ for an account that can field nobody
  { value: "plan" as const, label: "Plan", count: plan.value && check.value?.candidates.length ? `${plan.value.crests}★` : undefined, attrs: { "data-test-toa-tab": "plan" } },
  { value: "floors" as const, label: "Floors", attrs: { "data-test-toa-tab": "floors" } },
  { value: "calibrate" as const, label: "Calibrate", attrs: { "data-test-toa-tab": "calibrate" } },
]);
const runState = computed<RunState>(() => (running.value ? "working" : error.value ? "failed" : !check.value ? "idle" : stale.value ? "changed" : "fresh"));
/** "28 teams timed" and what is missing from it */
const summary = computed(() => {
  const c = check.value;
  if (!c) return "";
  const lost = failedCount.value + stopped.value.length;
  const timedTeams = c.candidates.length - lost;
  if (c.partial && running.value) return `${timedTeams} of your saved teams timed so far`;
  return `${timedTeams} ${timedTeams === 1 ? "team" : "teams"} timed${lost ? `, ${lost} could not be` : ""}${c.partial ? ". Your saved teams only." : ""}`;
});
/** Cancel was pressed: the status line says the check stopped, not that the plan finished (it said "finished") */
const cancelled = ref(false);
function stop(): void {
  cancelled.value = true;
  cancel();
}
watch(running, (r) => {
  if (r) cancelled.value = false;
});

const floorsOf = (towerId: string): ToaFloor[] => season.value?.towers.find((t) => t.id === towerId)?.floors ?? [];
const hazardFloors = computed(() => floorsOf("hazard"));
/** the side towers' floors: the 4th gets a card (with its HP, or waiting for it), floors 1–3 the fold */
const sideAll = computed(() => (season.value ? season.value.towers.filter((t) => t.id !== "hazard").flatMap((t) => t.floors) : []));
const sideFloors = computed(() => sideAll.value.filter((f) => !!f.hp || hpExpected(f)));
const lowFloors = computed(() => sideAll.value.filter((f) => !f.hp && !hpExpected(f)));
/** the timed floors, Hazard first (what a clear is usually logged on) */
const timed = computed(() => (season.value ? [...timedFloors(season.value)].sort((a, b) => Number(!a.id.startsWith("hazard")) - Number(!b.id.startsWith("hazard"))) : []));
/** where the RES tables on the cards come from: the game's data per floor (seasons since 43), or the app's own list */
const resCredit = computed(() => {
  const sources = new Set((season.value?.towers ?? []).flatMap((t) => t.floors.map(resSource)));
  if (sources.size === 1 && sources.has("game")) return "Enemy RES: the game's own data for each floor.";
  if (sources.size === 1 && sources.has("app")) return "Enemy RES: this app's enemy list.";
  return "Enemy RES: the game's own data where it gives an enemy's table, else this app's enemy list.";
});
const towerName = (f: ToaFloor): string => season.value?.towers.find((t) => t.floors.includes(f))?.name ?? "";
const featured = computed(() => new Set([...ranked.value.values()].flatMap((rows) => rows.slice(0, 3).map((r) => r.team.id))));
</script>

<style scoped>
.toa-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.9rem;
  margin: 0.75rem 0;
}
.toa-bar__note,
.toa-foot__credit,
.toa-lowfloor__sub {
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.7);
}
.toa-new {
  margin-bottom: var(--plus-gap-section);
}
.toa-empty {
  margin-bottom: 0.75rem;
  max-width: 65ch;
}
.toa-stopped {
  margin-top: 0.25rem;
  padding-left: 1.1rem;
  list-style: disc;
}
.toa-lowfloor {
  min-width: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  background: oklch(var(--bc) / 0.05);
}
.toa-next,
.toa-progress,
.toa-foot {
  margin-top: 1.25rem;
}
.toa-rules {
  display: grid;
  gap: 0.6rem;
  max-width: 70ch;
}
.toa-h2 {
  font-size: var(--plus-fs-section, 1.05rem);
  font-weight: 650;
  margin: 0 0 0.5rem;
}
/* wide screens (from 1536 px): two floors a row left half of a 1920 px screen empty (2026-11-02 desktop
   audit, D14). The page is the wide column (.plus-page--wide) and the floors go four a row: the whole Hazard Tower side by side.
   Beside the docked assistant (shell/askDock.ts) the page is 420 px narrower: four floors at 1536 px were about 250 px
   each and the team names broke mid-word ("Galbre / na"), so there they go four a row only from 1920 px (~340 px each). */
@media (min-width: 1536px) {
  html:not(.wt-ai-docked) [data-test-toa-floors] > .grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (min-width: 1920px) {
  html.wt-ai-docked [data-test-toa-floors] > .grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
