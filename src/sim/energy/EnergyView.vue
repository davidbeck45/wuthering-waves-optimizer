<template>
  <Nav cur-page="energy" :disable-mobile-nav="true"></Nav>
  <!-- one team: the bar every team page wears and its card, open; "All teams" leads back to the check of all of them -->
  <div v-if="alone" class="en-ui plus-page plus-stack plus-stack--block" data-test-energy-page data-test-energy-alone>
    <TeamBar :character-ids="alone.characterIds" :team-id="alone.source === 'saved' ? alone.id : null" :name="alone.source === 'saved' ? alone.name : null" here="energy" :back="{ to: '/energy', label: 'All teams', attrs: { 'data-test-energy-all-teams': '' } }" data-test-energy-bar />
    <WorkFailed v-if="failure" what="The energy check" :error="failure" :again-attrs="{ 'data-test-energy-retry-all': '' }" @again="energy.recheck()" />
    <EnergyTeamCard :key="alone.id" :view="alone" alone :page-failed="!!failure" @retry="energy.measure(alone.characterIds, { force: true, teamId: focusTeam })" />
  </div>
  <div v-else class="en-ui plus-page plus-stack" data-test-energy-page>
    <PlusPageHeader title="Energy check" intro="How much Energy Regen each resonator needs in your teams, and how much their builds have.">
      <template #actions>
        <RunStatus
          v-if="teams.length || energy.playedTeams.value.length"
          :state="runState"
          verb="Checked"
          busy-verb="Checking"
          :again="CHECK_AGAIN"
          :again-attrs="{ 'data-test-energy-recheck': '' }"
          @again="energy.recheck()" />
      </template>
    </PlusPageHeader>

    <WorkStatus :busy="checking" busy-text="Checking your teams' Energy Regen" :done-text="failure ? 'The energy check could not run' : 'Energy Regen check finished'" />
    <WorkStatus :busy="scan.status === 'running'" busy-text="Checking every team your account can field" :done-text="scanDoneText" />

    <div v-if="failure || missingTeam" class="plus-notices">
      <WorkFailed v-if="failure" what="The energy check" :error="failure" :again-attrs="{ 'data-test-energy-retry-all': '' }" @again="energy.recheck()" />
      <Notice v-if="missingTeam" summary="That team is not in this browser's data any more. These are the teams you have." dismissible role="status" data-test-energy-team-gone @dismiss="missingTeam = false" />
    </div>

    <!-- the answer: who is short, who is close -->
    <section v-if="teams.length && !failure" class="plus-stack plus-stack--item" aria-label="Summary">
      <div class="plus-stats" data-test-energy-summary>
        <StatTile label="Teams checked" :value="summary.measured" :unit="`of ${summary.teams}`" :sub="`${summary.resonators} resonators`" :meter="summary.measured < summary.teams ? summary.measured / summary.teams : undefined" />
        <StatTile label="Short on energy" :value="kpiShort.value" :sub="kpiShort.sub" :tone="summary.shortCharacters.length ? 'error' : undefined" data-test-energy-kpi-short />
        <StatTile :label="`Under ${TIGHT_MARGIN}% to spare`" :value="kpiTight.value" :sub="kpiTight.sub" :tone="tightCharacters.length ? 'warn' : undefined" data-test-energy-kpi-tight />
        <StatTile label="Crit Rate past 100%" :value="kpiCrit.value" :sub="kpiCrit.sub" data-test-energy-kpi-crit />
      </div>
      <!-- batch 8 second check: the tiles (and the account's energy tile) count the saved teams only; a played team that is
           short does not show under "Short on energy", so the page says what the tiles are about -->
      <p v-if="played.length" class="plus-section-sub" data-test-energy-kpi-scope>These tiles count your saved teams only. The teams you play have their own checks under "Teams I play".</p>
    </section>

    <!-- empty states: the standard first steps (ui/EmptyState.vue ACCOUNT_WAYS), as on every other empty page (journeys J2) -->
    <div v-if="!setUpCount" data-test-energy-empty>
      <EmptyState
        account
        title="No resonator is set up yet"
        text="This page compares the Energy Regen of each build with what its team needs. Give your resonators a weapon and echoes, or bring your account in." />
    </div>
    <EmptyState
      v-else-if="!teams.length"
      title="No saved team yet"
      text="Each team needs its own amount of Energy Regen. Add a team from Team rankings, or check every team your account can field below and mark the ones you play."
      data-test-energy-no-teams>
      <template #actions>
        <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash() }" class="plus-btn plus-btn--primary">Open Team rankings</RouterLink>
        <RouterLink to="/teams" class="plus-btn">Open Teams</RouterLink>
      </template>
    </EmptyState>

    <!-- your teams -->
    <section v-if="teams.length" class="plus-stack plus-stack--item" aria-labelledby="en-teams">
      <SectionHead id="en-teams" title="Your teams" :count="teams.length" sub="The one with most to fix first. DPS is wuwa_calc's, on your echoes.">
        <template v-if="teamOptions.length > 1" #actions>
          <SegControl v-model="teamFilter" label="Which of your teams" :options="teamOptions" />
        </template>
      </SectionHead>
      <!-- a visit whose measurements are kept draws the list once, in its order (perf-10: the cards changed places) -->
      <SkelRows v-if="!settled && !order.length && opening" :rows="Math.min(teams.length, 4)" height="16rem" />
      <div v-else class="en-grid">
        <EnergyTeamCard v-for="(t, i) in shownTeams" :key="t.id" :view="t" :expanded="i < OPEN_FIRST" :page-failed="!!failure" @retry="energy.measure(t.characterIds, { force: true, teamId: t.id })" />
      </div>
      <button v-if="filteredTeams.length > TEAM_LIMIT" type="button" class="plus-btn self-start" data-test-energy-teams-more @click="showAllTeams = !showAllTeams">
        {{ showAllTeams ? `Show the first ${TEAM_LIMIT}` : `Show all ${filteredTeams.length} teams` }}
      </button>
    </section>

    <!-- per resonator: the floor substat weights respect -->
    <section v-if="floorRows.length" aria-labelledby="en-chars">
      <SectionHead id="en-chars" title="What each resonator needs" sub="The highest need among your saved teams and the teams you play. Substat weights count Energy Regen up to it, and nothing past it." />
      <div class="plus-table-wrap" :class="{ 'en-floors-wrap--first': !allFloors }">
        <table class="table table--cards en-floors" data-test-energy-floors>
          <thead>
            <tr>
              <th scope="col">Resonator</th>
              <th scope="col" class="text-right">Needs</th>
              <th scope="col" class="text-right">Has</th>
              <th scope="col">Status</th>
              <th scope="col">Set by</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in floorRows" :key="r.id" :data-test-energy-floor="r.id">
              <td class="cell--who">
                <div class="flex items-center gap-2 min-w-0">
                  <img class="en-face" :src="characterPortraitUrl(r.id)" alt="" loading="lazy" />
                  <span class="font-semibold truncate">{{ shortName(r.id) }}</span>
                </div>
              </td>
              <td class="text-right tabular-nums font-semibold cell--need" data-label="Needs">{{ needText(r.floor.need) }}</td>
              <td class="text-right tabular-nums cell--have" data-label="Has">{{ haveText(r.check.have) }}</td>
              <td class="cell--status">
                <EnergyChip :check="r.check" :character-id="r.id" :clickable="Boolean(r.view?.checks)" @open="r.view && (sheet = { view: r.view, id: r.id })" />
              </td>
              <td class="cell--team" :title="r.floor.setBy === 'kit' ? 'wuwa_calc keeps this kit at a minimum Energy Regen in every team: it turns Energy Regen into buffs' : r.floor.team.name">
                <!-- a kit floor is the same in every team: no team "sets" it -->
                <span v-if="r.floor.setBy === 'kit'" class="en-floors__team">the kit's own minimum</span>
                <span v-else class="en-floors__team">
                  <TeamFaces :ids="r.mates" :size="22" :dots="false" aria-hidden="true" />
                  <span class="truncate">with {{ r.mates.map(shortName).join(" + ") }}</span>
                </span>
                <span class="en-floors__why">
                  {{ r.floor.setBy === "kit" ? "Energy Regen turns into buffs" : r.floor.team.source === "played" ? "a team you play" : "a saved team" }}<template v-if="r.floor.all.length > 1">, highest of {{ r.floor.all.length }} teams<template v-if="r.floor.setBy !== 'kit'"> ({{ rangeText(r.floor.all) }})</template></template>
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <button v-if="floorRows.length > PHONE_FLOORS" type="button" class="plus-btn en-floors__more" :aria-expanded="allFloors" data-test-energy-floors-more @click="allFloors = !allFloors">
        {{ allFloors ? `Show the first ${PHONE_FLOORS}` : `Show all ${floorRows.length} resonators` }}
      </button>
    </section>

    <!-- batch 8: the teams the player marked "I play this team" (energyPlay.ts); they count for the needs as a saved team does -->
    <section v-if="setUpCount" class="plus-stack plus-stack--item" aria-labelledby="en-play" data-test-energy-play>
      <SectionHead id="en-play" title="Teams I play" :count="played.length || null">
        <span data-test-energy-play-lead>The app reads each member's Energy Regen need from the teams you save and the ones you mark here.</span>
      </SectionHead>
      <p v-if="!played.length" class="plus-section-sub" data-test-energy-play-empty>None marked yet. Press "I play this team" on a team under "Other teams you can field".</p>
      <Notice v-if="playRefused" tone="warn" title="This browser would not keep the list, so it holds for this visit only." role="status" data-test-energy-play-refused />
      <ul v-if="played.length" class="en-list" data-test-energy-play-list>
        <li v-for="t in played" :key="t.key" class="en-list__row" :data-test-energy-play-team="t.key">
          <div class="en-list__team">
            <TeamFaces :ids="t.characterIds" :size="32" />
            <div class="min-w-0">
              <div class="en-list__name" :title="t.name">{{ teamTitle(t.name, t.characterIds) }}</div>
              <div class="en-list__meta">
                <template v-if="t.only"><span data-test-energy-play-only>Counts for {{ t.only.map(shortName).join(" and ") }} only</span> · </template>
                <template v-if="t.energy"><span class="tabular-nums">{{ intText(t.energy.total) }}</span> DPS in wuwa_calc {{ echoBasisText(t.energy.members) }}</template>
                <template v-else-if="t.state?.status === 'loading' || !t.state">Checking…</template>
                <template v-else-if="t.state?.status === 'error'">Could not be checked</template>
                <template v-else>Not a team wuwa_calc knows, so it has no need to read</template>
              </div>
            </div>
          </div>
          <div class="en-list__chips">
            <template v-for="c in t.checks ?? []" :key="c.characterId">
              <EnergyChip v-if="!t.only || t.only.includes(c.characterId)" :check="c" :label="shortName(c.characterId)" :character-id="c.characterId" compact clickable @open="sheet = { view: t, id: c.characterId }" />
              <span v-else class="text-xs opacity-80" data-test-energy-play-not-counted>{{ shortName(c.characterId) }}: not counted</span>
            </template>
            <button
              v-if="t.only"
              type="button"
              class="plus-btn"
              :aria-label="`Count ${teamTitle(t.name, t.characterIds)} for the whole team`"
              data-test-energy-play-whole
              @click="playRefused = !energy.markPlayed(t.characterIds)"
            >
              Whole team
            </button>
            <button type="button" class="plus-btn plus-btn--ghost" :aria-label="`Remove ${teamTitle(t.name, t.characterIds)} from the teams I play`" data-test-energy-play-remove @click="playRefused = !energy.unmarkPlayed(t.characterIds)">Remove</button>
          </div>
        </li>
      </ul>
    </section>

    <!-- every team the account can field (opt-in) -->
    <section v-if="setUpCount" class="plus-stack plus-stack--item" aria-labelledby="en-scan">
      <SectionHead id="en-scan" title="Other teams you can field" :count="checked.length || null">
        <template v-if="checked.length" #default>
          <span data-test-energy-checked-legend>Each figure is what the build <b>has</b>, then what this team <b>needs</b>. "I play this team" counts its needs as a saved team's: a resonator's need is the most that any team you save or play asks of them.</span>
        </template>
        <template v-if="checked.length" #actions>
          <SegControl v-model="filter" label="Which teams" :options="otherOptions" />
          <button v-if="scan.status !== 'running'" type="button" class="plus-btn" data-test-energy-rescan @click="energy.scanAll()">Check for more</button>
        </template>
      </SectionHead>

      <ProgressCard
        v-if="scan.status === 'running'"
        title="Checking every team your account can field"
        :done="scan.done"
        :total="scan.total"
        note="You can keep using this page."
        stop="Stop"
        :stop-attrs="{ 'data-test-energy-scan-cancel': '' }"
        data-test-energy-scan-progress
        @stop="energy.cancelScan()" />
      <div v-else-if="!checked.length" class="plus-card en-scan" data-test-energy-scan-cta>
        <p class="en-scan__text">
          Check every team in wuwa_calc's list that your account can field. It is often a hundred or more and takes a few seconds; you can
          keep using this page meanwhile.
        </p>
        <button type="button" class="plus-btn" data-test-energy-scan @click="energy.scanAll()">Check every team I can field</button>
        <p v-if="scan.status === 'error'" class="plus-section-sub text-error">The check could not run. Try again.</p>
        <p v-else-if="scan.status === 'cancelled'" class="plus-section-sub">Stopped. Nothing was kept.</p>
        <p v-else-if="scan.status === 'done' && scan.message" class="plus-section-sub text-warning">{{ scan.message }}</p>
        <p v-else-if="scan.status === 'done'" class="plus-section-sub" data-test-energy-scan-none>Your saved teams are the only teams in wuwa_calc's list that your account can field.</p>
      </div>

      <template v-if="checked.length">
        <p v-if="scan.status === 'done' && scan.message" class="plus-section-sub text-warning">{{ scan.message }}</p>
        <ul class="en-list" data-test-energy-checked>
          <li v-for="t in shownChecked" :key="t.id" class="en-list__row" :data-test-energy-checked-team="t.key">
            <div class="en-list__team">
              <TeamFaces :ids="t.characterIds" :size="32" />
              <div class="min-w-0">
                <div class="en-list__name" :title="t.name">{{ teamTitle(t.name, t.characterIds) }}</div>
                <div class="en-list__meta"><span class="tabular-nums">{{ intText(t.energy?.total) }}</span> DPS in wuwa_calc {{ echoBasisText(t.energy?.members) }}</div>
              </div>
            </div>
            <div class="en-list__chips">
              <EnergyChip v-for="c in t.checks ?? []" :key="c.characterId" :check="c" :label="shortName(c.characterId)" :character-id="c.characterId" compact clickable @open="sheet = { view: t, id: c.characterId }" />
              <button
                type="button"
                class="plus-btn en-play__toggle"
                :aria-pressed="energy.isPlayedWhole(t.characterIds)"
                data-test-energy-play-toggle
                @click="togglePlayed(t.characterIds)"
              >
                {{ energy.isPlayedWhole(t.characterIds) ? "✓ I play this team" : "I play this team" }}
              </button>
              <p v-if="!energy.isPlayedWhole(t.characterIds) && raisedBy(t).length" class="w-full text-xs" data-test-energy-play-raises>{{ raisesText(raisedBy(t)) }}</p>
            </div>
          </li>
        </ul>
        <button v-if="filtered.length > LIMIT" type="button" class="plus-btn self-start" data-test-energy-checked-more @click="showAll = !showAll">
          {{ showAll ? `Show the first ${LIMIT}` : `Show all ${filtered.length}` }}
        </button>
      </template>
    </section>

    <NextLinks v-if="setUpCount" :links="NEXT" />

    <Fold title="How to read these numbers" card data-test-energy-help>
      <ul class="en-help">
        <li><b>Needs</b>: the constant Energy Regen at which every Liberation in this team's rotation is paid on time, or the kit's own minimum where that is higher (Shorekeeper, Mornye). The same resonator can need 110% in one team and 135% in another.</li>
        <li><b>Has</b>: the Energy Regen of the build the team runs: weapon, echoes, sets and permanent bonuses. Buffs that only hold during the fight (an inherent "while in a Stellarealm", a teammate's Outro) are already inside the need, so they are not added here. An always-on inherent this app keeps as a switch (Mornye's +10%) is counted, as wuwa_calc counts it, so Has can read higher than this app's build card and Build history.</li>
        <li><b>Short, close, OK</b>: below the need; less than {{ TIGHT_MARGIN }}% above it; more than that. Rolls are the Energy Regen substat rolls of {{ pctText(erRoll()) }} (the median tier) that close the gap.</li>
        <li><b>Where the energy comes from</b>: the resonator's own hits and the share each teammate's hits pass on, before Energy Regen, scaled by the amount that pays one Liberation exactly; flat gains, which Energy Regen does not raise; and what Energy Regen buffs added on their own hits.</li>
        <li><b>Crit Rate past 100%</b>: the share of a resonator's damage that already lands at 100% Crit Rate or more, so more Crit Rate does nothing there. Often it is a kit's own guaranteed crit.</li>
        <li><b>In scores</b>: substat weights on My roster rankings treat Energy Regen as a floor. Below the need, a roll is worth the share of the gap it closes (damage × (1 − gap)); at or above it, nothing.</li>
        <li>The need belongs to that rotation: played differently, a team needs a different amount. The rotation starts from each kit's own steady state, not from a full bar. A team that is not in wuwa_calc's list is not checked, and no formula stands in for the simulation.</li>
        <li data-test-energy-why><b>Why My account reads a different DPS</b>: {{ WHY_ENGINES_DIFFER }}</li>
        <li>Energy model, rotations and runs: <a href="https://github.com/Riley31415/wuwa_calc" target="_blank" rel="noopener" class="plus-link">Riley31415's wuwa_calc</a> (ISC), run at your account.</li>
      </ul>
    </Fold>

    <EnergySheet v-if="sheet" :view="sheet.view" :character-id="sheet.id" @close="sheet = null" />
  </div>
