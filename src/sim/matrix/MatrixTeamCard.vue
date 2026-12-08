<template>
  <li class="mx-card card bg-base-100 border border-base-300 shadow-sm" :class="{ 'mx-card--pinned': team.pinned }" :data-test-matrix-team="team.id">
    <div class="card-body p-3 gap-2">
      <div class="flex flex-wrap items-start gap-x-3 gap-y-1">
        <span class="mx-card__rank tabular-nums" aria-hidden="true">{{ rank }}</span>
        <div class="min-w-0 flex-1 basis-40">
          <h3 class="font-bold leading-tight break-words" data-test-matrix-team-name><span class="sr-only">Team {{ rank }}: </span>{{ label }}</h3>
          <div class="flex flex-wrap items-center gap-1 mt-0.5">
            <span v-if="team.pinned" class="badge badge-primary badge-sm" data-test-matrix-team-pinned>pinned</span>
            <span v-if="buffed.length" class="badge badge-ghost badge-sm h-auto min-h-5 py-0.5 whitespace-normal text-left leading-snug" data-test-matrix-team-buff>▲ Matrix Buff: {{ buffed.join(", ") }}</span>
          </div>
        </div>
        <div class="text-right leading-tight max-sm:basis-full max-sm:text-left max-sm:pl-9">
          <div class="text-lg font-bold tabular-nums" data-test-matrix-team-dpr>{{ whole(team.dpr) }}</div>
          <div class="text-[0.7rem] opacity-65 tabular-nums">Avg DPR · {{ percent(share) }} of the plan</div>
        </div>
      </div>

      <div class="mx-share" aria-hidden="true"><span :style="{ width: `${Math.round(share * 1000) / 10}%` }"></span></div>

      <ul class="grid grid-cols-3 gap-2">
        <li v-for="m in members" :key="m.appKey" class="mx-member min-w-0" :data-test-matrix-member="m.appKey">
          <CharacterAvatar :id="m.key" :size="36" dot :ring="m.mainDps ? 'oklch(var(--p))' : null" />
          <div class="min-w-0 leading-tight">
            <div class="text-[0.8rem] font-semibold break-words">{{ m.short }}</div>
            <div class="text-[0.7rem] opacity-70 tabular-nums" :title="m.weaponTitle">S{{ m.sequence }} · R{{ m.refinement }}<span v-if="m.weaponApproximated" title="The weapon you wear is not on Riley's list for this build: a stand-in ran"> ≈</span></div>
            <div class="text-[0.7rem] opacity-70 tabular-nums">{{ percent(m.share) }}<span class="max-sm:hidden"> of the team</span><span class="sm:hidden"> dmg</span></div>
            <div v-if="!m.ownEchoes" class="mx-member__note" title="Nothing of theirs is in your imported echoes, so wuwa_calc ran them on Riley's standard build (ChemX32 substats)" data-test-matrix-member-unbuilt>no echoes yet</div>
          </div>
        </li>
      </ul>

      <p v-if="team.warning" class="mx-card__warning" role="note" data-test-matrix-team-warning>{{ warningLine(team.warning, team.warningFloor) }}</p>

      <div class="flex flex-wrap items-center gap-1.5 pt-1">
        <!-- named with their team: ten cards each have a "Pin"; the label says the state, so no aria-pressed beside it -->
        <button type="button" class="btn btn-xs" :class="team.pinned ? 'btn-primary' : 'btn-outline'" :aria-label="`${team.pinned ? 'Unpin' : 'Pin'} ${label}`" :title="team.pinned ? 'Let the plan decide about this team again' : 'Field this team whatever else changes: the rest is planned around it'" data-test-matrix-pin @click="$emit('pin', team.id)">
          {{ team.pinned ? "Unpin" : "Pin" }}
        </button>
        <button type="button" class="btn btn-xs btn-outline" :aria-label="`Rule out ${label}`" title="Never field this team: the plan finds the next best use of its resonators" data-test-matrix-ban @click="$emit('ban', team.id)">Rule out</button>
        <!-- phones: the two links start their own row -->
        <span class="flex-1 max-sm:basis-full max-sm:h-0"></span>
        <RouterLink :to="rotationTo" class="btn btn-xs btn-ghost max-sm:-ml-2" :aria-label="`Rotation of ${label}`" title="This exact build as a cue card and fight timeline, Matrix Buffs on" data-test-matrix-rotation>Rotation</RouterLink>
        <RouterLink :to="rankingsTo" class="btn btn-xs btn-ghost" :aria-label="`${label} on Team rankings`" title="This team's page on Riley's table: each member's build, stats and part of the damage, and Import into the calculator" data-test-matrix-rankings>Team rankings</RouterLink>
      </div>
    </div>
  </li>
