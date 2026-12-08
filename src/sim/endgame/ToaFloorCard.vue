<template>
  <article class="toa-floor min-w-0 card bg-base-100 border border-base-300 shadow-sm" :class="{ 'opacity-60 grayscale-[35%]': stale }" :data-test-toa-floor="floor.id">
    <div class="card-body p-3 sm:p-4 gap-3">
      <!-- title -->
      <header class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <div class="text-[0.7rem] font-semibold uppercase tracking-wider opacity-60">{{ towerName }}</div>
          <h3 class="text-lg font-bold leading-tight">Floor {{ floor.floor }}</h3>
        </div>
        <div class="flex flex-wrap justify-end gap-1 text-xs">
          <span class="badge badge-ghost badge-sm tabular-nums" title="enemy level">Lv {{ floor.level }}</span>
          <span class="badge badge-ghost badge-sm tabular-nums" :title="`each resonator spends ${floor.cost} Vigor here (check in game)`" data-test-toa-vigor>{{ floor.cost }} Vigor</span>
        </div>
      </header>

      <!-- enemies -->
      <div class="grid grid-cols-2 gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:items-center">
        <!-- phones: two columns; a last enemy alone on its row takes the whole row (a boss's long name, unbroken) -->
        <div
          v-for="(e, ei) in floor.enemies"
          :key="e.name"
          class="flex items-center gap-2 min-w-0"
          :class="{ 'col-span-2': ei === floor.enemies.length - 1 && floor.enemies.length % 2 === 1 }"
          :data-test-toa-enemy="e.name"
        >
          <span class="toa-enemy" :class="{ 'toa-enemy--boss': e.class === 'Overlord' || e.class === 'Calamity' }">
            <img v-if="info(e.name)?.imageUrl && !broken[e.name]" :src="info(e.name)!.imageUrl" :alt="e.name" loading="lazy" decoding="async" @error="broken[e.name] = true" />
            <span v-else class="text-xs font-bold opacity-70">{{ e.name.charAt(0) }}</span>
          </span>
          <span class="min-w-0 leading-tight">
            <span class="block text-[0.8rem] sm:text-sm font-medium line-clamp-2 break-words">{{ e.name }}<span v-if="e.count > 1" class="opacity-60"> ×{{ e.count }}</span></span>
            <span v-if="e.hp" class="block text-xs opacity-60 tabular-nums">{{ compact(e.hp) }} HP</span>
          </span>
        </div>
      </div>

      <!-- HP and what the enemy resists -->
      <div v-if="!floor.hp" class="flex flex-col gap-0.5" data-test-toa-hp-pending>
        <span class="text-base font-bold leading-tight">HP not published yet</span>
      </div>
      <div v-else class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span class="text-2xl font-bold tabular-nums leading-none" data-test-toa-hp>{{ compact(floor.hp ?? 0) }}</span>
        <span class="text-xs opacity-70" data-test-toa-hp-source>HP{{ floor.hpType === "adjusted" ? " (adjusted)" : "" }}{{ floor.hpSource === "game" ? " · from the game's data" : "" }}</span>
        <span
          v-if="multi"
          class="badge badge-outline badge-sm"
          :title="estimateText"
          data-test-toa-estimate
          >estimate · waves summed</span
        >
      </div>
      <p v-if="floor.hp && floor.hpOther" class="text-xs leading-snug opacity-80 -mt-1" data-test-toa-hp-other>
        The {{ floor.hpOther.source === "game" ? "game's data" : "HP sheet" }} gives this floor {{ compact(floor.hpOther.hp) }} HP: the two sources differ here, and the kill times use {{ compact(floor.hp) }}.
      </p>
      <div class="flex flex-col gap-1" data-test-toa-res>
        <div class="text-[0.7rem] font-semibold uppercase tracking-wider opacity-60" data-test-toa-res-caption>Enemy RES <span class="normal-case font-normal tracking-normal">· lower takes more damage</span></div>
        <div v-for="(seg, si) in resLines" :key="si" class="flex flex-wrap items-center gap-1">
          <span v-if="resLines.length > 1" class="text-[0.7rem] opacity-60 w-full sm:w-auto sm:mr-1">{{ si === 0 ? "" : "then " }}{{ seg.label }}</span>
          <span
            v-for="r in seg.res"
            :key="r.el"
            class="toa-res"
            :class="{ 'toa-res--low': r.v <= 0, 'toa-res--high': r.v >= 40 }"
            :title="`${r.el} RES ${r.v}% (${seg.label}: its own plus the floor's)`"
          >
            <span v-if="elementIcon(r.el)" class="toa-res__icon"><img :src="elementIcon(r.el)!" alt="" /></span>
            <span class="sr-only">{{ r.el }} RES</span>
            <span class="tabular-nums">{{ r.v }}%</span>
          </span>
        </div>
      </div>

      <!-- effects: hover for the note, or tap a chip (phones have no hover) to open it under the chips -->
      <div class="flex flex-col gap-1.5" data-test-toa-effects>
        <div class="flex flex-wrap gap-1">
          <button
            v-for="c in chips"
            :key="c.key"
            type="button"
            class="toa-chip"
            :class="[c.fidelity === 'none' ? 'toa-chip--off' : c.fidelity === 'approx' ? 'toa-chip--approx' : 'toa-chip--on', { 'toa-chip--open': openChip === c.key }]"
            :title="`${FIDELITY[c.fidelity]} — ${c.note}\n\nIn game: ${c.text}`"
            :aria-expanded="openChip === c.key"
            :data-test-toa-effect="c.fidelity"
            @click="openChip = openChip === c.key ? null : c.key"
          >
            {{ c.label }}<span v-if="c.fidelity === 'approx'" class="opacity-70">≈</span>
          </button>
        </div>
        <div v-if="chipOpen" class="rounded-box bg-base-200/70 px-2.5 py-1.5 text-xs leading-snug" data-test-toa-effect-note>
          <div><b>{{ FIDELITY[chipOpen.fidelity] }}</b> — {{ chipOpen.note }}</div>
          <div class="opacity-70 mt-0.5">In game: “{{ chipOpen.text }}”</div>
        </div>
      </div>

      <!-- crest goals -->
      <div class="grid grid-cols-3 gap-1 text-center" data-test-toa-goals>
        <div v-for="(g, i) in sortedGoals" :key="i" class="rounded-box bg-base-200/70 px-1 py-1">
          <div class="toa-star text-warning leading-none text-sm" aria-hidden="true">{{ "★".repeat(i + 1) }}</div>
          <div class="text-xs tabular-nums mt-0.5"><template v-if="g"><b>≥{{ g }} s</b><span class="opacity-60"> left</span></template><b v-else>Clear</b></div>
          <div class="text-[0.65rem] opacity-60 tabular-nums">by {{ clockText(300 - g) }}</div>
        </div>
      </div>

      <!-- teams -->
      <div class="border-t border-base-300 pt-2">
        <div v-if="!floor.hp" class="text-sm opacity-70 py-2" data-test-toa-teams-pending>Your teams are timed here once the floor's HP is published.</div>
        <div v-else-if="!hasAccount" class="text-sm opacity-70 py-2">Import your account to see which of your teams clear it.</div>
        <div v-else-if="running && !rows.length" class="flex flex-col gap-2 py-1" aria-busy="true">
          <div v-for="n in 3" :key="n" class="flex items-center gap-2">
            <div class="skeleton size-8 rounded-full shrink-0"></div>
            <div class="skeleton h-3 flex-1"></div>
            <div class="skeleton h-3 w-10"></div>
          </div>
        </div>
        <div v-else-if="!rows.length" class="text-sm opacity-70 py-2">No team timed yet.</div>
        <ol v-else class="flex flex-col gap-2.5" data-test-toa-teams>
          <li v-for="(r, i) in shown" :key="r.team.id" class="toa-team" :data-test-toa-team="r.team.id">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-4 text-xs opacity-50 tabular-nums text-right shrink-0 max-sm:hidden">{{ i + 1 }}</span>
              <ToaPortraits :keys="r.team.appKeys" :main="r.team.mainDps" size="2rem" />
              <div class="min-w-0 flex-1 leading-tight">
                <!-- whole on a phone: the row opens nothing, so a name or a figure cut here can't be read anywhere ("Aemeath · Mornye +…", "your team · 36…" at 360 px / 130 %) -->
                <div class="text-[0.8rem] sm:text-sm font-medium sm:line-clamp-2 break-words" :title="gearText(r.team)">{{ shortNames(r.team) }}</div>
                <div class="toa-sub text-[0.7rem] sm:truncate">
                  <span v-if="r.team.saved" class="badge badge-primary badge-sm font-semibold" data-test-toa-your-team>your team</span>{{ r.team.saved ? " " : "" }}{{ compact(r.team.dps) }} DPS<span v-if="r.result.dps" class="max-sm:hidden"> · {{ compact(r.result.dps) }} on this floor</span>
                </div>
                <p v-if="r.team.warning" class="toa-team__warning" role="note" data-test-toa-team-warning>{{ warningLine(r.team.warning, r.team.warningFloor) }}</p>
              </div>
              <div class="text-right shrink-0 leading-tight">
                <div class="font-bold tabular-nums" :class="r.result.error ? 'opacity-50' : ''" data-test-toa-kill>
                  <template v-if="r.result.error"><span :title="r.result.error">—</span></template>
                  <template v-else>{{ r.result.seconds === null ? ">5:00" : clockText(r.result.seconds) }}</template>
                </div>
                <div class="toa-crests" :class="`toa-crests--c${r.result.crests}`" :title="`${r.result.crests} of 3 crests`" :data-test-toa-crests="r.result.crests">
                  <!-- opacity-[.25], not opacity-25: a11y.css floors the utility for text, and here the dim is the count (★★★ at 1 of 3) -->
                  <span v-for="n in 3" :key="n" :class="n <= r.result.crests ? '' : 'opacity-[.25]'">★</span>
                </div>
              </div>
            </div>
            <div class="sm:pl-6 mt-1">
              <ToaTimeBar :goals="floor.goals" :seconds="r.result.seconds" :crests="r.result.crests" :fight-seconds="r.result.fightSeconds" :you="youOf(r.team.id)" />
              <div v-if="r.result.extrapolated || youOf(r.team.id) !== null || r.result.error" class="flex flex-wrap gap-x-2 text-[0.7rem] mt-0.5">
                <span v-if="r.result.error" class="text-error">engine: {{ r.result.error }}</span>
                <span v-if="r.result.extrapolated" class="opacity-60" title="Past the end of Riley's run (the opener and 3 loops): extrapolated at the last loop's DPS" data-test-toa-extrapolated>extrapolated</span>
                <span v-if="youOf(r.team.id) !== null" class="opacity-80">you: <b class="tabular-nums">{{ clockText(youOf(r.team.id)) }}</b> <span class="opacity-60">({{ paceText(r.team.id) }})</span></span>
              </div>
              <!-- crit luck: each hit crits or not, so a run lands a little either side of the sim's average kill -->
              <template v-if="luck.get(r.team.id)">
                <div v-for="line in luck.get(r.team.id)" :key="line.key" class="toa-odds" :data-test-toa-odds="line.key === 'sim' ? r.team.id : undefined" :data-test-toa-odds-pace="line.key === 'pace' ? r.team.id : undefined">
                  <span class="toa-odds__lead">{{ line.lead }}</span>
                  <span v-if="line.odds.sure">every crest in more than 99 runs in 100</span>
                  <span v-else-if="line.odds.hopeless">no clear, even on a lucky run (under 1 in 100)</span>
                  <template v-else>
                    <span v-if="floor.goals.length && Math.min(...floor.goals) > 0" class="toa-odds__part" data-test-toa-odds-clear>clears in <b class="tabular-nums">{{ line.odds.clearText }}</b> of runs</span>
                    <span v-for="c in line.odds.crests" :key="c.crest" class="toa-odds__part" :data-test-toa-odds-crest="c.crest">
                      <span class="toa-odds__stars" aria-hidden="true">{{ "★".repeat(c.crest) }}</span><span class="sr-only">{{ c.crest }} {{ c.crest === 1 ? "crest" : "crests" }}{{ c.goal === 0 ? " (clear)" : "" }}:</span>
                      <b class="tabular-nums">{{ c.text }}</b>
                    </span>
                  </template>
                  <span v-if="line.odds.range && !line.odds.hopeless" class="toa-odds__range" data-test-toa-odds-range>8 runs in 10 finish {{ rangeText(line.odds.range) }}</span>
                </div>
              </template>
              <!-- the same row elsewhere: its rotation, and its own page on Riley's table (src/sim/teamLinks/) -->
              <div class="toa-team__links" :data-test-toa-team-links="r.team.id">
                <RouterLink :to="rotationLinkOf(r.team)" class="link link-primary" data-test-toa-team-rotation>Rotation</RouterLink>
                <RouterLink :to="rankingsLinkOf(r.team.rowKey)" class="link link-primary" data-test-toa-team-rankings>Team rankings</RouterLink>
              </div>
            </div>
          </li>
        </ol>
        <button v-if="rows.length > top" type="button" class="btn btn-ghost btn-xs mt-2 w-full" :data-test-toa-more="floor.id" @click="open = !open">
          {{ open ? "Show the top 3" : `All ${rows.length} teams` }}
        </button>
        <!-- Wuthering Tools+ AI: this floor's verdict, explained by Claude with the floor and the timed teams attached -->
        <div v-if="rows.length && !running" class="flex justify-end mt-1.5">
          <ExplainButton :request="explainRequest" :what="`the clear check for ${towerName} floor ${floor.floor}`" :test-id="`toa:${floor.id}`" size="xs" label="Explain this floor" />
        </div>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
// Wuthering Tools+ (/endgame): one timed floor — enemies, HP, what it resists, its effects (solid = modelled, outlined =
// not, ≈ approximated; the game's wording in the tooltip), crest goals, and the account's best teams on it.
import { rankingsLinkOf, rotationLinkOf } from "../teamLinks/teamLinks";
import { computed, reactive, ref } from "vue";
import { characterElementsSetImageMap, getCharacterRosterDisplayName } from "../../characters/characters";
import { teamLabel } from "../display/names";
import { clockText } from "./crests";
import { ELEMENTS } from "./effects";
import { countsKnown, enemyInfo, floorChips, multiEnemy, resSegments, type ToaFloor } from "./toaData";
import type { CandidateTeam, FloorResult } from "./toaRun";
import { warningLine } from "../engine/rileyRun";
import ToaPortraits from "./ToaPortraits.vue";
import ToaTimeBar from "./ToaTimeBar.vue";
import ExplainButton from "../ai/explain/ExplainButton.vue";
import { explainToaFloor } from "../ai/explain/explainPayloads";
import { floorOdds, type FloorOdds } from "../critLuck/floorOdds";

const props = withDefaults(
  defineProps<{
    floor: ToaFloor;
    towerName: string;
    rows: Array<{ result: FloorResult; team: CandidateTeam }>;
    hasAccount: boolean;
    running?: boolean;
    stale?: boolean;
    /** the player's own pace per team (a logged clear), null where none */
    paceOf?: (teamId: string) => number | null;
    top?: number;
  }>(),
  { running: false, stale: false, paceOf: () => null, top: 3 },
);

const open = ref(false);
const broken = reactive<Record<string, boolean>>({});
const info = enemyInfo;
const shown = computed(() => (open.value ? props.rows : props.rows.slice(0, props.top)));
const chips = computed(() => floorChips(props.floor));
const FIDELITY = { exact: "Modelled", approx: "Modelled (approximation)", none: "Not modelled" } as const;
const openChip = ref<string | null>(null);
const chipOpen = computed(() => chips.value.find((c) => c.key === openChip.value) ?? null);
const segments = computed(() => resSegments(props.floor));
const multi = computed(() => multiEnemy(props.floor));
/** the estimate badge's tooltip: the sheet counts every enemy, the game's data lists each kind of enemy once */
const estimateText = computed(() =>
  countsKnown(props.floor)
    ? `Estimate: the waves are summed as one HP pool, each group of identical enemies counted once (as the sheet's adjusted HP assumes AoE). Every enemy counted: ${(props.floor.hpRaw ?? 0).toLocaleString()} HP.`
    : "Estimate: the waves are summed as one HP pool, each kind of enemy counted once. The game's data lists each kind of enemy once and does not say how many of them the floor fields.",
);
const sortedGoals = computed(() => [...props.floor.goals].sort((a, b) => a - b));
/** each HP segment's RES (one line unless two bosses resist differently), the weakest elements first */
const resLines = computed(() =>
  segments.value.map((seg) => ({
    label: seg.names[seg.names.length - 1]!,
    res: ELEMENTS.filter((el) => el !== "Physical")
      .map((el) => ({ el, v: seg.res[el] }))
      .sort((a, b) => a.v - b.v || ELEMENTS.indexOf(a.el) - ELEMENTS.indexOf(b.el)),
  })),
);

const explainRequest = () =>
  explainToaFloor({
    floor: props.floor,
    towerName: props.towerName,
    rows: props.rows,
    res: resLines.value,
    effects: chips.value.map((c) => ({ label: c.label, fidelity: c.fidelity, text: c.text })),
    paceOf: props.paceOf,
  });
const elementIcon = (el: string): string | null => characterElementsSetImageMap[el] ?? null;
const compact = (n: number): string =>
  n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(Math.round(n));
const shortNames = (t: CandidateTeam): string => teamLabel(t.appKeys, t.mainDps);
const gearText = (t: CandidateTeam): string =>
  t.members.map((m) => `${getCharacterRosterDisplayName(m.appKey)} S${m.sequence} · ${m.weapon} R${m.refinement}`).join("\n");
const youOf = (teamId: string): number | null => {
  const pace = props.paceOf(teamId);
  const r = props.rows.find((x) => x.team.id === teamId)?.result;
  return pace && r?.seconds ? r.seconds * pace : null;
};
const paceText = (teamId: string): string => {
  const p = props.paceOf(teamId);
  return p ? `×${p.toFixed(2)} the sim` : "";
};
/** a team row's crit luck: at the sim's speed (beside its verdict), and at the player's own pace where they logged one */
type LuckLine = { key: "sim" | "pace"; lead: string; odds: FloorOdds };
const luckOf = (r: { result: FloorResult; team: CandidateTeam }): LuckLine[] => {
  const lines: LuckLine[] = [];
  const sim = r.result.error ? null : floorOdds(props.floor.goals, r.result.odds);
  if (sim) lines.push({ key: "sim", lead: "Crit luck:", odds: sim });
  const pace = props.paceOf(r.team.id);
  const mine = pace && !r.result.error ? floorOdds(props.floor.goals, r.result.odds, pace) : null;
  if (mine) lines.push({ key: "pace", lead: "At your pace:", odds: mine });
  return lines;
};
const luck = computed(() => new Map(shown.value.map((r) => [r.team.id, luckOf(r)])));
/** "in 0:15–0:16", "at about 0:15" */
const rangeText = ([lo, hi]: [number, number]): string => {
  const a = clockText(lo), b = clockText(hi);
  return a === b ? `at about ${a}` : `in ${a}–${b}`;
};
</script>

<style scoped>
/* wuwa_calc's warning on the team's row (his 20c7af0): the figures stand, the rotation cannot be funded as listed */
.toa-team__warning {
  margin: 0.2rem 0 0;
  padding-left: 0.4rem;
  border-left: 3px solid oklch(var(--wa));
  font-size: 0.7rem;
  line-height: 1.35;
  color: oklch(var(--bc) / 0.85);
  overflow-wrap: anywhere;
}
.toa-team__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1rem;
  font-size: 0.75rem;
}
.toa-team__links > a {
  display: inline-flex;
  align-items: center;
  min-height: 1.75rem;
}
@media (pointer: coarse) {
  .toa-team__links > a {
    min-height: 2.75rem;
  }
}
/* a team row's second line: secondary text by colour, not opacity, so the "your team" badge in it keeps its own contrast */
.toa-sub {
  color: oklch(var(--bc) / 0.72);
}
.toa-enemy {
  display: inline-flex;
  width: 2.25rem;
  height: 2.25rem;
  flex: none;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 0.6rem;
  background: oklch(var(--b2));
  border: 1px solid oklch(var(--b3));
}
.toa-enemy--boss {
  border-color: oklch(var(--er) / 0.55);
}
.toa-enemy img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.toa-res {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.05rem 0.4rem;
  border-radius: 9999px;
  font-size: 0.72rem;
  background: oklch(var(--b2));
  color: oklch(var(--bc) / 0.8);
}
.toa-res__icon {
  display: inline-flex;
  width: 1rem;
  height: 1rem;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  /* the element glyphs are white: a dark disc keeps them legible on light themes */
  background: oklch(0.32 0.02 260);
}
.toa-res__icon img {
  width: 0.8rem;
  height: 0.8rem;
}
.toa-res--low {
  background: oklch(var(--su) / 0.16);
  color: oklch(var(--bc));
  font-weight: 600;
}
.toa-res--high {
  background: oklch(var(--er) / 0.12);
  /* the chip's 0.8 ink read 4.4 : 1 on this red fill (dark) */
  color: oklch(var(--bc) / 0.9);
}
.toa-crests {
  display: inline-flex;
  gap: 1px;
  margin-top: 1px;
  font-size: 1rem;
  line-height: 1;
  color: oklch(var(--wa));
}
.toa-crests--c0 {
  color: oklch(var(--er));
}
/* light themes: DaisyUI's warning yellow is near-invisible on white — a darker amber for the crest stars. Plain
   descendant selector, not `:global(html…) .x`: Vue's scoped compiler turns that into `html[…]` alone and coloured
   every inherited text on the site amber. */
