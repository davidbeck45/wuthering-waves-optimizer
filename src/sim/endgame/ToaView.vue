<template>
  <Nav cur-page="endgame" :disable-mobile-nav="true"></Nav>
  <div class="toa plus-page plus-page--wide" data-test-toa>
    <PlusPageHeader
      title="Tower of Adversity"
      intro="Hazard Zone clear check: every floor's real HP, level and effects against the teams your account can field, fought by Riley's wuwa_calc at your sequences, weapons and echoes. The kill time gives the crests and a Vigor-legal plan for all 12 stages; sim, perfect execution."
    >
      <template #actions>
      <div v-if="status.entry" class="toa-season rounded-box border border-base-300 bg-base-100 px-3 py-2 shadow-sm w-full sm:w-auto" data-test-toa-season>
        <!-- wraps between its two parts, never inside one: at 360 px / 130 % "Season 42" broke out of its pill -->
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span class="badge badge-primary badge-sm font-semibold shrink-0 whitespace-nowrap" data-test-toa-season-badge>Season {{ status.entry.season }}</span>
          <span v-if="status.current" class="text-sm whitespace-nowrap"
            >resets in <b class="tabular-nums" data-test-toa-countdown>{{ countdown(status.endsAt!, now) }}</b></span
          >
          <span v-else class="text-sm text-warning font-semibold">ended</span>
        </div>
        <label class="flex items-center gap-1.5 mt-1 text-xs opacity-80">
          <span class="whitespace-nowrap">server time,</span>
          <select v-model="prefs.region" class="select select-ghost select-xs h-6 min-h-6 px-1 font-semibold" aria-label="your server region" data-test-toa-region>
            <option v-for="r in SERVER_REGIONS" :key="r.id" :value="r.id">{{ r.label }} (UTC{{ r.offsetHours >= 0 ? "+" : "−" }}{{ Math.abs(r.offsetHours) }})</option>
          </select>
        </label>
        <div class="text-[0.7rem] opacity-60 tabular-nums">{{ dateRange }}</div>
      </div>
      </template>
    </PlusPageHeader>

    <!-- season data older than the game -->
    <div v-if="status.entry && !status.current" role="alert" class="alert max-sm:text-left max-sm:justify-items-start alert-warning mb-4 py-2 text-sm" data-test-toa-stale>
      <span>
        Season data not yet updated for <b>S{{ status.next }}</b>: this build still carries Season {{ status.entry.season }}, shown greyed below.
        The floors, HP and effects change every season.
      </span>
    </div>
    <div v-else-if="!status.entry" role="alert" class="alert max-sm:text-left max-sm:justify-items-start mb-4 text-sm" data-test-toa-no-season>
      <span>No Tower of Adversity season in this build has started yet.</span>
    </div>
    <div v-if="seasonError" role="alert" class="alert max-sm:text-left max-sm:justify-items-start alert-error mb-4 text-sm">{{ seasonError }}</div>
    <!-- the season is here, its HP is not: the HP sheet gets a new season's block some time after the reset -->
    <div v-if="season && status.current && pending.length" role="status" class="alert max-sm:text-left max-sm:justify-items-start alert-warning mb-4 py-2 text-sm" data-test-toa-hp-pending-note>
      <span>
        <b>{{ canTime ? `Floor HP is not published yet for ${pending.length} of Season ${season.season}'s floors` : `Season ${season.season}'s floor HP is not published yet` }}.</b>
        The enemies, effects and crest goals below are this season's. Your teams' kill times, crests and the plan come once the HP is in this page's data.
      </span>
    </div>

    <!-- account / engine state -->
    <EmptyState
      v-if="status.entry && !hasAccount"
      account
      title="Import your account to time your own teams"
      text="Every floor is timed against the teams your own resonators can make: characters with a weapon equipped count as owned, their echoes as their build."
      data-test-toa-empty
    />
    <div v-else-if="check && !running && !check.candidates.length" role="alert" class="alert max-sm:text-left max-sm:justify-items-start mb-4 text-sm flex flex-wrap" data-test-toa-no-team>
      <span class="flex-1 min-w-48"><b>No fieldable team</b>: wuwa_calc has no team of three resonators your account owns ({{ check.scanned }} checked).</span>
      <RouterLink to="/my-rankings" class="btn btn-sm">My roster rankings</RouterLink>
    </div>
    <div v-if="error" role="alert" class="alert max-sm:text-left max-sm:justify-items-start alert-error mb-4 text-sm flex flex-wrap" data-test-toa-error>
      <span class="flex-1 min-w-48">The engine failed: {{ error }}</span>
      <button type="button" class="btn btn-sm" @click="compute()">{{ TRY_AGAIN }}</button>
    </div>
    <div v-if="check && !running && !check.partial && failedCount" role="status" class="alert alert-warning max-sm:text-left max-sm:justify-items-start mb-4 text-sm flex flex-wrap" data-test-toa-failed>
      <span class="flex-1 min-w-48">
        <b>{{ failedCount }} {{ failedCount === 1 ? "team" : "teams" }} could not be timed</b>: wuwa_calc's engine failed on {{ failedCount === 1 ? "it" : "them" }} (on a
        phone, usually memory), so the floors and the plan leave {{ failedCount === 1 ? "it" : "them" }} out. This check is not kept: try again now, or on your next visit.
      </span>
      <button type="button" class="btn btn-sm" data-test-toa-failed-retry @click="compute()">{{ TRY_AGAIN }}</button>
    </div>
    <div v-if="check && !running && !check.partial && stopped.length" role="status" class="alert max-sm:text-left max-sm:justify-items-start mb-4 text-sm grid" data-test-toa-stopped>
      <span>
        <b>{{ stopped.length }} {{ stopped.length === 1 ? "team" : "teams" }} wuwa_calc could not run at your account's state</b>, so the floors and
        the plan leave {{ stopped.length === 1 ? "it" : "them" }} out:
      </span>
      <ul class="list-disc pl-5 text-xs">
        <li v-for="s in stopped" :key="s.teamId">{{ s.message }}</li>
      </ul>
    </div>

    <WorkStatus :busy="running" busy-text="Working out your Tower of Adversity plan" :done-text="cancelled ? 'Tower of Adversity check stopped' : error ? '' : failedCount ? `Tower of Adversity plan finished without ${failedCount} ${failedCount === 1 ? 'team' : 'teams'} it could not time` : 'Tower of Adversity plan finished'" />
    <div v-if="running" class="card bg-base-100 border border-base-300 shadow-sm mb-4" data-test-toa-progress>
      <div class="card-body p-3 gap-1.5">
        <!-- on a phone the step's label takes the line and the count and Cancel wrap under it, right-aligned -->
        <div class="flex max-sm:flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span class="loading loading-spinner loading-xs text-primary"></span>
          <span class="min-w-0 flex-1 max-sm:basis-[calc(100%-1.5rem)] max-sm:break-words sm:truncate" data-test-toa-progress-label>{{ progress?.label ?? "Working" }}</span>
          <span class="tabular-nums opacity-70 shrink-0 max-sm:ml-auto">{{ progress?.done ?? 0 }} / {{ progress?.total ?? 0 }}</span>
          <button type="button" class="btn btn-ghost btn-xs" data-test-toa-cancel @click="stop">Cancel</button>
        </div>
        <progress class="progress progress-primary w-full" :value="progressValue" max="100"></progress>
        <p class="text-xs opacity-65 leading-snug" data-test-toa-progress-note>You can leave this page: the check goes on in the app, and the result is here when you come back.</p>
      </div>
    </div>

    <template v-if="season">
      <!-- tabs + actions -->
      <div class="flex flex-wrap items-center gap-2 mb-3">
        <div role="tablist" class="tabs tabs-boxed w-full sm:w-auto" data-test-toa-tabs>
          <button v-for="t in TABS" :key="t.id" type="button" role="tab" class="tab flex-1 sm:flex-none whitespace-nowrap max-sm:px-2" :class="{ 'tab-active': tab === t.id }" :aria-selected="tab === t.id" :data-test-toa-tab="t.id" @click="tab = t.id">
            {{ t.label }}<!-- with no team the plan is only the low floors assumed clear: 12★ for an account that can field nobody --><span v-if="t.id === 'plan' && plan && check?.candidates.length" class="ml-1.5 tabular-nums opacity-80">{{ plan.crests }}★</span>
          </button>
        </div>
        <div class="flex items-center gap-2 ml-auto max-sm:w-full max-sm:justify-between">
          <span v-if="check && (!running || check.partial)" class="text-xs opacity-60" data-test-toa-summary>{{ check.candidates.length - failedCount - stopped.length }} teams timed<template v-if="failedCount + stopped.length"> · {{ failedCount + stopped.length }} could not be timed</template> · {{ check.scanned }} solved<template v-if="check.partial"> · {{ running ? "your saved teams so far, the rest still solving" : "your saved teams only" }}</template></span>
          <button v-if="hasAccount" type="button" class="btn btn-sm" :disabled="running || !status.current || !canTime" data-test-toa-recompute @click="compute()">
            {{ check ? CHECK_AGAIN : "Check my teams" }}
          </button>
        </div>
      </div>

      <!-- floors -->
      <div v-show="tab === 'floors'" data-test-toa-floors>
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
        <h2 class="toa-h2">Side towers · floor 4</h2>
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
        <details class="toa-low rounded-box border border-base-300 bg-base-100 shadow-sm mb-3" data-test-toa-low>
          <summary class="cursor-pointer px-3 py-2.5 text-sm flex items-center gap-2">
            <span class="font-semibold">Side floors 1–3</span>
            <span class="opacity-70">· any spare team (Lv 70–80)</span>
          </summary>
          <div class="px-3 pb-3 grid gap-2 md:grid-cols-2">
            <div v-for="f in lowFloors" :key="f.id" class="rounded-box bg-base-200/60 px-3 py-2 text-sm leading-snug" :data-test-toa-low-floor="f.id">
              <div class="flex items-baseline gap-2">
                <b>{{ towerName(f) }} {{ f.floor }}</b>
                <span class="text-xs opacity-60 tabular-nums">Lv {{ f.level }} · {{ f.cost }} Vigor · {{ f.goals.map((g) => (g ? `≥${g} s left` : "clear")).join(" / ") }}</span>
              </div>
              <div class="text-xs opacity-80">{{ f.enemies.map((e) => e.name).join(", ") }}</div>
            </div>
          </div>
        </details>
      </div>

      <!-- plan -->
      <div v-if="tab === 'plan'">
        <ToaPlan
          v-if="plan && check && check.candidates.length"
          v-model:use-pace="prefs.usePace"
          :season="season"
          :plan="plan"
          :alternatives="alternatives"
          :misses="misses"
          :candidates="check.candidates"
          :results="check.results"
          :pace-of="prefs.usePace && hasClears ? paceFor : undefined"
          :has-clears="hasClears"
          :vigor="VIGOR_PER_RESONATOR"
        />
        <div v-else class="alert text-sm" data-test-toa-plan-empty>
          <span>{{ planEmptyText({ season: season.season, ended: !status.current, next: status.next, pending: pending.length, running, hasAccount }) }}</span>
        </div>
      </div>

      <!-- calibrate -->
      <div v-if="tab === 'calibrate'">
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
        <div v-else class="alert text-sm"><span>Your teams appear here once they have been checked.</span></div>
      </div>

      <!-- credits -->
      <footer class="mt-6 text-xs opacity-70 leading-relaxed flex flex-col gap-0.5" data-test-toa-credits>
        <span>
          <a v-if="season.credits.hpUrl" :href="season.credits.hpUrl" target="_blank" rel="noopener" class="link">{{ season.credits.hp }}</a
          ><template v-else>{{ season.credits.hp }}</template>.
          Engine, kits and rotations: Riley31415's wuwa_calc. {{ resCredit }}
        </span>
        <span>
          Sim, perfect execution: one target, no dodging, boss phases or invulnerable windows; waves summed as one HP pool. Kill times past
          the end of Riley's run (the opener and 3 loops) are extrapolated at the last loop's DPS. Vigor rules: check in game.
        </span>
        <span>
          Crit luck: each hit of wuwa_calc's run crits on its own at that moment's Crit Rate; the chances come from how the damage dealt by
          each second spreads around the average. Nothing else varies in them.
        </span>
        <span v-if="check">Checked {{ new Date(check.computedAt).toLocaleString() }}.</span>
      </footer>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /endgame: the ToA clear check (src/sim/endgame/README in src/sim/README.md). Floors tab (one card per
// timed floor, the low side floors folded), Plan tab (all 12 stages within Vigor), Calibrate tab (sim vs your clears).
import { computed, ref, watch } from "vue";
import { CHECK_AGAIN, TRY_AGAIN } from "../display/terms";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import WorkStatus from "../display/WorkStatus.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import EmptyState from "../ui/EmptyState.vue";
import { countdown, hpExpected, resSource, SERVER_REGIONS, timedFloors, VIGOR_PER_RESONATOR, type ToaFloor } from "./toaData";
import { planEmptyText } from "./planEmpty";
import { useToa } from "./useToa";
import ToaFloorCard from "./ToaFloorCard.vue";
import ToaPlan from "./ToaPlan.vue";
import ToaCalibrate from "./ToaCalibrate.vue";

useDocumentTitle(
  "Tower of Adversity — Wuthering Waves Calculator & Optimizer",
  "Tower of Adversity clear check: every Hazard Zone floor's HP, level and effects against your own teams — kill time, crests and a Vigor-legal plan for all 12 stages.",
);

const TABS = [
  { id: "floors", label: "Floors" },
  { id: "plan", label: "Plan" },
  { id: "calibrate", label: "Calibrate" },
] as const;
type Tab = (typeof TABS)[number]["id"];
const tab = ref<Tab>("floors");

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
  failedCount,
  stopped,
  running,
  progress,
  error,
  compute,
  cancel,
  ranked,
  plan,
  alternatives,
  misses,
  clears,
  hasClears,
  ownPace,
  paceFor,
  logClear,
  forgetClear,
} = useToa();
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
const dateRange = computed(() => {
  const e = status.value.entry;
  return e ? `${e.start} → ${e.end} ${String(e.resetHour ?? 4).padStart(2, "0")}:00` : "";
});
const progressValue = computed(() => {
  const p = progress.value;
  if (!p) return 0;
  // the solve is most of the work; the floors the rest
  const frac = p.total ? p.done / p.total : 0;
  return Math.round(p.phase === "teams" ? 2 : p.phase === "solve" ? 2 + frac * 78 : 80 + frac * 20);
});
</script>

