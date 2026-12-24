<template>
  <section class="flex flex-col gap-4" data-test-toa-plan>
    <!-- the answer: the crests in reach -->
    <div class="plus-stats">
      <StatTile label="Crests you reach" :unit="`of ${plan.maxCrests}`" :meter="plan.crests / plan.maxCrests" :sub="paced ? 'at your own pace' : 'when played perfectly'">
        <span data-test-toa-plan-crests>{{ plan.crests }}</span>
      </StatTile>
      <StatTile label="Stages with a team" :value="timedFilled + spareFilled" :unit="`of ${timedTotal + spareTotal}`" :meter="(timedFilled + spareFilled) / (timedTotal + spareTotal)" :sub="`nobody over ${vigor} Vigor`" />
    </div>
    <!-- the times of somebody without echoes are a standard build's, as on Matrix plan -->
    <p v-if="standIns?.length" class="plan-note" data-test-toa-plan-stand-ins>
      <b>No echoes yet:</b> {{ list(standIns.map((k) => characterShortName(k))) }} {{ standIns.length === 1 ? "wears" : "wear" }} none, so these times count a standard build for {{ standIns.length === 1 ? "that resonator" : "them" }}. <RouterLink to="/build-team" class="plus-link">Build my team</RouterLink> picks real ones.
    </p>
    <p v-if="luck" class="plan-note" data-test-toa-plan-luck>
      <b>Crit luck:</b>
      <template v-if="luck.all !== null"> every planned crest lands together in <b class="plus-num whitespace-nowrap">{{ chanceText(luck.all) }}</b> of tries; a</template
      ><template v-else> a</template> try earns about <b class="plus-num">{{ luck.expected.toFixed(1) }}</b> of {{ plan.maxCrests }} crests on average{{ paced ? ", at your pace" : "" }}.
    </p>
    <p v-if="plan.exhausted" class="plan-note">There were too many combinations to try them all: this is the best plan found, maybe not the best there is.</p>

    <!-- one step from another crest: the most useful thing to act on -->
    <section v-if="misses.length" class="plus-card plan-near" aria-label="Close to one more crest" data-test-toa-near-misses>
      <h3 class="plan-h3">Close to one more crest</h3>
      <ul>
        <li v-for="m in misses" :key="m.stageId">
          <b>{{ floorLabel(m.stageId) }}:</b> {{ optionLabel(m.option) }} needs <b class="plus-num">{{ m.faster.toFixed(1) }}s</b> less for crest {{ m.crest }}.
        </li>
      </ul>
    </section>

    <!-- the 12 stages, tower by tower -->
    <SectionHead title="The plan, tower by tower">
      <template v-if="hasClears" #actions>
        <label class="plan-pace" :title="paceHelp">
          <input :checked="usePace" type="checkbox" class="toggle toggle-sm toggle-primary" data-test-toa-use-pace @change="$emit('update:usePace', ($event.target as HTMLInputElement).checked)" />
          Plan at my pace
        </label>
      </template>
    </SectionHead>
    <div class="plan-towers grid gap-3 items-start">
      <div v-for="t in season.towers" :key="t.id" class="plus-card plan-tower" :data-test-toa-plan-tower="t.id">
        <div class="flex flex-col gap-2">
          <h3 class="plan-h3 flex items-center gap-2">
            {{ t.name }}
            <span class="plan-crests plus-num">{{ towerCrests(t.id) }} of {{ t.floors.length * 3 }}<span class="toa-star text-warning" aria-hidden="true"> ★</span><span class="sr-only"> crests</span></span>
          </h3>
          <ol class="flex flex-col divide-y divide-base-300">
            <!-- phones: floor, portraits, time and crests on one line, the names on their own full-width line below -->
            <!-- phones: gaps of 0.375rem, so the kill time keeps its room inside the shared 1rem page gutter at 360 px / 130 % -->
            <li v-for="f in t.floors" :key="f.id" class="py-2 flex flex-wrap sm:flex-nowrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 min-w-0" :data-test-toa-stage="f.id">
              <div class="w-10 sm:w-12 shrink-0 leading-tight">
                <div class="text-sm font-semibold">F{{ f.floor }}</div>
                <div class="text-[0.7rem] opacity-70 tabular-nums">{{ f.cost }} Vigor</div>
              </div>
              <template v-if="stageOf(f.id)?.members.length">
                <ToaPortraits :keys="stageOf(f.id)!.members" :main="mainOf(f.id)" size="2rem" />
                <div class="min-w-0 flex-1 leading-tight max-sm:order-last max-sm:basis-full max-sm:pl-12">
                  <RouterLink v-if="cueOf(f.id)" :to="cueOf(f.id)!" class="plan-team plus-link" :aria-label="`Cue card: ${teamLabel(stageOf(f.id)!.members, mainOf(f.id))}`" data-test-toa-stage-cue>{{ teamLabel(stageOf(f.id)!.members, mainOf(f.id)) }}</RouterLink>
                  <div v-else class="plan-team">{{ teamLabel(stageOf(f.id)!.members, mainOf(f.id)) }}</div>
                  <div class="text-[0.75rem] opacity-70 truncate max-sm:hidden">{{ stageNote(f.id) }}</div>
                </div>
                <div class="sm:hidden flex-1 min-w-0 text-right tabular-nums text-[0.7rem] opacity-70 truncate" data-test-toa-stage-note>{{ stageNote(f.id) }}</div>
              </template>
              <div v-else class="min-w-0 flex-1 text-sm opacity-60">{{ f.hp ? "no team left with the Vigor" : "nobody left with the Vigor" }}</div>
              <div class="shrink-0 flex flex-col items-end leading-tight">
                <!-- phones: Figtree has no ★, so its width is whatever the device falls back to (0.6 em to a full 1 em); this size leaves the kill time room even at 1 em -->
                <div class="text-sm max-sm:text-[0.7rem] tabular-nums" :class="(stageOf(f.id)?.crests ?? 0) ? 'toa-star text-warning' : 'text-error'" :data-test-toa-stage-crests="stageOf(f.id)?.crests ?? 0">
                  {{ "★".repeat(stageOf(f.id)?.crests ?? 0) }}<span class="opacity-[.3]">{{ "★".repeat(3 - (stageOf(f.id)?.crests ?? 0)) }}</span><!-- not opacity-30: see ToaFloorCard's crests -->
                </div>
                <!-- phones: "of runs" on its own line, so the column stays as narrow as the stars and the kill time beside it shows -->
                <div
                  v-if="stageChance(f.id) !== null"
                  class="text-[0.65rem] tabular-nums opacity-80 text-right sm:whitespace-nowrap"
                  :title="`The chance a run earns these ${stageOf(f.id)?.crests} crests (crit luck${paced ? ', at your pace' : ''})`"
                  :data-test-toa-stage-chance="f.id"
                >
                  <span class="sr-only">chance of {{ stageOf(f.id)?.crests }} crests: </span><span class="whitespace-nowrap">{{ chanceText(stageChance(f.id)) }}</span><span aria-hidden="true" class="max-sm:block"> of runs</span>
                </div>
              </div>
            </li>
          </ol>
        </div>
      </div>
    </div>

    <!-- what else a player may ask of the plan -->
    <div class="plan-folds">
      <Fold title="If a team is not free">
        <ul class="plan-list" data-test-toa-alternatives>
          <li v-for="a in alternatives.slice(0, 6)" :key="a.stageId">
            <b>{{ floorLabel(a.stageId) }}</b> without {{ optionLabel(a.without) }}:
            {{ a.crestDelta === 0 ? "same crests" : `${MINUS}${Math.abs(a.crestDelta)} ${Math.abs(a.crestDelta) === 1 ? "crest" : "crests"}` }}, {{ a.secondsDelta >= 0 ? "+" : MINUS }}{{ Math.abs(a.secondsDelta).toFixed(1) }}s. {{ replacement(a) }}
          </li>
          <li v-if="!alternatives.length">No timed stage has a team.</li>
        </ul>
      </Fold>
      <Fold title="Vigor left" :note="`of ${vigor} each`">
        <div class="flex flex-wrap gap-1.5" data-test-toa-vigor-left>
          <span v-for="v in vigorLeft" :key="v.pool" class="flex items-center gap-1.5 rounded-full bg-base-200 pl-0.5 pr-2 py-0.5" :title="`${v.name}: ${v.left} of ${vigor} Vigor left`">
            <ToaPortraits :keys="[v.key]" size="1.5rem" />
            <span class="text-xs">{{ v.name }} <b class="plus-num">{{ v.left }}</b></span>
          </span>
        </div>
      </Fold>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ (/endgame): the Vigor-legal plan for all 12 Hazard Zone stages (vigorPlan.ts) — crests out of 36,