html[data-theme-style="light"] .toa-crests:not(.toa-crests--c0),
html[data-theme-style="light"] .toa-star {
  color: var(--wt-text-wa, #d97706); /* a11y.css: #d97706 was 2.95 : 1 on light, 2.7 on nord */
}
.toa-odds {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.4rem;
  row-gap: 0;
  margin-top: 0.15rem;
  font-size: 0.7rem;
  line-height: 1.35;
  color: oklch(var(--bc) / 0.8);
}
.toa-odds__lead {
  font-weight: 600;
}
.toa-odds__part {
  white-space: nowrap;
}
.toa-odds__stars {
  color: oklch(var(--wa));
  margin-right: 0.15rem;
  letter-spacing: -0.05em;
}
html[data-theme-style="light"] .toa-odds__stars {
  color: #b45309;
}
/* the line's own colour (0.8): at 0.7 the lead and the range read 4.2:1 on the dark card, under AA's 4.5:1 */
.toa-odds__range {
  flex-basis: 100%;
}
.toa-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  max-width: 100%;
  padding: 0.12rem 0.5rem;
  border-radius: 0.5rem;
  font-size: 0.72rem;
  line-height: 1.2;
  text-align: left;
  cursor: pointer;
}
.toa-chip:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 1px;
}
.toa-chip--open {
  box-shadow: 0 0 0 1.5px oklch(var(--p) / 0.7);
}
.toa-chip--on {
  background: oklch(var(--p) / 0.16);
  color: oklch(var(--bc));
  border: 1px solid oklch(var(--bc) / 0.14);
}
.toa-chip--approx {
  background: oklch(var(--p) / 0.09);
  color: oklch(var(--bc));
  border: 1px solid oklch(var(--bc) / 0.14);
}
.toa-chip--off {
  background: transparent;
  color: oklch(var(--bc) / 0.65);
  border: 1px dashed oklch(var(--bc) / 0.35);
}
</style>
