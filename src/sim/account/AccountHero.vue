<template>
  <section class="acc-hero" :style="leadStyle" aria-labelledby="acc-hero-title" data-test-account-hero>
    <h2 id="acc-hero-title" class="acc-hero__eyebrow" data-test-account-hero-eyebrow>Best team of your own builds<template v-if="earlierAt"> · <span data-test-account-hero-earlier>{{ fmtEarlier(earlierAt) }}</span></template><template v-else-if="status.state === 'running'"> · so far</template></h2>
    <!-- Wuthering Tools+ (batch 21, cls): while the first team is being scored the card already has the finished card's
         shape, with placeholders where a figure will be, so what stands under it does not jump when the first team lands.
         No figure shows before it exists. -->
    <template v-if="best || pending">
      <div class="acc-hero__top">
        <span class="acc-hero__faces">
          <template v-if="best"><CharacterAvatar v-for="m in shares" :id="m.id" :key="m.id" :size="40" :ring="m.color" dot title="" /></template>
          <template v-else><span v-for="i in 3" :key="i" class="acc-hero__face-skel plus-skel" aria-hidden="true"></span></template>
        </span>
        <p class="acc-hero__figure">
          <span v-if="best" class="acc-hero__value plus-num" data-test-account-hero-damage>{{ fmtCompact(best.avgDamage) }}</span>
          <span v-else class="acc-hero__value acc-hero__value-skel plus-skel" aria-hidden="true">{{ "\u00a0" }}</span>
          <span class="acc-hero__unit">{{ DMG_ROT }}</span>
        </p>
      </div>
      <p v-if="best" class="acc-hero__name" data-test-account-hero-name>{{ title }}</p>
      <p v-else class="acc-hero__name acc-hero__name--wait" data-test-account-hero-wait>Scoring your teams, {{ status.done }} of {{ status.total || "…" }}</p>
      <div class="acc-hero__bar" :class="{ 'plus-skel': !best }" aria-hidden="true">
        <span v-for="m in shares" :key="m.id" :style="{ width: `${m.share * 100}%`, background: m.color }"></span>
      </div>
      <!-- the player's own sequence and rank, never the ones the rotation was made for (journeys-03) -->
      <ul class="acc-hero__members" :aria-label="best ? 'Your builds and each one\'s share of the damage' : undefined" :aria-hidden="best ? undefined : 'true'">
        <li v-for="(m, i) in best ? shares : [null, null, null]" :key="m?.id ?? i">
          <template v-if="m">
            <span class="acc-hero__who"><span class="acc-hero__swatch" :style="{ background: m.color }" aria-hidden="true"></span>{{ characterShortName(m.id) }}</span>
            <span class="acc-hero__build plus-num">{{ buildOf(m.id) }} · <b>{{ Math.round(m.share * 100) }}%</b></span>
          </template>
          <template v-else>{{ "\u00a0" }}</template>
        </li>
      </ul>
      <p v-if="otherBuilds" class="acc-hero__enemy" data-test-account-hero-build>{{ otherBuilds }}</p>
      <Fold title="What this figure counts" data-test-account-hero-why>
        <p v-if="best" data-test-account-hero-rotation>
          Your own builds on {{ rotationBasis(best.source) }}{{ madeFor ? `, made for ${madeFor}` : "" }}, by {{ OWN_ENGINE }}: {{ DMG_ROT_LONG }}<template v-if="best.dps">, {{ fmtCompact(best.dps) }} damage per second</template>, on {{ ONE_ENEMY_TEXT }}.
        </p>
        <p data-test-account-hero-enemy><RouterLink to="/teams" class="plus-link">Teams</RouterLink> uses each team's own enemy, so a figure there can differ.</p>
        <p>{{ WHY_ENGINES_DIFFER }}</p>
        <p v-if="kpis.strongest" data-test-account-hero-strongest>
          Your strongest resonator is {{ kpis.strongest.name }}, {{ fmtCompact(kpis.strongest.damage ?? 0) }} {{ DMG_ROT }} on {{ strongestRotation }}.
        </p>
        <div class="acc-hero__links">
          <!-- the same three in Riley's engine, on the player's own echoes (My builds) like /energy and /rotation -->
          <RouterLink v-if="best" :to="{ path: '/rankings', hash: rankingsMineHash(best.characterIds, { subs: 'm' }) }" class="plus-btn" data-test-account-hero-rankings>This team in {{ RILEY_ENGINE }}</RouterLink>
          <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash() }" class="plus-btn" data-test-account-hero-rankings-best>Your best teams in {{ RILEY_ENGINE }}</RouterLink>
          <!-- Wuthering Tools+ AI: the hero's number, explained by Claude with the team's figures attached -->
          <ExplainButton
            v-if="best"
            :request="() => (best ? explainTeamRank(best, { rank: 1, of: kpis.fieldable ?? 1, page: 'account' }) : null)"
            what="your best team's damage"
            test-id="account-hero"
            variant="outline"
            label="Explain this team" />
        </div>
      </Fold>
    </template>
    <div v-else-if="status.state === 'error'" class="acc-hero__none" data-test-account-hero-failed>
      <p class="acc-hero__name">Your teams are not scored yet</p>
      <p class="acc-hero__enemy">The scoring did not finish. Your best team shows here once it does.</p>
    </div>
    <div v-else class="acc-hero__none">
      <p class="acc-hero__name">No team of your own builds yet</p>
      <p class="acc-hero__enemy">Three resonators with a weapon equipped make one. Team rankings also counts the resonators everyone gets.</p>
      <div class="acc-hero__links">
        <RouterLink to="/teams" class="plus-btn">Open Teams</RouterLink>
        <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash() }" class="plus-btn" data-test-account-hero-none-rankings>Open Team rankings</RouterLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the /account hero: the strongest team the account can field as the page's one big number, whose
