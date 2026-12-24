<template>
  <Nav cur-page="wastes" :disable-mobile-nav="true"></Nav>
  <div class="wastes plus-page plus-page--wide" data-test-wastes>
    <PlusPageHeader title="Whimpering Wastes" intro="This season's stages, the scores to reach, and which of your teams suit each half.">
      <template #below>
        <SeasonCard
          v-model:region="serverId"
          mode="Whimpering Wastes"
          hooks="wastes"
          :name="clock.current ? clock.current.name || `Season ${clock.current.id}` : undefined"
          :starts-at="clock.startsAt"
          :ends-at="clock.endsAt"
          :now="now"
          :waiting="listPending"
          :note="clock.fromAnchor ? 'from the reset schedule' : undefined" />
      </template>
    </PlusPageHeader>

    <!-- the feed could not be read: one quiet line, the page still says what it can -->
    <Notice v-if="error && !season" tone="warn" title="The game's data could not be read" :summary="error" data-test-wastes-down>
      <template #actions>
        <button type="button" class="plus-btn" :disabled="loading" data-test-wastes-retry @click="retry">{{ loading ? "Trying…" : TRY_AGAIN }}</button>
      </template>
    </Notice>
    <p v-else-if="error && season" class="text-xs opacity-80 mb-3 flex flex-wrap items-center gap-x-2" data-test-wastes-asof>
      <span>Shown as of {{ fmtAgo(detail.held.value.fetchedAt, now) }}: the game's data could not be read just now.</span>
      <button type="button" class="plus-link min-h-11" :disabled="loading" data-test-wastes-retry @click="retry">{{ loading ? "Trying…" : TRY_AGAIN }}</button>
    </p>

    <p v-if="!season && !listPending && !seasonPending" class="text-sm opacity-90 mb-4 max-w-prose" data-test-wastes-about>
      The Whimpering Wastes is one of the game's recurring endgame modes: a new season every 28 days, with its own stages, enemies and tokens.
      <template v-if="clock.endsAt && !clock.current"> The next reset is in {{ inTime(clock.endsAt, now) }}.</template>
    </p>

    <!-- between two seasons, or past the last season the game's data lists -->
    <Notice v-if="list.data.value && !clock.current" tone="info" title="No season is running on your server now" data-test-wastes-between>
      <template v-if="clock.next">{{ clock.next.name || `Season ${clock.next.id}` }} begins in {{ inTime(clock.nextAt!, now) }}.</template>
      <template v-else>The game's data lists no season after the last one; this page shows a season once it has begun.</template>
    </Notice>

    <!-- loading: the room the stages will take, so nothing jumps when they land -->
    <div v-if="listPending || seasonPending" class="wastes-room" aria-busy="true" data-test-wastes-loading>
      <p class="text-sm opacity-70">Reading this season from the game's data…</p>
    </div>

    <template v-if="season">
      <!-- only with a break between the two: else the season card's "13d 8h left" says it -->
      <p v-if="clock.next && clock.nextAt !== clock.endsAt" class="wastes-note mb-3" data-test-wastes-next>
        {{ clock.next.name || `Season ${clock.next.id}` }} begins in {{ inTime(clock.nextAt!, now) }}.
      </p>
      <!-- the stage the season is about, open; the others wait behind their name and score -->
      <WastesStage v-if="lead" :stage="lead" :group="leadGroup" :teams="teams" lead class="mb-5" data-test-wastes-lead />
      <Notice v-if="teams.note" :summary="teams.note" class="mb-5" data-test-wastes-teams-note>
        <template v-if="teams.link" #actions><RouterLink :to="teams.link.to" class="plus-btn" :class="{ 'plus-btn--ghost': teams.teams.length }">{{ teams.link.label }}</RouterLink></template>
      </Notice>

      <section v-for="group in others" :key="group.id" class="mb-5" data-test-wastes-group>
        <h2 class="plus-section-title mb-2">{{ group.name || "Other stages" }}</h2>
        <div class="flex flex-col gap-2">
          <WastesStage v-for="stage in group.stages" :key="stage.id" :stage="stage" :teams="teams" />
        </div>
      </section>

      <section v-if="season.tokens.length" class="mb-6" data-test-wastes-tokens>
        <h2 class="plus-section-title mb-2">This season's tokens</h2>
        <ul class="flex flex-wrap gap-2">
          <li v-for="t in season.tokens" :key="t.name" class="wastes-token plus-card flex items-center gap-2 px-3 py-2" data-test-wastes-token>
            <img v-if="t.icon" :src="t.icon" alt="" width="32" height="32" loading="lazy" class="wastes-token-icon" />
            <span>{{ t.name }}<span v-if="t.quality" class="opacity-70"> · {{ t.quality }}-star</span></span>
          </li>
        </ul>
      </section>

      <NextLinks
        class="mb-4"
        :links="[
          { title: 'Tower of Adversity', to: '/endgame' },
          { title: 'Matrix plan', to: '/matrix' },
          { title: 'My roster rankings', to: '/my-rankings' },
        ]" />

      <Fold>
        <div class="wastes-rules">
          <p>The stages, scores, enemies and tokens are the game's own data, read when you open the page. It names the enemies of each half and their attribute. How many stand on the field at once, their HP and what a token does are not in it.</p>
          <p>An enemy resists its own attribute most, so your teams are listed for a half when their main DPS deals another attribute than the one listed there most often. They keep the order of your roster rankings, or of their DPS in wuwa_calc while there is none. The two halves get teams that share nobody. That is all the page knows: it cannot tell a score or a clear time.</p>
        </div>
      </Fold>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the Whimpering Wastes page (src/sim/README.md, "Whimpering Wastes"): the running season's