</template>

<script lang="ts">
/** the last order of the saved teams in this tab: a return to the page opens in it */
let keptOrder: string[] = [];
</script>

<script setup lang="ts">
// Wuthering Tools+ — /energy: the energy check for every saved team (src/sim/energy/). Measures on open (kept in
// localStorage per account and engine commit, so a revisit is instant), the per-character ER floor, and an opt-in scan
// of every composition the account can field.
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from "vue";
import { CHECK_AGAIN } from "../display/terms";
import { useRoute, useRouter } from "vue-router";
import { storeToRefs } from "pinia";
import Nav from "../../components/navigation/Nav.vue";
import EmptyState from "../ui/EmptyState.vue";
import Fold from "../ui/Fold.vue";
import NextLinks, { type NextLink } from "../ui/NextLinks.vue";
import Notice from "../ui/Notice.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import ProgressCard from "../ui/ProgressCard.vue";
import RunStatus, { type RunState } from "../ui/RunStatus.vue";
import SectionHead from "../ui/SectionHead.vue";
import SegControl from "../ui/SegControl.vue";
import StatTile from "../ui/StatTile.vue";
import SkelRows from "../ui/SkelRows.vue";
import TeamFaces from "../ui/TeamFaces.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { allCharactersList, characterPortraitUrl } from "../../characters/characters";
import { rankingsMineHash } from "../account/accountState";
import { useCharacterStore } from "../../stores/character";
import EnergyChip from "./EnergyChip.vue";
import EnergySheet from "./EnergySheet.vue";
import EnergyTeamCard from "./EnergyTeamCard.vue";
import { echoBasisText } from "./echoBasis";
import { haveText, intText, kpiReading, needText, pctText } from "./energyFormat";
import { needsRaisedBy, type RaisedNeed } from "../echoLab/EchoLabTransducersNeedsPick";
import { characterShortName } from "../display/names";
import { rileyNameOf } from "../rankings/rileyNames";
import { teamTitle } from "../display/teamName";
import { WHY_ENGINES_DIFFER } from "../display/numberBasis";
import WorkStatus from "../display/WorkStatus.vue";
import { checkOf, erRoll, OVERCAP_FLAG, overcapWeight, showNeed, TIGHT_MARGIN } from "./energyNeed";
import { useEnergyNeeds, type TeamView } from "./useEnergyNeeds";
import TeamBar from "../teamLinks/TeamBar.vue";
import { savedTeamFor } from "../teamLinks/teamRef";
import "../phone-tables.css";
import "./energy.css";