// each tower's floors with the team seated, Vigor left per resonator, what the plan gives up without a pick, and the
// picked teams close to one more crest.
import { computed } from "vue";
import { getCharacterRosterDisplayName } from "../../characters/characters";
import { characterShortName, teamLabel } from "../display/names";
import { MINUS } from "../display/format";
import { rotationLinkOf } from "../teamLinks/teamLinks";
import Fold from "../ui/Fold.vue";
import SectionHead from "../ui/SectionHead.vue";
import StatTile from "../ui/StatTile.vue";
import { clockText } from "./crests";
import { floorLabel, type ToaSeason } from "./toaData";
import type { CandidateTeam } from "./toaRun";
import { vigorPool, type Plan, type PlanAlternative, type PlanOption } from "./vigorPlan";
import ToaPortraits from "./ToaPortraits.vue";
import type { FloorResult } from "./toaRun";
import { planLuck, plannedChance } from "../critLuck/floorOdds";
import { chanceText } from "../critLuck/format";

const props = defineProps<{
  season: ToaSeason;
  plan: Plan;
  /** app keys the plan times on a standard build, because they wear no echoes */
  standIns?: readonly string[];
  alternatives: PlanAlternative[];
  misses: Array<{ stageId: string; option: PlanOption; crest: number; faster: number }>;
  candidates: CandidateTeam[];
  /** every team's result on every timed floor (their crit-luck odds) */
  results?: FloorResult[];
  /** the pace the plan scaled each team by, when it did */
  paceOf?: (teamId: string) => number | null;
  usePace: boolean;
  hasClears: boolean;
  vigor: number;
}>();
defineEmits<{ "update:usePace": [value: boolean] }>();