<style scoped>
/* a tab's label and its "24★" stay on one line: DaisyUI's .tab wraps its children, and with a few px less room
   (360 px with a scrollbar, 130 % text) the stars dropped under "Plan", an 83 px tall tab */
[data-test-toa-tabs] > .tab {
  flex-wrap: nowrap;
}
/* the title stays at the top of its row, where every other page has it: centred against the tall season card it sat
   about 25 px lower at 1440 px, and jumped moving between pages */
.toa :deep(.plus-head__title) {
  align-self: flex-start;
}
/* the season card sits in the header's actions: on a phone it takes the row, so its region picker keeps one line */
@media (max-width: 639.98px) {
  .toa :deep(.plus-head__actions) {
    flex: 1 1 100%;
    min-width: 0;
  }
  .toa-season {
    min-width: 0;
  }
  .toa-season select {
    min-width: 0;
    max-width: 100%;
  }
}
.toa-h2 {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  opacity: 0.65;
  margin: 0 0 0.5rem;
}
.toa-low summary {
  list-style: none;
}
.toa-low summary::-webkit-details-marker {
  display: none;
}
.toa-low summary::after {
  content: "▸";
  margin-left: auto;
  opacity: 0.6;
  transition: transform 0.15s;
}
.toa-low[open] summary::after {
  transform: rotate(90deg);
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
