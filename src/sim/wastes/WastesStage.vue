<template>
  <article class="plus-card wastes-stage" :data-test-wastes-stage="stage.title">
    <component :is="lead ? 'div' : 'details'" class="wastes-stage__box" @toggle="opened = ($event.target as HTMLDetailsElement).open">
      <component :is="lead ? 'header' : 'summary'" class="wastes-stage__head">
        <component :is="lead ? 'h2' : 'h3'" class="wastes-stage__title">{{ stage.title }}</component>
        <span v-if="stage.endless" class="plus-tag">endless</span>
        <span v-if="stage.ranks.length" class="wastes-stage__ranks plus-num" data-test-wastes-ranks>
          <span class="wastes-quiet">Score for </span>
          <template v-for="(r, i) in stage.ranks" :key="r.rank"
            ><template v-if="i"> · </template><span class="whitespace-nowrap" data-test-wastes-rank><b>{{ r.rank }}</b> {{ fmtInt(r.score) }}</span></template
          >
        </span>
        <span v-if="!lead" class="wastes-stage__more" aria-hidden="true">{{ opened ? "Hide" : "Show" }}</span>
      </component>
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
                  <RouterLink :to="cueOf(t.members)" class="wastes-team" :aria-label="`Cue card: ${teamLabel(t.members, t.members[0])}`" data-test-wastes-team>
                    <TeamFaces :ids="t.members" :size="30" aria-hidden="true" />
                    <span class="wastes-team__name">{{ teamLabel(t.members, t.members[0]) }}</span>
                    <span class="wastes-team__go" aria-hidden="true">Cue card</span>
                  </RouterLink>
                </li>
              </ul>
              <p v-else class="wastes-quiet">All your ranked teams deal it.</p>
              <p class="wastes-quiet">From the attributes only: the game's data has no HP or resistances here.</p>
            </div>

            <dl class="wastes-attrs">
              <template v-for="g in byAttribute(half.enemies)" :key="g.attribute">
                <dt class="text-xs font-semibold" data-test-wastes-attr>{{ g.attribute }}</dt>
                <dd class="text-sm">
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
            <ul v-if="half.effects.length" class="text-xs mt-1">
              <li v-for="(f, i) in half.effects" :key="i"><b v-if="f.name">{{ f.name }}</b><template v-if="f.name && f.text">: </template>{{ f.text }}</li>
            </ul>
          </section>
        </div>
        <Fold v-if="stage.rule" title="The stage's rule">
          <p class="text-sm whitespace-pre-line max-w-prose" data-test-wastes-rule>{{ stage.rule }}</p>
        </Fold>
      </div>
    </component>
  </article>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /wastes: one stage. Its scores, then for each half what is listed there most, the player's own
// teams for it (halfTeams.ts) and the enemies. The season's main stage stands open (`lead`), the others are folded to
// their name and scores: open, the six ran to eleven phone screens.
import { ref } from "vue";
import { teamLabel } from "../display/names";
import { fmtInt } from "../display/format";
import { teamPlusLinks } from "../teamLinks/teamLinks";
import Fold from "../ui/Fold.vue";
import TeamFaces from "../ui/TeamFaces.vue";
import { resistedMost, teamsForHalf } from "./halfTeams";
import type { OwnTeams } from "./useOwnTeams";
import { byAttribute, type WastesEnemy, type WastesStage } from "./wastesData";

defineProps<{ stage: WastesStage; teams: OwnTeams; lead?: boolean; /** the group the stage belongs to, said where no heading does */ group?: string }>();
const opened = ref(false);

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
.wastes-stage {
  padding: 0; /* the head is the button: its padding is what a finger meets */
}
.wastes-stage__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.75rem;
  min-height: 2.75rem;
  padding: 0.55rem 0.8rem;
  list-style: none;
}
summary.wastes-stage__head {
  cursor: pointer;
}
summary.wastes-stage__head::-webkit-details-marker {
  display: none;
}
.wastes-stage__title {
  font-size: var(--plus-fs-section, 1.05rem);
  font-weight: 650;
}
.wastes-stage__ranks {
  font-size: var(--plus-fs-small, 0.8rem);
}
.wastes-stage__more {
  margin-inline-start: auto;
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}
.wastes-stage__body {
  display: grid;
  gap: 0.6rem;
  padding: 0 0.8rem 0.7rem;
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
}
.wastes-team:hover {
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
.wastes-attrs dd {
  min-width: 0;
  overflow-wrap: anywhere;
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