useDocumentTitle(
  "Energy check — Wuthering Waves Calculator & Optimizer",
  "How much Energy Regen each member of your Wuthering Waves teams needs, measured in wuwa_calc at your account, against the ER their builds have.",
);

const energy = useEnergyNeeds();
onMounted(() => energy.activate());
onBeforeUnmount(() => energy.release());

const characterStore = useCharacterStore();
const { characters } = storeToRefs(characterStore) as unknown as { characters: { value: Record<string, { weapon?: string }> } };
const setUpCount = computed(() => Object.values(characters.value ?? {}).filter((c) => c?.weapon).length);

const teams = computed(() => energy.savedTeams.value);
/** work on a team, not the builds being read: an account with no team said "check finished" to a screen reader */
const checking = computed(() => energy.busy.value && (teams.value.length > 0 || energy.playedTeams.value.length > 0));
/** no team could be measured because the work itself failed: the first message, said once for the page (states-10) */
const failure = computed<string | null>(() => {
  if (energy.busy.value || teams.value.some((t) => t.state?.status === "ok")) return null;
  const failed = teams.value.map((t) => t.state).find((x) => x?.status === "error");
  return failed ? ((failed as { message?: string }).message || "unknown") : null;
});
const runState = computed<RunState>(() => (!teams.value.length && !energy.playedTeams.value.length ? "idle" : energy.busy.value ? "working" : failure.value ? "failed" : "fresh"));

