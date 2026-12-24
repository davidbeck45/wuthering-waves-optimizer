<template>
  <details class="mxp" :open="startOpen" data-test-matrix-phase>
    <summary class="mxp__summary">
      <span class="min-w-0">
        <span class="block font-semibold" data-test-matrix-phase-name>This phase: {{ detail.name }} · {{ detail.cycle }}</span>
        <span class="block text-xs opacity-70">
          <template v-if="agentName">Emergency Agent {{ agentName }}</template>
          <template v-else>Emergency Agent not named in the game's data</template>
          · {{ detail.buffs.length }} Matrix {{ detail.buffs.length === 1 ? "Buff" : "Buffs" }} · from the game's data
        </span>
      </span>
    </summary>

    <div class="flex flex-col gap-3 text-sm">
      <p class="text-xs opacity-70 leading-snug">
        Phase {{ running.number }} of {{ running.of }} of this cycle, game version {{ running.version }}. The plan above takes only the Emergency Agent from here: its Matrix Buffs are the simulator's own, and the Power Circuits, ranks and bosses are for reading.
      </p>

      <section>
        <h3 class="mxp__h">Emergency Agent (+1 Vigor)</h3>
        <p v-if="detail.emergency" data-test-matrix-phase-agent>
          <b>{{ agentName }}</b>: {{ detail.emergency.text }}
          <span v-if="!isKnown(detail.emergency.appKey)" class="opacity-70"> Not in this app yet.</span>
          <span v-else-if="planner && !owns(detail.emergency.appKey)" class="opacity-70"> Not on your account, so nobody gets the extra point in the plan.</span>
        </p>
        <p v-else class="opacity-70" data-test-matrix-phase-agent>The game's data names no single resonator for this phase. Set one above if the game shows one.</p>
      </section>

      <section v-if="detail.buffs.length">
        <h3 class="mxp__h">Matrix Buffs this phase</h3>
        <ul class="mxp__list" data-test-matrix-phase-buffs>
          <li v-for="b in shownBuffs" :key="b.appKey" :data-test-matrix-phase-buff="b.appKey">
            <b>{{ nameOf(b.appKey) }}</b>: {{ b.text }}<span v-if="planner && owns(b.appKey)" class="badge badge-sm badge-ghost ml-1 align-middle">yours</span>
          </li>
        </ul>
        <p v-if="unknownCount" class="text-xs opacity-70 mt-1" data-test-matrix-phase-unknown>
          {{ unknownCount }} {{ unknownCount === 1 ? "resonator" : "resonators" }} with a Matrix Buff the app does not have yet.
        </p>
        <ul v-if="disagree.length" class="mxp__list mt-1 text-xs" data-test-matrix-phase-disagree>
          <li v-for="d in disagree" :key="d.appKey" :data-test-matrix-phase-disagree-row="d.appKey">{{ d.text }}</li>
        </ul>
      </section>

      <details v-for="m in detail.modes" :key="m.name" class="mxp__mode" :data-test-matrix-phase-mode="m.name">
        <summary class="mxp__summary mxp__summary--small"><span class="min-w-0">{{ m.name }}<span class="opacity-70 font-normal"> · {{ m.teamLimit ? `at most ${m.teamLimit} teams` : "any number of teams" }}</span></span></summary>
        <div class="flex flex-col gap-3 pt-1">
          <section v-if="m.circuits.length">
            <h4 class="mxp__h">Power Circuits<span v-if="m.circuitPicks" class="font-normal"> (you pick {{ m.circuitPicks }})</span></h4>
            <ul class="mxp__list">
              <li v-for="c in m.circuits" :key="c.name"><b>{{ c.name }}</b>: {{ c.text }}</li>
            </ul>
          </section>
          <section v-if="m.ranks.length">
            <h4 class="mxp__h">Score each rank needs</h4>
            <ul class="mxp__ranks" data-test-matrix-phase-ranks>
              <li v-for="r in m.ranks" :key="r.rank">
                <span class="opacity-70">{{ r.letter ? `Rank ${r.letter}` : `Rank ${r.rank}` }}</span> <b class="tabular-nums">{{ whole(r.score) }}</b>
              </li>
            </ul>
            <p class="text-xs opacity-70 mt-1">From version 4.0 on, stage rewards count the enemy waves you defeat, not this score.</p>
          </section>
          <section v-if="m.waves.length">
            <h4 class="mxp__h">Bosses by round</h4>
            <div v-for="round in roundsOf(m)" :key="round.round" class="mb-2">
              <p class="text-xs font-semibold">Round {{ round.round }} · level {{ round.levels }}</p>
              <ul class="mxp__list">
                <li v-for="w in round.waves" :key="w.wave">
                  {{ w.name }}<span class="opacity-70"> · {{ w.element ?? "attribute not given" }}<template v-if="w.hp"> · HP {{ whole(w.hp) }}</template><template v-if="w.killScore"> · {{ whole(w.killScore) }} points for the kill</template></span>
                </li>
              </ul>
            </div>
          </section>
        </div>
      </details>
    </div>
  </details>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /matrix's card of the phase the game is running (useMatrixPhase): its name and cycle, the