</template>

<script setup lang="ts">
// Wuthering Tools+ (/matrix): one team of the plan — who plays, at which sequence and weapon rank, whose Matrix Buff is
// on, the team's Avg DPR and its share of the plan, and the ways on: pin it, rule it out, open its rotation or
// Riley's table.
import { computed } from "vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterShortName, teamLabel } from "../display/names";
import { accountKeyOf } from "../rankings/rileyNames";
import { rankingsLinkOf, rotationLinkOf } from "../teamLinks/teamLinks";
import { fmtPct } from "../display/format";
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

const keyOf = (appKey: string): string => accountKeyOf(appKey, props.characters as Record<string, any>);
const members = computed(() =>
  props.team.members.map((m) => ({ ...m, key: keyOf(m.appKey), short: characterShortName(keyOf(m.appKey)), weaponTitle: `${m.weapon} R${m.refinement}${m.weaponApproximated ? " (a stand-in for the weapon you wear)" : ""}` })),
);
const main = computed(() => members.value.find((m) => m.mainDps)?.key ?? null);
const label = computed(() => teamLabel(members.value.map((m) => m.key), main.value));
const buffed = computed(() => members.value.filter((m) => m.matrix).map((m) => m.short));
// the row itself on Rotation, and its own page on Riley's table: the one copy of both addresses (teamLinks.ts)
const rotationTo = computed(() => rotationLinkOf(props.team));
const rankingsTo = computed(() => rankingsLinkOf(props.team.rowKey));

const whole = (x: number): string => Math.round(x).toLocaleString("en-US");
const percent = (x: number): string => fmtPct(x, x < 0.1 ? 1 : 0);
</script>

<style scoped>
/* wuwa_calc's warning on the team's row (his 20c7af0): the figures stand, the rotation cannot be funded as listed */
.mx-card__warning {
  margin: 0;
  padding-left: 0.5rem;
  border-left: 3px solid oklch(var(--wa));
  font-size: 0.75rem;
  line-height: 1.4;
  color: oklch(var(--bc) / 0.85);
  overflow-wrap: anywhere;
}
.mx-card--pinned {
  border-color: oklch(var(--p) / 0.6);
}
.mx-card__rank {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 1.6rem;
  height: 1.6rem;
  border-radius: 9999px;
  background: oklch(var(--b3));
  font-size: 0.8rem;
  font-weight: 700;
}
.mx-share {
  height: 0.25rem;
  border-radius: 9999px;
  background: oklch(var(--b3));
  overflow: hidden;
}
.mx-share > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: oklch(var(--p));
}
.mx-member {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
}
.mx-member__note {
  display: inline-block;
  margin-top: 0.1rem;
  padding: 0 0.3rem;
  border-radius: 0.3rem;
  background: oklch(var(--wa) / 0.18);
  color: oklch(var(--bc));
  font-size: 0.65rem;
  font-weight: 600;
  white-space: nowrap;
}
/* phones: the portrait sits above the words, so three members fit a 360 px card at 130 % text */
@media (max-width: 639px) {
  .mx-member {
    flex-direction: column;
    gap: 0.25rem;
  }
}
</style>