const NEXT: NextLink[] = [
  { title: "Build my team", text: "The best echoes you own for three resonators, each at the Energy Regen needed", to: "/build-team" },
  { title: "Rotation cue cards", text: "What to press, in order, for one of your teams", to: "/rotation" },
  { title: "My roster rankings", text: "Where every resonator stands on your account", to: "/my-rankings" },
];

// ---- your teams: worst first (someone short, then tight, then paid; not measured last). The order is taken once the
// saved teams are measured and kept while a re-check runs, so cards don't jump about as results come in.
const TEAM_LIMIT = 8;
/** the cards open at first: the one with most to fix, two beside each other on a desktop */
const OPEN_FIRST = typeof window !== "undefined" && window.matchMedia?.("(min-width: 1200px)").matches ? 2 : 1;
type TeamFilter = "all" | "short" | "tight" | "unmeasured";
const TEAM_FILTERS: Array<{ id: TeamFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "short", label: "Someone short" },
  { id: "tight", label: "Close" },
  { id: "unmeasured", label: "Not measured" },
];
const teamFilter = ref<TeamFilter>("all");
const showAllTeams = ref(false);
const rankOf = (t: TeamView): number => {
  if (t.checks) return t.checks.some((c) => c.status === "short") ? 0 : t.checks.some((c) => c.status === "tight") ? 1 : 2;
  return t.state?.status === "notMeasured" || t.state?.status === "error" ? 4 : 3;
};
const deficitOf = (t: TeamView): number => (t.checks ?? []).reduce((n, c) => n + c.short, 0);
const settled = computed(() => energy.havesReady.value && teams.value.every((t) => t.state && t.state.status !== "loading" && (t.state.status !== "ok" || t.checks)));
const order = ref<string[]>(keptOrder);
/** the first moments of a visit: kept measurements are read back in this time, a new check may take longer */
const opening = ref(true);
const openingTimer = setTimeout(() => (opening.value = false), 8000);
onBeforeUnmount(() => clearTimeout(openingTimer));
watchEffect(() => {
  if (!settled.value) return;
  order.value = [...teams.value].sort((a, b) => rankOf(a) - rankOf(b) || deficitOf(b) - deficitOf(a)).map((t) => t.id);
  keptOrder = order.value;
});
// one team alone: ?team=<saved team id>, or ?members=A,B,C for three nobody saved (and for a saved team's three, which
// open that team). Read from the route, not once: the palette run from /energy itself only changes the query.
const route = useRoute();
const queryOf = (key: string): string | null => (typeof route.query[key] === "string" && route.query[key] ? (route.query[key] as string) : null);
const asked = computed(() => {
  const ids = (queryOf("members") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return ids.length === 3 && new Set(ids).size === 3 && ids.every((id) => allCharactersList.some((c) => c.key === id)) ? ids : null;
});
const focusTeam = computed(() => queryOf("team") ?? (asked.value ? (savedTeamFor(teams.value, asked.value)?.id ?? null) : null));
const alone = computed<TeamView | null>(() => teams.value.find((t) => t.id === focusTeam.value) ?? (asked.value && !queryOf("team") ? energy.viewOf(asked.value) : null));
watch(asked, (ids) => ids && !focusTeam.value && void energy.measure(ids), { immediate: true });
/** the address named a team that is not saved here (any more): said once, and the address drops it (states-13) */
const missingTeam = ref(false);
const router = useRouter();
watch(
  focusTeam,
  (id) => {
    if (!id || teams.value.some((t) => t.id === id)) return;
    missingTeam.value = true;
    const query = { ...route.query };
    delete query.team;
    void router.replace({ query, hash: route.hash });
  },
  { immediate: true },
);
const orderedTeams = computed(() => {
  const at = new Map(order.value.map((id, i) => [id, i]));
  return [...teams.value].sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9));
});
const teamMatches = (t: TeamView, f: TeamFilter): boolean => {
  if (f === "all") return true;
  if (f === "unmeasured") return t.state?.status === "notMeasured" || t.state?.status === "error";
  return (t.checks ?? []).some((c) => c.status === f);
};
const teamCount = (f: TeamFilter): number => teams.value.filter((t) => teamMatches(t, f)).length;
/** the switch over the cards: only the states some team is in, and none at all over a handful of cards */
const teamOptions = computed(() =>
  teams.value.length <= 3
    ? []
    : TEAM_FILTERS.filter((f) => f.id === "all" || f.id === teamFilter.value || teamCount(f.id) > 0).map((f) => ({
        value: f.id,
        label: f.label,
        count: teamCount(f.id),
        attrs: { "data-test-energy-team-filter": f.id },
      })),
);
const filteredTeams = computed(() => orderedTeams.value.filter((t) => teamMatches(t, teamFilter.value)));
const shownTeams = computed(() => (showAllTeams.value ? filteredTeams.value : filteredTeams.value.slice(0, TEAM_LIMIT)));
const summary = computed(() => energy.summary.value);
/** characters tight in some saved team and short in none (the "Short on ER" tile has those) */
const tightCharacters = computed(() => {
  const seen = new Set(summary.value.shortCharacters.map(rileyNameOf)); // each once, a Rover under both forms too
  const tight: string[] = [];
  for (const t of teams.value) {
    for (const c of t.checks ?? []) if (c.status === "tight" && !seen.has(rileyNameOf(c.characterId))) (seen.add(rileyNameOf(c.characterId)), tight.push(c.characterId));
  }
  return tight.sort();
});
const kpiShort = computed(() => kpiReading(summary.value.shortCharacters, "every Liberation paid", summary.value, energy.busy.value, shortName));
const kpiTight = computed(() => kpiReading(tightCharacters.value, "nobody one bad loop from late", summary.value, energy.busy.value, shortName));
const kpiCrit = computed(() => kpiReading(summary.value.overcapCharacters, "no damage wasted on crit", summary.value, energy.busy.value, shortName));
const scan = energy.scan;
const scanDoneText = computed(() => (scan.status === "cancelled" ? "Stopped checking teams" : scan.status === "error" ? "The check of every team failed" : "Every team is checked"));
const sheet = ref<{ view: TeamView; id: string } | null>(null);

