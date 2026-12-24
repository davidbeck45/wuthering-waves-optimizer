<template>
  <section class="tm acc-panel" data-test-account-teams>
    <SectionHead title="Teams of your own builds" :count="scoring && !groups.length ? '…' : `${groups.length}${scoring ? ' so far' : ''}`">
      <template #default>
        <!-- one enemy for every team here; Teams uses each saved team's own (README "One enemy, said on the page") -->
        <span v-if="groups.length" data-test-account-teams-basis>Average damage per rotation, every team at one enemy: {{ ONE_ENEMY_TEXT.replace(/^enemy /, "") }}.</span>
      </template>
      <template #actions><RouterLink to="/teams" class="plus-link" data-test-account-teams-editor>Your saved teams</RouterLink></template>
    </SectionHead>

    <ol v-if="groups.length" class="tm__list">
      <li v-for="(g, i) in visible" :key="g.id" class="tm-card" :data-test-account-team="g.best.id">
        <div class="tm-card__top">
          <span class="tm-card__n plus-num">{{ i + 1 }}</span>
          <TeamFaces :ids="sharesOf(g.best).map((m) => m.id)" :size="30" />
          <span class="tm-card__dmg plus-num">
            <b>{{ fmtCompact(g.best.avgDamage) }}</b>
            <span class="tm-card__unit">{{ g.best.dps ? `${fmtCompact(g.best.dps)} DPS` : DMG_ROT_UNIT }}</span>
          </span>
        </div>
        <div class="tm-card__name">{{ nameOf(g.best) }}<span v-if="g.best.source === 'yours'" class="plus-tag plus-tag--primary">Yours</span></div>
        <!-- the player's own sequences and ranks; what the rotation was made for is said as the rotation's (journeys-03) -->
        <p class="tm-card__line">{{ buildsOf(g.best) }}</p>
        <p v-if="otherBuilds(g.best)" class="tm-card__line" :data-test-account-team-build="g.best.id">{{ otherBuilds(g.best) }}</p>
        <!-- a saved team whose own enemy differs: what Teams' figure has that this one has not -->
        <p v-if="enemyNote(g.best)" class="tm-card__line" :data-test-account-team-enemy="g.best.id">{{ enemyNote(g.best) }}</p>
        <div class="tm-card__bar" aria-hidden="true">
          <span v-for="m in sharesOf(g.best)" :key="m.id" :style="{ width: `${m.share * 100}%`, background: m.color }"></span>
        </div>
        <Fold v-if="g.others.length" :title="`${g.others.length + 1} rotations`" :data-test-account-team-rotations="g.id">
          <ul class="tm-rots">
            <li v-for="t in [g.best, ...g.others]" :key="t.id" :data-test-account-team-rotation="t.id">
              <span class="tm-rots__what">{{ rotationText(t) }}</span>
              <b class="plus-num">{{ fmtCompact(t.avgDamage) }}</b>
              <span v-if="t !== g.best && enemyNote(t)" class="tm-rots__note" :data-test-account-team-enemy="t.id">{{ enemyNote(t) }}</span>
            </li>
          </ul>
        </Fold>
        <p v-else class="tm-card__line">{{ rotationText(g.best) }}</p>
        <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash(g.best.characterIds) }" class="plus-link tm-card__go" :data-test-account-team-rankings="g.best.id">This team in Team rankings</RouterLink>
      </li>
    </ol>
    <SkelRows v-else-if="scoring" :rows="3" avatar />
    <p v-else class="tm__none" data-test-account-teams-none>
      No team of three set-up resonators yet. Give a third one a weapon, or save a team on Teams.
      <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash() }" class="plus-link" data-test-account-teams-none-rankings>Team rankings</RouterLink>
      also counts the resonators everyone gets.
    </p>

    <button v-if="groups.length > limit" type="button" class="plus-btn tm__more" :aria-expanded="expanded" data-test-account-teams-more @click="expanded = !expanded">
      {{ expanded ? "Show fewer" : `Show all ${groups.length}` }}
    </button>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — "Teams of your own builds" on /account: every ranked team whose three members are set up (yours and
// the ready-made ones), the same three once with all their rotations, strongest first; the damage, a bar split by
// member share, and the team on /rankings at the account's own state.
import { computed, ref } from "vue";
import { characterShortName } from "../display/names";
import { fmtCompact } from "../display/format";
import { DMG_ROT_UNIT } from "../display/terms";
import { memberShares, type TeamRow } from "../myRankings/rows";
import { parsePresetName } from "../presets/presetName";
import Fold from "../ui/Fold.vue";
import SectionHead from "../ui/SectionHead.vue";
import SkelRows from "../ui/SkelRows.vue";
import TeamFaces from "../ui/TeamFaces.vue";
import { rankingsMineHash } from "./accountState";
import { groupTeams, ownBuildText, presetMadeFor, type RosterCard } from "./accountView";
import { ONE_ENEMY_TEXT } from "../display/ownEnemy";
import { useOwnEnemyNotes } from "./useOwnEnemyNotes";
import { otherBuildsText, usePlayedBuilds } from "./playedBuilds";

const props = withDefaults(defineProps<{ teams: TeamRow[]; scoring: boolean; owned: string[]; cards?: readonly RosterCard[] }>(), { cards: () => [] });
const enemyNote = useOwnEnemyNotes();
const expanded = ref(false);
const limit = 5;
const groups = computed(() => groupTeams(props.teams));
const visible = computed(() => (expanded.value ? groups.value : groups.value.slice(0, limit)));
const shares = computed(() => new Map(props.teams.map((t) => [t.id, memberShares(t)])));
const sharesOf = (t: TeamRow) => shares.value.get(t.id) ?? memberShares(t);
const nameOf = (t: TeamRow): string => parsePresetName(t.name, { owned: props.owned }).title || t.name;

/** the gear of each listed team as the ranking runs it: a pinned build, one named after the teammates, else the open one */
const playedBuilds = usePlayedBuilds();
const played = computed(() => new Map(visible.value.map((g) => [g.best.id, playedBuilds(g.best)])));
function buildsOf(t: TeamRow): string {
  return sharesOf(t)
    .map((m) => `${characterShortName(m.id)} ${played.value.get(t.id)?.get(m.id)?.gear ?? ownBuildText(props.cards.find((c) => c.id === m.id))}`.trim())
    .join(" · ");
}
const otherBuilds = (t: TeamRow): string => otherBuildsText(played.value.get(t.id));
/** whose rotation a row plays */
function rotationText(t: TeamRow): string {
  if (t.source === "yours") return t.name === nameOf(t) ? `Your saved team` : `Your saved team ${nameOf(t)}`;
  const made = presetMadeFor(t.name);
  return `${t.source === "curated" ? "Ready-made rotation" : "wuwa_calc rotation"}${made ? ` made for ${made}` : ""}`;
}
</script>

<style scoped>
.tm {
  padding: 0.9rem;
}
.tm__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
  gap: 0.5rem;
}
.tm-card {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 0;
  padding: 0.65rem 0.75rem;
  border-radius: 0.7rem;
  background: oklch(var(--b1));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.tm-card__top {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.tm-card__n {
  min-width: 1rem;
  font-size: var(--plus-fs-small);
  font-weight: 600;
  text-align: right;
  color: oklch(var(--bc) / 0.7);
}
.tm-card__dmg {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-left: auto;
  line-height: 1.2;
}
.tm-card__dmg b {
  font-size: 1.05rem;
  font-weight: 700;
}
.tm-card__unit,
.tm-card__line {
  font-size: var(--plus-fs-micro);
  line-height: 1.4;
  color: oklch(var(--bc) / 0.72);
}
.tm-card__name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  font-size: var(--plus-fs-body);
  font-weight: 650;
}
/* one bar split by member share, 2 px surface gaps between the fills */
.tm-card__bar {
  display: flex;
  gap: 2px;
  height: 0.3rem;
  border-radius: 9999px;
  overflow: hidden;
  background: oklch(var(--bc) / 0.06);
}
.tm-card__bar > span {
  display: block;
  height: 100%;
}
.tm-card__go {
  align-self: flex-start;
  font-size: var(--plus-fs-small);
}
.tm-rots {
  display: grid;
  gap: 0.4rem;
}
.tm-rots li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0 0.75rem;
}
.tm-rots__note {
  grid-column: 1 / -1;
  color: oklch(var(--bc) / 0.72);
}
.tm__none {
  font-size: var(--plus-fs-body);
  color: oklch(var(--bc) / 0.72);
}
.tm__more {
  width: 100%;
  margin-top: 0.6rem;
}
@media (pointer: coarse) {
  .tm-card__go {
    display: inline-flex;
    align-items: center;
    min-height: var(--plus-tap);
  }
}
</style>