// Emergency Agent, the Matrix Buff holders (the account's first) with the game's own text, and per mode the Power
// Circuits, the score each rank needs and the bosses by round. Everything is the game's data as plain text. Where the
// game's list of Matrix Buff holders and the planner's (Riley's kits, matrixBuffsOf) differ for a resonator on the
// account, the card says so: the planner is not changed.
import { computed } from "vue";
import { fmtInt } from "../display/format";
import type { MatrixPhaseDetail, PhaseMode, PhaseWave, RunningPhase } from "./matrixPhase";

const props = defineProps<{
  detail: MatrixPhaseDetail;
  running: RunningPhase;
  nameOf: (appKey: string) => string;
  /** the app has a character of this key */
  isKnown: (appKey: string) => boolean;
  /** on the account's roster (by Vigor pool) */
  owns: (appKey: string) => boolean;
  /** the planner's Matrix Buffs among the account's teams (matrixBuffsOf); null while the account is not known (before
   *  the first check ends, or while the check on screen is of an earlier state of the account): the card then says
   *  nothing about who is or is not on the account */
  planner: { modelled: string[]; none: string[] } | null;
  startOpen: boolean;
}>();

const whole = (x: number): string => fmtInt(x);
const agentName = computed(() => (props.detail.emergency ? (props.isKnown(props.detail.emergency.appKey) ? props.nameOf(props.detail.emergency.appKey) : props.detail.emergency.name) : ""));

/** released content only: a holder the app has no character for is counted, not named */
const knownBuffs = computed(() => props.detail.buffs.filter((b) => props.isKnown(b.appKey)));
const unknownCount = computed(() => props.detail.buffs.length - knownBuffs.value.length);
const mine = (k: string): boolean => !!props.planner && props.owns(k);
const shownBuffs = computed(() => [...knownBuffs.value].sort((a, b) => Number(mine(b.appKey)) - Number(mine(a.appKey)) || props.nameOf(a.appKey).localeCompare(props.nameOf(b.appKey))));

/** the game's holders against the planner's, for the account's resonators the planner solved */
const disagree = computed(() => {
  const p = props.planner;
  if (!p) return [];
  const game = new Set(props.detail.buffs.map((b) => b.appKey));
  const out: { appKey: string; text: string }[] = [];
  for (const k of p.modelled) if (!game.has(k) && props.isKnown(k)) out.push({ appKey: k, text: `The planner counts a Matrix Buff for ${props.nameOf(k)}; the game's data for this phase does not list one.` });
  for (const k of p.none) if (game.has(k)) out.push({ appKey: k, text: `The game's data gives ${props.nameOf(k)} a Matrix Buff this phase; the planner counts none for them.` });
  return out.sort((a, b) => a.appKey.localeCompare(b.appKey));
});

function roundsOf(m: PhaseMode): { round: number; levels: string; waves: PhaseWave[] }[] {
  const by = new Map<number, PhaseWave[]>();
  for (const w of m.waves) by.set(w.round, [...(by.get(w.round) ?? []), w]);
  return [...by.entries()].map(([round, waves]) => {
    const lv = [...new Set(waves.map((w) => w.level))];
    return { round, levels: lv.join(" / "), waves };
  });
}
</script>

<style scoped>
.mxp {
  border: 1px solid oklch(var(--bc) / 0.12);
  border-radius: var(--plus-r-card, 0.9rem);
  background: oklch(var(--b1));
  padding: 0.35rem 0.9rem 0.6rem;
}
.mxp__summary {
  cursor: pointer;
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
  overflow-wrap: anywhere;
}
.mxp__summary {
  list-style: none;
}
.mxp__summary::-webkit-details-marker {
  display: none;
}
/* the "it opens" cue: a chevron drawn in the text colour (the ▸ glyph drew about 6 px tall in the app's font and read
   as a speck), pointing right when closed and down when open */
.mxp__summary::before {
  content: "";
  flex: none;
  width: 0.5rem;
  height: 0.5rem;
  margin: 0 0.3rem 0 0.15rem;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(-45deg);
  transition: transform 0.15s;
}
details[open] > .mxp__summary::before {
  transform: rotate(45deg);
}
.mxp__summary:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
  border-radius: 0.375rem;
}
@media (prefers-reduced-motion: reduce) {
  .mxp__summary::before {
    transition: none;
  }
}
.mxp__summary--small {
  font-size: 0.85rem;
  font-weight: 600;
}
.mxp__mode {
  border-top: 1px solid oklch(var(--b3));
  padding-top: 0.25rem;
}
.mxp__h {
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 650;
  margin-bottom: 0.25rem;
}
.mxp__list {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  overflow-wrap: anywhere;
  line-height: 1.35;
}
.mxp__ranks {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
}
</style>