const FLOOR_RANK: Record<string, number> = { short: 0, tight: 1, ok: 2, noGate: 3, unknown: 4 };
/** one name per character on the page ("Xuanling", "Aero Rover"): display/names.ts, as the other plus pages */
const shortName = (id: string): string => characterShortName(id);
/** on a phone the list is one card per resonator: the ones with most to fix, then a press (a desktop shows the table) */
const PHONE_FLOORS = 5;
const allFloors = ref(false);
const floorRows = computed(() =>
  [...energy.floors.value.values()]
    .map((floor) => {
      const view = teams.value.find((t) => t.id === floor.team.id) ?? energy.playedTeams.value.find((t) => t.id === floor.team.id) ?? null;
      // the floor's team may run another build than the active one: its own check carries that build's ER
      const check = view?.checks?.find((c) => c.characterId === floor.characterId) ?? checkOf(floor.need, energy.haves[floor.characterId] ?? null);
      return { id: floor.characterId, floor, view, check, mates: floor.team.characterIds.filter((id) => id !== floor.characterId) };
    })
    .sort((a, b) => FLOOR_RANK[a.check.status] - FLOOR_RANK[b.check.status] || b.floor.need - a.floor.need),
);
const rangeText = (all: Array<{ need: number | null }>): string => {
  const needs = all.map((a) => a.need).filter((n): n is number => n != null);
  if (!needs.length) return "";
  const lo = showNeed(Math.min(...needs));
  const hi = showNeed(Math.max(...needs));
  return lo === hi ? `${lo.toFixed(1)}%` : `${lo.toFixed(0)}–${hi.toFixed(0)}%`;
};