const list = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? ""));
const byStage = computed(() => new Map(props.plan.assignments.map((a) => [a.stageId, a])));
const stageOf = (id: string) => byStage.value.get(id);
const teams = computed(() => new Map(props.candidates.map((c) => [c.id, c])));
const mainOf = (id: string): string | null => {
  const o = stageOf(id)?.option;
  return o ? teams.value.get(o.id)?.mainDps ?? null : null;
};
/** the seated team's own rotation, line by line; a spare team on a low floor has none to show */
const cueOf = (id: string): string | null => {
  const team = teams.value.get(stageOf(id)?.option?.id ?? "");
  return team ? rotationLinkOf(team) : null;
};
const nameOf = (k: string): string => getCharacterRosterDisplayName(k);
/** a plan option as every plus page names a team (main DPS first, short names) */
const optionLabel = (o: { id: string; members: string[] }): string => teamLabel(o.members, teams.value.get(o.id)?.mainDps);
const paced = computed(() => props.usePace && props.hasClears);
const timedTotal = computed(() => props.plan.assignments.filter((a) => a.timed).length);
const timedFilled = computed(() => props.plan.assignments.filter((a) => a.timed && a.option).length);
const spareTotal = computed(() => props.plan.assignments.filter((a) => !a.timed).length);
const spareFilled = computed(() => props.plan.assignments.filter((a) => !a.timed && a.members.length).length);
const towerCrests = (towerId: string): number => props.plan.assignments.filter((a) => a.stageId.startsWith(`${towerId}-`)).reduce((n, a) => n + a.crests, 0);
const vigorLeft = computed(() => {
  const keyOf = new Map<string, string>();
  for (const a of props.plan.assignments) for (const k of a.members) if (!keyOf.has(vigorPool(k))) keyOf.set(vigorPool(k), k);
  return Object.entries(props.plan.vigorLeft)
    .map(([pool, left]) => {
      const key = keyOf.get(pool) ?? pool;
      return { pool, key, left, name: pool === "Rover" ? "Rover" : nameOf(key) };
    })
    .sort((a, b) => a.left - b.left || (a.name < b.name ? -1 : 1));
});
/** under a seated stage: the kill time (perfect or at the player's pace, as the crests tile says) or "any team" */
const stageNote = (id: string): string => {
  const s = stageOf(id);
  if (!s) return "";
  if (s.timed) return clockText(s.option?.seconds ?? null);
  return `any team${s.shortHanded ? ", short-handed" : ""}`;
};
const goalsOf = computed(() => new Map(props.season.towers.flatMap((t) => t.floors.map((f) => [f.id, f.goals] as const))));
const resultOf = (stageId: string, teamId: string): FloorResult | undefined => props.results?.find((r) => r.floorId === stageId && r.teamId === teamId);
const paceOfTeam = (teamId: string): number => (paced.value ? props.paceOf?.(teamId) ?? 1 : 1);
/** the chance the seated team earns the crests planned for its stage (crit luck), null where there is none to give */
const stageChance = (stageId: string): number | null => {
  const s = stageOf(stageId);
  if (!s?.timed || !s.option) return null;
  return plannedChance(goalsOf.value.get(stageId) ?? [], s.crests, resultOf(stageId, s.option.id)?.odds, paceOfTeam(s.option.id));
};
const luck = computed(() =>
  props.results
    ? planLuck(
        props.plan.assignments.map((a) => ({
          goals: goalsOf.value.get(a.stageId) ?? [],
          crests: a.crests,
          odds: a.option ? resultOf(a.stageId, a.option.id)?.odds : null,
          pace: a.option ? paceOfTeam(a.option.id) : 1,
          timed: a.timed,
        })),
      )
    : null,
);
const replacement = (a: PlanAlternative): string => {
  const now = a.plan.assignments.find((x) => x.stageId === a.stageId);
  return now?.option ? `${optionLabel(now.option)} would take it.` : "It would stay empty.";
};
const paceHelp = "Scales each team's time by your own logged clear; teams without one by the middle one of yours. Log clears under Calibrate.";
</script>

