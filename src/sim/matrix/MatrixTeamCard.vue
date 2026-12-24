<template>
  <li class="plus-card mx-card" :class="{ 'mx-card--pinned': team.pinned }" :data-test-matrix-team="team.id">
    <div class="mx-card__head">
      <span class="mx-card__rank plus-num" aria-hidden="true">{{ rank }}</span>
      <h3 class="mx-card__name" data-test-matrix-team-name><span class="sr-only">Team {{ rank }}: </span><RouterLink :to="rankingsTo" class="mx-card__link" :aria-label="`${label} on Team rankings`" title="This team's page: each member's build, stats and part of the damage" data-test-matrix-rankings>{{ label }}</RouterLink></h3>
      <div class="mx-card__figure">
        <div class="mx-card__dpr plus-num" data-test-matrix-team-dpr>{{ fmtInt(team.dpr) }}</div>
        <div class="mx-card__sub plus-num">{{ percent(share) }} of the plan</div>
      </div>
    </div>
    <span class="plus-meter" aria-hidden="true"><span class="plus-meter__fill" :style="{ width: `${Math.round(share * 1000) / 10}%` }"></span></span>

    <ul class="mx-card__members">
      <li v-for="m in members" :key="m.appKey" class="mx-member" :data-test-matrix-member="m.appKey">
        <CharacterAvatar :id="m.key" :size="36" dot :ring="m.mainDps ? 'oklch(var(--p))' : null" />
        <div class="min-w-0">
          <div class="mx-member__name">{{ m.short }}</div>
          <div class="mx-member__sub plus-num" :title="m.weaponTitle">S{{ m.sequence }} R{{ m.refinement }}<span v-if="m.weaponApproximated" title="The weapon you wear is not on the list for this build: a stand-in is counted"> ≈</span>, {{ percent(m.share) }}</div>
          <span v-if="!m.ownEchoes" class="plus-tag plus-tag--warn" title="No echoes for this resonator in your account, so a standard build stands in" data-test-matrix-member-unbuilt>no echoes yet</span>
        </div>
      </li>
    </ul>

    <p v-if="buffed.length" class="mx-card__sub"><span data-test-matrix-team-buff>▲ {{ buffed.length > 1 ? `Counts the Matrix Buffs of ${buffed.slice(0, -1).join(", ")} and ${buffed.at(-1)}` : `Counts ${buffed[0]}'s own Matrix Buff` }}</span></p>
    <p v-if="team.warning" class="mx-card__warning" role="note" data-test-matrix-team-warning>{{ warningLine(team.warning, team.warningFloor) }}</p>

    <div class="mx-card__actions">
      <!-- a phone's card holds its four buttons on one row: "Build" there -->
      <RouterLink v-for="l in links" :key="l.id" :to="l.to" class="plus-btn" :title="l.title" :aria-label="`${l.label}: ${l.title}`" :data-test-team-plus-link="l.id"><template v-if="l.id === 'build'"><span>Build<span class="mx-card__long"> my team</span></span></template><template v-else>{{ l.label }}</template></RouterLink>
      <!-- named with their team: ten cards each have a "Pin"; the label says the state, so no aria-pressed beside it -->
      <span class="mx-card__choice">
        <button type="button" class="plus-btn plus-btn--ghost" :aria-label="`${team.pinned ? 'Unpin' : 'Pin'} ${label}`" :title="team.pinned ? 'Let the plan decide about this team again' : 'Field this team whatever else changes: the rest is planned around it'" data-test-matrix-pin @click="$emit('pin', team.id)">{{ team.pinned ? "Unpin" : "Pin" }}</button>
        <button type="button" class="plus-btn plus-btn--ghost" :aria-label="`Rule out ${label}`" title="Never field this team: the plan finds the next best use of its resonators" data-test-matrix-ban @click="$emit('ban', team.id)">Rule out</button>
      </span>
    </div>
  </li>
</template>

<script setup lang="ts">
// Wuthering Tools+ (/matrix): one team of the plan — who plays, at which sequence and weapon rank, whose Matrix Buff is
// on, the team's Avg DPR and its share of the plan, and the ways on: its cue card, Build my
// team (above all where a member has no echoes), its page on Team rankings, pin it or rule it out.
import { computed } from "vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterShortName, teamLabel } from "../display/names";
import { accountKeyOf } from "../rankings/rileyNames";
import type { RotationTarget } from "../rotation/hash";
import { rankingsLinkOf, teamPlusLinks } from "../teamLinks/teamLinks";
import { fmtInt, fmtPct } from "../display/format";
import type { PlannedTeam } from "./matrixPlan";
import { warningLine } from "../engine/rileyRun";

const props = defineProps<{
  team: PlannedTeam;
  rank: number;
  /** the team's part of the plan's total, 0–1 */
  share: number;
  /** the character store's records: a Rover is drawn as the form the account holds */
  characters: Record<string, unknown>;
}>();
defineEmits<{ pin: [id: string]; ban: [id: string] }>();