// ---- other teams
const LIMIT = 8;
type Filter = "all" | "short" | "crit";
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "short", label: "Someone short" },
  { id: "crit", label: "Crit past 100%" },
];
const filter = ref<Filter>("all");
const showAll = ref(false);
const checked = computed(() => energy.checkedTeams.value);
const matches = (t: TeamView, f: Filter): boolean =>
  f === "all" || (f === "short" ? (t.checks ?? []).some((c) => c.status === "short") : (t.checks ?? []).some((c) => overcapWeight(c.member) >= OVERCAP_FLAG));
const filterCount = (f: Filter): number => checked.value.filter((t) => matches(t, f)).length;
const otherOptions = computed(() => FILTERS.map((f) => ({ value: f.id, label: f.label, count: filterCount(f.id), attrs: { "data-test-energy-filter": f.id } })));
const filtered = computed(() => checked.value.filter((t) => matches(t, filter.value)));
const shownChecked = computed(() => (showAll.value ? filtered.value : filtered.value.slice(0, LIMIT)));
// ---- teams I play (batch 8): they count for the needs as a saved team does
const played = computed(() => energy.playedTeams.value);
/** the browser would not keep the list (a full or blocked storage): it holds for this visit only, and the page says so */
const playRefused = ref(false);
/** "I play this team" here is a whole-team mark: pressed when the team counts for every member. A team marked for some
 *  members (on the Transducers tab) is widened to the whole team; a second press takes the entry off */