// builds it counts, and on what enemy. The tiles beside it: AccountTiles.vue; the next step: AccountNextStep.vue.
import { computed } from "vue";
import { RouterLink } from "vue-router";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import Fold from "../ui/Fold.vue";
import { characterMeta, characterShortName, elementColor } from "../display/names";
import { fmtCompact, fmtEarlier } from "../display/format";
import { ONE_ENEMY_TEXT } from "../display/ownEnemy";
import { DMG_ROT, DMG_ROT_LONG, OWN_ENGINE, RILEY_ENGINE } from "../display/terms";
import { rankingsMineHash } from "./accountState";
import { WHY_ENGINES_DIFFER } from "../display/numberBasis";
import { parsePresetName } from "../presets/presetName";
import { memberShares } from "../myRankings/rows";
import ExplainButton from "../ai/explain/ExplainButton.vue";
import { explainTeamRank } from "../ai/explain/explainPayloads";
import { ownBuildText, presetMadeFor, rotationBasis, type AccountKpis, type RosterCard } from "./accountView";
import { otherBuildsText, usePlayedBuilds } from "./playedBuilds";
import type { RunStatus } from "./useAccountData";

const props = defineProps<{
  kpis: AccountKpis;
  status: RunStatus;
  owned: string[];
  cards: readonly RosterCard[];
  /** the figures are the last whole ones, worked out then (ms), until the new ones are here */
  earlierAt?: number | null;
}>();

const best = computed(() => props.kpis.bestTeam);
/** no team yet and the answer is still coming: the saved result being read ("idle", before the run starts) or the run
 *  scoring. The card keeps the finished card's shape. */
const pending = computed(() => !best.value && (props.status.state === "running" || props.status.state === "idle"));
const strongestRotation = computed(() => parsePresetName(props.kpis.strongest?.rotation, { owned: props.owned }).title || "their best rotation");
const shares = computed(() => (best.value ? memberShares(best.value) : []));
const title = computed(() => parsePresetName(best.value?.name, { owned: props.owned }).title);
const madeFor = computed(() => (best.value && best.value.source !== "yours" ? presetMadeFor(best.value.name) : ""));
/** the gear the figure ran: a saved build where the team plays one, else the open build's */
const playedBuilds = usePlayedBuilds();
const played = computed(() => (best.value ? playedBuilds(best.value) : undefined));
const otherBuilds = computed(() => otherBuildsText(played.value));
const buildOf = (id: string): string => played.value?.get(id)?.gear ?? ownBuildText(props.cards.find((c) => c.id === id));
/** a wash of the main DPS's element colour behind the hero */
const leadStyle = computed(() => {
  const main = shares.value[0]?.id ?? props.kpis.strongest?.id ?? null;
  return { "--acc-hero-tint": elementColor(characterMeta(main)?.element) };
});
</script>

