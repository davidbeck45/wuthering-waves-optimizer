<template>
  <div class="wastes-stage__body">
    <p v-if="group" class="wastes-quiet">{{ group }}</p>
    <div class="wastes-halves">
      <section v-for="(half, h) in stage.halves" :key="h" class="wastes-half" data-test-wastes-half>
        <h4 class="wastes-half__title">{{ halfName(h, stage.halves.length) }}</h4>
        <p class="wastes-half__mix" data-test-wastes-mix>{{ mixLine(half.enemies) }}</p>

        <div v-if="teams.teams.length" class="wastes-teams" data-test-wastes-teams>
          <p class="wastes-half__label">{{ teamsLabel(half.enemies) }}</p>
          <ul v-if="teamsForHalf(teams.teams, half.enemies).length">
            <li v-for="t in teamsForHalf(teams.teams, half.enemies)" :key="t.id">
              <component
                :is="t.cue ? RouterLink : 'div'"
                v-bind="t.cue ? { to: cueOf(t.members), 'aria-label': `Cue card: ${teamLabel(t.members, t.members[0])}` } : {}"
                class="wastes-team"
                data-test-wastes-team>
                <TeamFaces :ids="t.members" :size="30" aria-hidden="true" />
                <span class="wastes-team__name">{{ teamLabel(t.members, t.members[0]) }}</span>
                <span v-if="t.cue" class="wastes-team__go" aria-hidden="true">Cue card</span>
              </component>
            </li>
          </ul>
          <p v-else class="wastes-quiet">All your ranked teams deal it.</p>
          <p class="wastes-quiet">From the attributes only: the game's data has no HP or resistances here.</p>
        </div>

        <dl class="wastes-attrs">
          <template v-for="g in byAttribute(half.enemies)" :key="g.attribute">
            <dt data-test-wastes-attr>{{ g.attribute }}</dt>
            <dd>
              <ul class="wastes-enemies">
                <li v-for="(e, i) in g.enemies" :key="e.name" data-test-wastes-enemy
                  ><img v-if="e.icon" :src="e.icon" alt="" width="20" height="20" loading="lazy" class="wastes-icon" />{{ e.name }}<template v-if="e.count > 1"> ×{{ e.count }}</template
                  ><template v-if="i < g.enemies.length - 1">,</template></li
                >
              </ul>
            </dd>
          </template>
        </dl>
        <p v-if="half.note" class="wastes-quiet mt-2">{{ half.note }}</p>
        <ul v-if="half.effects.length" class="wastes-effects">
          <li v-for="(f, i) in half.effects" :key="i"><b v-if="f.name">{{ f.name }}</b><template v-if="f.name && f.text">: </template>{{ f.text }}</li>
        </ul>
      </section>
  </div>
    <Fold v-if="stage.rule" title="The stage's rule">
      <p class="wastes-rule max-w-prose" data-test-wastes-rule>{{ stage.rule }}</p>
    </Fold>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /wastes: what one stage holds: for each half what is listed there most, the player's own
// teams for it (halfTeams.ts) and the enemies; then the stage's rule.
import { RouterLink } from "vue-router";
import { teamLabel } from "../display/names";
import { teamPlusLinks } from "../teamLinks/teamLinks";
import Fold from "../ui/Fold.vue";
import TeamFaces from "../ui/TeamFaces.vue";
import { resistedMost, teamsForHalf } from "./halfTeams";
import type { OwnTeams } from "./useOwnTeams";
import { byAttribute, type WastesEnemy, type WastesStage } from "./wastesData";

defineProps<{ stage: WastesStage; teams: OwnTeams; /** the group the stage belongs to, said where no heading does */ group?: string }>();

const cueOf = (members: string[]): string => teamPlusLinks(members).find((l) => l.id === "cue")!.to;

function halfName(i: number, of: number): string {
  if (of === 2) return i === 0 ? "First half" : "Second half";
  return `Part ${i + 1}`;
}

/** what the listed teams have in common: "Your teams that do not deal Havoc" */
function teamsLabel(enemies: readonly WastesEnemy[]): string {
  const avoid = resistedMost(enemies);
  return avoid.length ? `Your strongest teams that do not deal ${avoid.join(" or ")}` : "Your strongest teams";
}

/** "Mostly Havoc: 4 of 8 listed", "Electro and Spectro: 3 each of 7 listed" */
function mixLine(enemies: readonly WastesEnemy[]): string {
  const groups = byAttribute(enemies);
  const total = groups.reduce((n, g) => n + g.listed, 0);
  const top = groups.filter((g) => g.listed === groups[0]!.listed);
  if (groups.length === 1) return `All ${groups[0]!.attribute}: ${total} listed`;
  if (top.length === 1) return `Mostly ${top[0]!.attribute}: ${top[0]!.listed} of ${total} listed`;
  return `${top.map((g) => g.attribute).join(" and ")}: ${top[0]!.listed} each of ${total} listed`;
}
</script>

<style scoped>
.wastes-stage__body {
  display: grid;
  gap: 0.6rem;
}
.wastes-quiet {
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.7);
}
.wastes-halves {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
}
.wastes-half {
  min-width: 0;
  padding-top: 0.6rem;
  border-top: 1px solid oklch(var(--bc) / 0.14);
}
.wastes-half__title {
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 650;
}
.wastes-half__mix {
  margin-bottom: 0.5rem;
  font-size: var(--plus-fs-body, 0.9rem);
}
.wastes-half__label {
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
}
.wastes-teams {
  margin-bottom: 0.7rem;
}
.wastes-team {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.75rem;
  border-radius: 0.4rem;
  color: oklch(var(--bc));
}
a.wastes-team:hover {
  background: oklch(var(--bc) / 0.06);
}
.wastes-team__name {
  flex: 1;
  min-width: 0;
  overflow-wrap: break-word;
  font-size: var(--plus-fs-body, 0.9rem);
  line-height: 1.3;
}
.wastes-team__go {
  flex: none;
  font-size: var(--plus-fs-small, 0.8rem);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}
.wastes-attrs {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.25rem 0.75rem;
  align-items: baseline;
}
.wastes-attrs dt {
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
}
.wastes-attrs dd {
  min-width: 0;
  font-size: var(--plus-fs-body, 0.9rem);
  overflow-wrap: anywhere;
}
.wastes-effects {
  margin-top: 0.25rem;
  font-size: var(--plus-fs-small, 0.8rem);
}
.wastes-rule {
  font-size: var(--plus-fs-body, 0.9rem);
  white-space: pre-line;
}
.wastes-enemies {
  display: flex;
  flex-wrap: wrap;
  gap: 0.125rem 0.5rem;
}
.wastes-enemies li {
  min-width: 0;
}
.wastes-icon {
  display: inline-block;
  width: 20px;
  height: 20px;
  margin-right: 0.25rem;
  vertical-align: -4px;
  border-radius: 9999px;
}
@media (max-width: 400px) {
  .wastes-attrs {
    grid-template-columns: 1fr;
  }
}
</style>