<style scoped>
.plan-h3 {
  font-size: var(--plus-fs-body, 0.95rem);
  font-weight: 650;
}
.plan-note {
  max-width: 75ch;
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.75);
}
.plan-near {
  padding: 0.65rem 0.8rem;
}
.plan-near ul,
.plan-list {
  display: grid;
  gap: 0.35rem;
  margin-top: 0.25rem;
  font-size: var(--plus-fs-body, 0.9rem);
  line-height: 1.4;
}
.plan-crests {
  margin-inline-start: auto;
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 500;
  white-space: nowrap;
}
.plan-pace {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  cursor: pointer;
  font-size: var(--plus-fs-body, 0.9rem);
}
.plan-team {
  display: block;
  overflow-wrap: break-word;
  font-size: 0.875rem;
}
a.plan-team {
  min-height: 1.5rem;
}
/* the kill time keeps its room beside the stars at 360 px and 130 % text */
@media (max-width: 479.98px) {
  .plan-tower {
    padding: 0.75rem;
  }
}
/* as many towers a row as have room for a team's name at the text size of the reader: three from 1024 px on left it about
   60 px there, and beside the docked assistant (shell/askDock.ts) 90, and it broke inside a word ("Aeme / ath"). Below
   that they stay under each other: two and a hole put the names on two and three lines */
@media (min-width: 1024px) {
  .plan-towers {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  }
}
.plan-folds {
  display: grid;
  gap: 0.35rem;
}
/* light themes: DaisyUI's warning yellow is near-invisible on white — a darker amber for the crest stars (a plain
   descendant selector: `:global(html…) .x` compiles to `html[…]` alone and turned the whole site amber) */
html[data-theme-style="light"] .toa-star {
  color: var(--wt-text-wa, #d97706); /* a11y.css: #d97706 was 2.95 : 1 on light, 2.7 on nord */
}
</style>