<style scoped>
.acc-hero {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  padding: 0.9rem 1rem 0.6rem;
  border-radius: var(--plus-r-card);
  background:
    radial-gradient(28rem 14rem at 0% 0%, color-mix(in oklab, var(--acc-hero-tint) 12%, transparent), transparent 70%), /* 26 % put small text under AA on six dark themes (batch 21, account-04) */
    oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.08);
}
.acc-hero__eyebrow {
  font-size: var(--plus-fs-small);
  font-weight: 600;
  color: oklch(var(--bc) / 0.8);
}
.acc-hero__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 0.9rem;
}
.acc-hero__faces {
  display: inline-flex;
  flex: none;
  gap: 0.35rem;
}
.acc-hero__face-skel {
  width: 40px;
  height: 40px;
  border-radius: 9999px;
}
.acc-hero__figure {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.acc-hero__value {
  font-size: 2.35rem;
  font-weight: 750;
  line-height: 1;
  letter-spacing: -0.02em;
}
.acc-hero__value-skel {
  height: 1em; /* the figure's own line: the shared placeholder is shorter */
  width: 3.2em;
}
.acc-hero__unit {
  margin-top: 0.2rem;
  font-size: var(--plus-fs-small);
  color: oklch(var(--bc) / 0.75);
}
.acc-hero__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.35;
}
.acc-hero__name--wait {
  font-weight: 500;
  color: oklch(var(--bc) / 0.8);
}
/* one bar split by member share, 2 px surface gaps between the fills */
.acc-hero__bar {
  display: flex;
  gap: 2px;
  height: 0.35rem;
  border-radius: 9999px;
  overflow: hidden;
}
.acc-hero__bar > span {
  display: block;
  height: 100%;
}
.acc-hero__members {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  font-size: var(--plus-fs-small);
  line-height: 1.35;
}
.acc-hero__members li {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 2.7em; /* two lines, before and after the team lands */
}
.acc-hero__who {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.acc-hero__build {
  color: oklch(var(--bc) / 0.8);
}
.acc-hero__swatch {
  display: inline-block;
  width: 0.55rem;
  height: 0.55rem;
  margin-right: 0.3rem;
  border-radius: 0.15rem;
}
.acc-hero__enemy {
  font-size: var(--plus-fs-small);
  line-height: 1.4;
  color: oklch(var(--bc) / 0.8);
}
.acc-hero__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.acc-hero__none {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  padding-bottom: 0.4rem;
}
/* a sentence here, not a team's name: at 360 px and 130 % text it ran past the card's padding, up to the edge */
.acc-hero__none .acc-hero__name {
  white-space: normal;
}
@media (max-width: 767px) {
  .acc-hero {
    gap: 0.35rem;
    padding: 0.7rem 0.85rem 0.15rem;
  }
  .acc-hero__value {
    font-size: 2rem;
  }
}
/* a 360 px phone at 130 %: the faces and the figure keep one row, so the next step stays on the first screen */
@media (max-width: 385px) {
  .acc-hero__top {
    flex-wrap: nowrap;
    gap: 0.4rem;
  }
  .acc-hero__faces {
    gap: 0.1rem;
  }
  .acc-hero__value {
    font-size: 1.7rem;
  }
  .acc-hero__unit,
  .acc-hero__build {
    font-size: var(--plus-fs-micro);
    white-space: nowrap;
  }
  .acc-hero__members {
    gap: 0.3rem;
  }
}
@media (min-width: 1024px) {
  .acc-hero {
    justify-content: space-between; /* as tall as the next step and the tiles beside it: no empty strip at its foot */
    gap: 1.1rem;
    padding: 1.35rem 1.25rem 1rem;
  }
  .acc-hero__value {
    font-size: 3.5rem;
  }
}
</style>