/** the main DPS first, as the name has them; the links keep the team's own order */
const byName = computed(() => [...props.team.members].sort((a, b) => Number(b.mainDps) - Number(a.mainDps)));
const keyOf = (appKey: string): string => accountKeyOf(appKey, props.characters as Record<string, any>);
const members = computed(() =>
  byName.value.map((m) => ({ ...m, key: keyOf(m.appKey), short: characterShortName(keyOf(m.appKey)), weaponTitle: `${m.weapon} R${m.refinement}${m.weaponApproximated ? " (a stand-in for the weapon you wear)" : ""}` })),
);
const main = computed(() => members.value.find((m) => m.mainDps)?.key ?? null);
const label = computed(() => teamLabel(members.value.map((m) => m.key), main.value));
const buffed = computed(() => members.value.filter((m) => m.matrix).map((m) => m.short));
// the row itself on its cue card (its key spells the build, the three members beside it as the guard: teamLinks.ts
// `rotationLinkOf`), and its own page on Riley's table
const rotationTarget = computed<RotationTarget>(() => ({ kind: "team", teamKey: props.team.teamKey, rowKey: props.team.rowKey.includes("-") ? props.team.rowKey : null, picks: null, members: [...props.team.appKeys] }));
const links = computed(() =>
  teamPlusLinks(props.team.members.map((m) => keyOf(m.appKey)), { rotationTarget: rotationTarget.value, omit: ["timeline", "energy", "buffs", "endgame", "rankings"] }),
);
const rankingsTo = computed(() => rankingsLinkOf(props.team.rowKey));

const percent = (x: number): string => fmtPct(x, x < 0.1 ? 1 : 0);
</script>

<style scoped>
/* cards of one row share one height: the actions sit at the foot of each */
.mx-card {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.mx-card--pinned {
  border-color: oklch(var(--p) / 0.6);
}
.mx-card__head {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
}
.mx-card__rank {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 1.6rem;
  height: 1.6rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.1);
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 700;
}
.mx-card__name {
  flex: 1 1 0;
  min-width: 0;
  font-size: 1rem;
  font-weight: 650;
  line-height: 1.3;
  overflow-wrap: break-word;
}
.mx-card__figure {
  flex: none;
  text-align: right;
}
.mx-card__dpr {
  font-size: 1.1rem;
  font-weight: 700;
  line-height: 1.3;
}
.mx-card__sub,
.mx-member__sub {
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.72);
}
.mx-card__members {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.4rem;
}
.mx-member {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  min-width: 0;
}
.mx-member__name {
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: break-word;
}
/* wuwa_calc's warning on the team's row (Riley's 20c7af0): the figures stand, the rotation cannot be funded as listed */
.mx-card__warning {
  padding-left: 0.6rem;
  border-left: 3px solid oklch(var(--wa));
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.mx-card__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin-top: auto;
}
.mx-card__choice {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  margin-left: auto;
}
.mx-card__link {
  text-decoration: underline;
  text-decoration-color: oklch(var(--bc) / 0.3);
  text-underline-offset: 0.2em;
}
.mx-card__link:hover {
  text-decoration-color: currentColor;
}
.mx-card__link:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
@media (pointer: coarse) {
  /* 44 px under a finger, the name where it was */
  .mx-card__link {
    display: block;
    min-height: 44px;
    padding-block: 11px;
    margin-block: -11px;
  }
}
@media (max-width: 767px) {
  .mx-card__long {
    display: none;
  }
  .mx-card__actions {
    flex-wrap: nowrap;
    gap: 0.25rem;
  }
  .mx-card__actions .plus-btn {
    /* a pinned team's "Unpin" is wider than "Pin": with more, two of the four broke over two lines */
    padding-inline: 0.48rem;
    white-space: nowrap;
  }
}
@media (max-width: 389.98px) {
  .mx-card__actions .plus-btn {
    padding-inline: 0.28rem;
  }
}
/* text at 200 %: the row was wider than the card, and the page wider than the phone. Asked of the card, not of the screen: a media
   query does not know the text size (360 px at 130 % text is 13.5 rem and keeps its one row) */
.mx-card {
  container-type: inline-size;
}
@container (max-width: 12.5rem) {
  .mx-card__actions {
    flex-wrap: wrap;
  }
}
/* phones: the portrait sits above the words, so three members fit a 360 px card at 130 % text */
@media (max-width: 639px) {
  /* no column narrower than its longest word: "Shorekeeper" ran into the next name at 360 px */
  .mx-card__members {
    grid-template-columns: repeat(3, minmax(min-content, 1fr));
    column-gap: 0.25rem;
  }
  .mx-member {
    flex-direction: column;
    gap: 0.25rem;
  }
  /* "no echoes yet" ran over the neighbour's figures and out of the card at 360 px */
  .mx-member .plus-tag {
    max-width: 100%;
    white-space: normal;
  }
}
</style>