// stages, rules, ranks, enemies by attribute and tokens, read from the game-data feed in the player's browser, and
// (batch 31) the player's own teams for each half, from the saved roster ranking (useOwnTeams.ts). Nothing is worked
// out here. Everything from the feed is bound as text ({{ }}), images only through assetUrl (decoded in
// wastesData.ts), and the page reads in full without them.
import { computed } from "vue";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import Fold from "../ui/Fold.vue";
import NextLinks from "../ui/NextLinks.vue";
import Notice from "../ui/Notice.vue";
import SeasonCard from "../gameData/SeasonCard.vue";
import { fmtAgo, fmtDuration } from "../display/format";
import { TRY_AGAIN } from "../display/terms";
import WastesStage from "./WastesStage.vue";
import { leadStage } from "./halfTeams";
import { useOwnTeams } from "./useOwnTeams";
import { useWastes } from "./useWastes";

useDocumentTitle(
  "Whimpering Wastes — Wuthering Waves Calculator & Optimizer",
  "This season's Whimpering Wastes: the rules, enemies by attribute, tokens and score ranks of every stage, how long the season runs, and your own strongest teams for each half.",
);

const { serverId, now, list, detail, clock, season, loading, listPending, seasonPending, error, retry } = useWastes();
const teams = useOwnTeams();
const lead = computed(() => (season.value ? leadStage(season.value) : null));
const leadGroup = computed(() => season.value?.groups.find((g) => g.stages.includes(lead.value!))?.name ?? "");
/** the groups without the stage that stands open; a group that held only that one has nothing left to head */
const others = computed(() => (season.value?.groups ?? []).map((g) => ({ ...g, stages: g.stages.filter((s) => s !== lead.value) })).filter((g) => g.stages.length));
const inTime = (at: number, from: number): string => fmtDuration(at - from);
</script>

<style scoped>
.wastes-room {
  min-height: 70vh;
}
.wastes-note {
  max-width: 70ch;
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.75);
}
.wastes-rules {
  display: grid;
  gap: 0.6rem;
  max-width: 70ch;
}
.wastes-token {
  font-size: var(--plus-fs-body, 0.9rem);
}
.wastes-token-icon {
  width: 32px;
  height: 32px;
  flex: none;
}
</style>