function togglePlayed(ids: string[]): void {
  playRefused.value = !(energy.isPlayedWhole(ids) ? energy.unmarkPlayed(ids) : energy.markPlayed(ids));
}
/** whose Energy Regen need a whole-team mark of this team would raise, from what to what: a resonator's need is the most
 *  any saved or played team asks of them, so a whole team speaks for every member */
const floorOf = (id: string): number | null => energy.floorFor(id)?.need ?? null;
const raisedBy = (t: TeamView): RaisedNeed[] => needsRaisedBy([{ team: t }], floorOf);
const raisesText = (list: readonly RaisedNeed[]): string =>
  `Marking it raises the Energy Regen need of ${list
    .map((x) => `${shortName(x.id)} from ${x.from == null ? "none" : needText(x.from)} to ${needText(x.to)}`)
    .join(", ")}.`;
</script>

<style scoped>
.en-play__toggle[aria-pressed="true"] {
  border-color: oklch(var(--p) / 0.6);
  background: oklch(var(--p) / 0.14);
}
/* the names arrive after the count: their room is there from the start (perf-10) */
@media (max-width: 767px) {
  [data-test-energy-summary] :deep(.plus-stat__sub) {
    min-height: 2.8em;
  }
}
.en-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 34rem), 1fr));
  align-items: start;
  gap: var(--plus-gap-block);
}
.en-face {
  width: 1.9rem;
  height: 1.9rem;
  border-radius: 9999px;
  object-fit: cover;
  background: oklch(var(--b3));
  flex: none;
}
.en-floors__team {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  max-width: 26rem;
  min-width: 0;
  font-weight: 500;
}
.en-floors__why {
  display: block;
  margin-top: 0.1rem;
  font-size: var(--plus-fs-micro);
  color: var(--en-ink-3);
}
.en-scan {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--plus-gap-item);
}
.en-scan__text {
  max-width: 75ch;
  font-size: var(--plus-fs-body);
  line-height: 1.5;
}
.en-list {
  border: 1px solid oklch(var(--bc) / 0.1);
  border-radius: var(--plus-r-card);
  overflow: hidden;
}
.en-list__row {
  display: grid;
  grid-template-columns: minmax(14rem, 1fr) auto;
  align-items: center;
  gap: 0.5rem 1rem;
  padding: 0.6rem 1rem;
}
.en-list__row + .en-list__row {
  border-top: 1px solid oklch(var(--bc) / 0.07);
}
.en-list__team {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}
.en-list__name {
  font-size: var(--plus-fs-body);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.en-list__meta {
  font-size: var(--plus-fs-micro);
  color: var(--en-ink-3);
}
.en-list__chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.35rem;
}
.en-help {
  display: grid;
  gap: 0.45rem;
  padding-left: 1.1rem;
  list-style: disc;
}
@media (min-width: 768px) {
  .plus-btn.en-floors__more {
    display: none;
  }
  /* the Needs and Has columns carry the numbers on a desktop: the chip keeps the verdict ("short 4.4% · 1 roll") */
  .en-floors :deep(.en-chip__nums) {
    display: none;
  }
}
@media (max-width: 767px) {
  .en-floors-wrap--first tbody tr:nth-child(n + 6) {
    display: none;
  }
  .en-floors__more {
    margin-top: 0.6rem;
  }
  .en-list__row {
    grid-template-columns: minmax(0, 1fr);
  }
  .en-list__chips {
    justify-content: flex-start;
  }
  /* name · need on the first line; the chip (have / need, the verdict) under it; the team that sets it last — the
     "Has" column is the chip's first number, so it stays off the card */
  .en-floors.table--cards .cell--who { order: 0; flex: 1 1 0; min-width: 0; }
  .en-floors.table--cards .cell--need { order: 0; margin-left: auto; }
  .en-floors.table--cards .cell--have { display: none; }
  .en-floors.table--cards .cell--status { order: 1; flex-basis: 100%; margin-top: 0.3rem; }
  .en-floors.table--cards .cell--team { order: 2; flex-basis: 100%; min-width: 0; margin-top: 0.3rem; }
}
</style>
