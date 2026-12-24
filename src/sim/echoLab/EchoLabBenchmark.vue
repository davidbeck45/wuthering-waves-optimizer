<template>
  <section class="space-y-3" data-test-echo-lab-benchmark>
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="text-base font-semibold">Build benchmark</h2>
      <EchoLabPopover id="benchmark" label="What the marks mean" align="left">
        <p>Your echo substats, against three builds the calculator makes for the same resonator: same weapon, chains, main stats, sets and main echo, on the same best rotation. Every line of the first two has its middle value.</p>
        <ul class="space-y-1.5">
          <li><b>Solid:</b> about 16 useful lines. Five each of Crit Rate and Crit DMG, two each of the three stats this build wants most, and one of every other stat: 24 lines. The spread is Riley31415's ChemX32 from wuwa_calc.</li>
          <li><b>Every line useful:</b> 25 lines, all on stats that add damage here. Fewer useful lines with better values can still beat it.</li>
          <li><b>Perfect:</b> 25 lines, each at its best value.</li>
        </ul>
        <p>The bar is damage per rotation and ends at Perfect. Open a resonator to see the five echoes behind each mark.</p>
        <p>Compare builds of one resonator, not resonators with each other. Team buffs are worth nothing in one resonator's damage, so supports read low. Energy Regen is a floor: up to the need wuwa_calc measures in the resonator's saved teams and the teams you marked as played (the Energy check) every build counts damage × (1 − ER deficit), and the solid build and the one with every line useful spend their Energy Regen lines there first.</p>
      </EchoLabPopover>
      <div class="ml-auto flex items-center gap-2">
        <button type="button" class="btn btn-sm" :disabled="status.running" data-test-echo-lab-benchmark-run @click="emit('run', true)">
          {{ result ? BENCHMARK_AGAIN : "Benchmark all" }}
        </button>
      </div>
    </div>

    <div v-if="status.running" class="rounded-box border border-base-300 bg-base-100 px-4 py-3" data-test-echo-lab-benchmark-progress>
      <div class="mb-1 flex items-center justify-between text-sm">
        <span>Benchmarking {{ status.progress?.label ? progressName(status.progress.label) : "builds" }}…</span>
        <span class="font-mono text-xs tabular-nums text-base-content/75">{{ status.progress?.done ?? 0 }} / {{ status.progress?.total ?? "…" }}</span>
      </div>
      <progress class="progress progress-primary w-full" :value="status.progress?.done ?? 0" :max="status.progress?.total || 1"></progress>
    </div>
    <WorkFailed v-if="status.error" what="The build benchmark" :error="status.error" data-test-echo-lab-benchmark-error @again="emit('run', true)" />

    <div v-if="rows.length" class="bench-row bench-row--axis px-4 text-xs text-base-content/75" aria-hidden="true">
      <span class="bench-row__who font-semibold">Resonator · best rotation</span>
      <span class="bench-row__bar bench-key">
        <span><i class="bench-key__line"></i>Solid</span>
        <span><i class="bench-key__line bench-key__line--useful"></i>Every line useful</span>
        <span>Bar's end: perfect</span>
        <span class="bench-key__figure">%: against solid</span>
      </span>
      <span class="bench-row__score text-right font-semibold">Against solid</span>
      <span class="bench-row__more"></span>
    </div>
    <ul v-if="rows.length" class="grid grid-cols-1 gap-2">
      <li
        v-for="r in rows"
        :key="r.characterId"
        class="bench-row cursor-pointer rounded-box border border-base-300 bg-base-100 px-4 py-3 hover:border-base-content/20"
        :data-test-echo-lab-benchmark-row="r.characterId"
        @click="open = open === r.characterId ? null : r.characterId">
        <div class="bench-row__who flex min-w-0 items-center gap-3">
          <img :src="portrait(r.characterId)" :alt="characterName(r.characterId)" class="el-portrait size-10" loading="lazy" />
          <div class="min-w-0">
            <div class="flex min-w-0 flex-wrap items-center gap-x-1.5">
              <span class="min-w-0 max-w-full truncate font-semibold">{{ characterName(r.characterId) }}</span>
              <EnergyChip v-if="r.erNeed != null" :check="checkOf(r.erNeed, r.erHave)" :character-id="r.characterId" label="ER" mini note="Scores count Energy Regen up to this need (damage × (1 − ER deficit))" data-test-echo-lab-benchmark-er />
            </div>
            <div class="truncate text-xs text-base-content/75" :title="r.rotationName">{{ r.rotationName }}</div>
          </div>
        </div>
        <div class="bench-row__bar min-w-0">
          <div class="el-score-track" role="meter" :aria-valuenow="Math.round(r.D)" aria-valuemin="0" :aria-valuemax="Math.round(Math.max(r.P, r.D))" :aria-valuetext="barText(r)" :aria-label="`${characterName(r.characterId)}'s damage`">
            <div class="el-score-fill" :class="`el-score-fill--${scoreBand(r.score)}`" :style="{ width: at(r, r.D) }"></div>
            <div class="el-score-mark bench-mark" :style="{ left: at(r, r.R) }"></div>
            <div class="el-score-mark bench-mark bench-mark--useful" :style="{ left: at(r, r.M) }"></div>
          </div>
        </div>
        <div class="bench-row__score text-right">
          <div class="font-mono text-2xl font-extrabold tabular-nums leading-none" :class="`el-score-text--${scoreBand(r.score)}`" data-test-echo-lab-benchmark-against>
            {{ r.score === null ? "—" : signedPct(r.D / r.R - 1, 0) }}
          </div>
          <div class="mt-1 text-[0.72rem] tabular-nums text-base-content/75 max-md:hidden">{{ compact(r.D) }}, solid {{ compact(r.R) }}</div>
          <div v-if="erShort(r)" class="text-[0.72rem] leading-tight text-base-content/75 max-md:hidden" data-test-echo-lab-benchmark-er-adjusted>ER-adjusted</div>
        </div>
        <!-- the row opens on a click anywhere; this is the same press for a keyboard and a screen reader (its click rises) -->
        <button
          type="button"
          class="bench-row__more grid size-11 place-items-center rounded-lg"
          :aria-expanded="open === r.characterId"
          :aria-controls="`bench-detail-${r.characterId}`"
          :aria-label="`${characterName(r.characterId)}: the echoes behind each mark, and every substat`"
          :data-test-echo-lab-benchmark-toggle="r.characterId">
          <svg viewBox="0 0 24 24" class="size-4 opacity-70" :class="open === r.characterId && 'rotate-180'" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        <!-- phones: the damage line under the bar, in words (beside the score it squeezed the name to "A…") -->
        <div class="bench-row__dmg text-xs tabular-nums text-base-content/75 md:hidden" data-test-echo-lab-benchmark-dmg>
          Your build {{ compact(r.D) }} vs solid {{ compact(r.R) }} per rotation<template v-if="erShort(r)"> (ER-adjusted)</template>
        </div>
        <div v-if="open === r.characterId" :id="`bench-detail-${r.characterId}`" class="bench-row__detail cursor-default" @click.stop>
          <p class="bench-say">{{ sentence(r) }}</p>
          <SegControl v-model="mark" class="mt-3" label="Mark" :options="MARKS" />
          <p class="bench-say mt-2" data-test-echo-lab-benchmark-mark-note>{{ markNote(r) }}</p>
          <ul class="bench-echoes" data-test-echo-lab-benchmark-echoes>
            <li v-for="(lines, i) in r.marks[mark]" :key="i"><b>{{ slotLabel(i) }}</b> {{ lines.map((l) => lineText(l.key, l.value)).join(" · ") }}</li>
          </ul>
          <Fold title="Every substat, and the score" class="mt-3" data-test-echo-lab-benchmark-fold>
          <p class="bench-say mb-2">Score <b data-test-echo-lab-benchmark-score>{{ r.score === null ? "—" : pct(r.score, 0) }}</b>: 0% is no substats, 100% solid, 200% perfect.</p>
          <!-- below sm each substat takes two lines: its name, then yours · reference · perfect under one header row -->
          <table class="el-spread w-full max-w-3xl text-sm tabular-nums" data-test-echo-lab-benchmark-spread>
            <thead>
              <tr class="text-xs text-base-content/75">
                <th class="pb-1 text-left font-semibold">Substat</th>
                <th class="pb-1 text-right font-semibold">Yours</th>
                <th class="pb-1 text-right font-semibold">Solid</th>
                <th class="pb-1 text-right font-semibold">Perfect</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in spreadRows(r)" :key="s.key" class="border-t border-base-200">
                <td class="py-1">
                  <span class="flex min-w-0 items-center gap-1.5">
                    <img v-if="substatIcon(s.key)" :src="substatIcon(s.key) ?? undefined" alt="" class="el-icon" loading="lazy" /><span class="min-w-0 truncate">{{ s.label }}</span>
                    <span v-if="r.named.includes(s.key)" class="badge badge-ghost badge-xs">valued</span>
                  </span>
                </td>
                <td class="py-1 text-right font-mono text-xs">{{ s.yours }}</td>
                <td class="py-1 text-right font-mono text-xs text-base-content/75">{{ s.reference }}</td>
                <td class="py-1 text-right font-mono text-xs text-base-content/75">{{ s.perfect }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-2 text-xs text-base-content/75">
            Rolls × the value of one roll (yours: the average of your lines). Damage per rotation: no substats {{ compact(r.B) }} · solid {{ compact(r.R) }} · every line useful {{ compact(r.M) }} · perfect {{ compact(r.P) }} · yours {{ compact(r.D) }}<template v-if="erShort(r)">, ER-adjusted (your build is {{ checkOf(r.erNeed, r.erHave).short.toFixed(1) }} points short of its Energy Regen need, so its damage counts about {{ checkOf(r.erNeed, r.erHave).short.toFixed(1) }}% lower)</template>.
          </p>
          </Fold>
        </div>
      </li>
    </ul>
    <div v-if="result?.errors.length" class="text-xs text-base-content/75">
      Not benchmarked: <span v-for="(e, i) in result.errors" :key="e.id">{{ characterName(e.id) }} ({{ e.reason }}){{ i < result.errors.length - 1 ? ", " : "" }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — the "Build benchmark" tab: each built character's damage on a bar with three
// engine-made builds marked on it, a solid one, one with every line useful and a perfect one (benchmarkScore.ts; one worker
// job for everyone). The 0–200 % score the other pages read stands in each row's fold.
import { computed, ref } from "vue";
import { BENCHMARK_AGAIN } from "../display/terms";
import { SUBSTAT_KEYS, SUBSTAT_LABELS, isFlatSubstat, type SubstatKey } from "../substats/substatWeights";
import type { BenchmarkMark, BenchmarkResult, SpreadLine } from "./benchmarkScore";
import type { BenchmarkBatchResult } from "./pass";
import EchoLabPopover from "./EchoLabPopover.vue";
import Fold from "../ui/Fold.vue";
import SegControl from "../ui/SegControl.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import EnergyChip from "../energy/EnergyChip.vue";
import { checkOf } from "../energy/energyNeed";
import { characterName, compact, lineText, pct, portrait, progressName, scoreBand, signedPct, slotLabel, substatIcon } from "./echoLabView";
import type { JobStatus } from "./useEchoLab";

const props = defineProps<{ result: BenchmarkBatchResult | null; status: JobStatus }>();
// eslint-disable-next-line no-unused-vars -- the parameters of an emit signature
const emit = defineEmits<{ (e: "run", force: boolean): void }>();
const open = ref<string | null>(null);

/** the build is short of the ER need its score respects: its damage figure is the deficit-adjusted one */
const erShort = (r: BenchmarkResult): boolean => r.erNeed != null && checkOf(r.erNeed, r.erHave).status === "short";

const rows = computed<BenchmarkResult[]>(() => [...(props.result?.results ?? [])].sort((a, b) => against(b) - against(a)));
/** the row's figure: what the build does against the solid one */
const against = (r: BenchmarkResult): number => (r.score === null ? -1 : r.D / r.R - 1);

const at = (r: BenchmarkResult, damage: number): string => `${Math.min(100, (damage / Math.max(r.P, r.D, 1e-9)) * 100)}%`;
const barText = (r: BenchmarkResult): string => `${compact(r.D)} per rotation; solid ${compact(r.R)}, every line useful ${compact(r.M)}, perfect ${compact(r.P)}`;

const mark = ref<BenchmarkMark>("solid");
const MARKS = [
  { value: "solid", label: "Solid", attrs: { "data-test-echo-lab-benchmark-mark": "solid" } },
  { value: "useful", label: "Every line useful", attrs: { "data-test-echo-lab-benchmark-mark": "useful" } },
  { value: "perfect", label: "Perfect", attrs: { "data-test-echo-lab-benchmark-mark": "perfect" } },
] as const;
function sentence(r: BenchmarkResult): string {
  if (r.score === null) return "Substats do not move this rotation's damage.";
  const change = Math.round((r.D / r.R - 1) * 100);
  return `Your build does ${change === 0 ? "as much as" : `${Math.abs(change)}% ${change > 0 ? "more" : "less"} than`} a solid one.`;
}
function markNote(r: BenchmarkResult): string {
  if (mark.value === "solid") {
    const useful = r.reference.filter((l) => r.named.includes(l.key)).reduce((n, l) => n + l.rolls, 0);
    const lines = r.reference.reduce((n, l) => n + l.rolls, 0);
    return `${compact(r.R)} per rotation: ${lines} lines at their middle value, ${useful} of them on the five stats this build wants most.`;
  }
  const lines = r.perfect.reduce((n, l) => n + l.rolls, 0);
  return mark.value === "useful" ? `${compact(r.M)} per rotation: ${lines} lines on stats that add damage here, at their middle value.` : `${compact(r.P)} per rotation: ${lines} lines, each at its best value.`;
}

const cell = (line: SpreadLine | undefined): string => {
  if (!line) return "—";
  const v = isFlatSubstat(line.key) ? Math.round(line.total) : `${(Math.round(line.total * 10) / 10).toFixed(1)}%`;
  return `${line.rolls}× ${v}`;
};
function spreadRows(r: BenchmarkResult): Array<{ key: SubstatKey; label: string; yours: string; reference: string; perfect: string }> {
  const find = (list: SpreadLine[], key: SubstatKey): SpreadLine | undefined => list.find((l) => l.key === key);
  return SUBSTAT_KEYS.filter((k) => find(r.yours, k) || find(r.reference, k) || find(r.perfect, k) || r.named.includes(k))
    .map((key) => ({ key, label: SUBSTAT_LABELS[key], yours: cell(find(r.yours, key)), reference: cell(find(r.reference, key)), perfect: cell(find(r.perfect, key)) }))
    .sort((a, b) => Number(r.named.includes(b.key)) - Number(r.named.includes(a.key)));
}
</script>

<style scoped>
.bench-row {
  display: grid;
  grid-template-columns: minmax(12rem, 1fr) minmax(12rem, 2fr) 9.5rem 2.75rem;
  align-items: center;
  gap: 1rem;
}
.bench-row__detail {
  grid-column: 1 / -1;
}
.bench-say {
  font-size: var(--plus-fs-small);
  line-height: 1.45;
}
/* the marks cross the coloured part and the empty one: each with an edge of the page's own colour. Solid is a full line,
   "every line useful" one with a gap */
.bench-mark {
  width: 3px;
  background: oklch(var(--bc));
  outline: 1px solid oklch(var(--b1));
}
.bench-mark.bench-mark--useful,
.bench-key__line.bench-key__line--useful {
  background: linear-gradient(oklch(var(--bc)) 0 34%, transparent 34% 66%, oklch(var(--bc)) 66%);
}
.bench-key {
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 1rem;
}
/* a phone alone needs the figure explained here: a desktop has it as the column's title */
@media (min-width: 768px) {
  .bench-key > .bench-key__figure {
    display: none;
  }
}
.bench-key > span {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
.bench-key__line {
  width: 3px;
  height: 0.9rem;
  background: oklch(var(--bc));
}
.bench-echoes {
  display: grid;
  gap: 0.3rem;
  margin-top: 0.5rem;
  font-size: var(--plus-fs-small);
  line-height: 1.4;
}
.bench-row--axis {
  margin-bottom: -0.25rem;
}
@media (max-width: 767px) {
  .bench-row {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      "who score"
      "bar bar"
      "dmg more";
    gap: 0.6rem;
  }
  .bench-row__dmg {
    grid-area: dmg;
    margin-top: -0.3rem;
  }
  .bench-row__who {
    grid-area: who;
  }
  .bench-row__score {
    grid-area: score;
  }
  .bench-row__bar {
    grid-area: bar;
  }
  .bench-row__more {
    grid-area: more;
    justify-self: end;
    margin-block: -0.6rem;
  }
  .bench-row--axis {
    grid-template-areas: "bar bar";
  }
  .bench-row--axis .bench-row__who,
  .bench-row--axis .bench-row__score,
  .bench-row--axis .bench-row__more {
    display: none;
  }
}
</style>
