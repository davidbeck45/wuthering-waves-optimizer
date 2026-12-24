<template>
  <!-- batch 8, lane `spare`: spare echoes worth a Transducer -->
  <section class="rounded-box border border-base-300 bg-base-100 p-3 text-sm" data-test-tdx-spare>
    <h3 class="font-semibold">Spare echoes worth a Transducer</h3>
    <p class="mt-0.5 text-xs opacity-80" data-test-tdx-spare-what>
      Echoes nobody wears, re-rolled and then equipped. A Transducer on a spare only pays if the result goes on: every gain here is against the echo that resonator wears now in that slot, not against the spare as it is.
    </p>
    <p class="mt-1 text-xs text-base-content/75" data-test-tdx-spare-budget>"I have N Transducers" plans equipped echoes only.</p>

    <p v-if="!pool.candidates.length" class="mt-2 text-xs opacity-80" data-test-tdx-spare-none>No spare echo can take a Transducer here. {{ skipped }}</p>

    <template v-else>
      <div v-if="!askedCount" class="mt-2">
        <button type="button" class="btn btn-primary btn-sm min-h-11 w-full sm:w-auto" data-test-tdx-spare-read @click="readAll">
          Read my {{ pool.candidates.length }} spare echo{{ pool.candidates.length === 1 ? "" : "es" }}
        </button>
        <p class="mt-1 text-xs text-base-content/75" data-test-tdx-spare-why>
          {{ skipped }}
        </p>
        <RouterLink v-if="pool.skipped.upgrade" :to="verdictsTo" class="link link-primary inline-block py-2 text-xs" data-test-tdx-spare-upgrades>
          The {{ pool.skipped.upgrade }} to equip as they are, in the verdicts ›
        </RouterLink>
      </div>

      <template v-else>
        <p class="mt-2 flex flex-wrap items-center gap-x-2" role="status" data-test-tdx-spare-progress :data-running="running ? 'yes' : 'no'">
          <span v-if="running" class="loading loading-spinner loading-xs text-primary" aria-hidden="true"></span>
          <span>Read {{ readCount }} of {{ pool.candidates.length }} spare echo{{ pool.candidates.length === 1 ? "" : "es" }}</span>
          <span v-if="!running && complete && runMs !== null" class="text-xs text-base-content/75">· took {{ (runMs / 1000).toFixed(1) }} s</span>
          <button v-if="running" type="button" class="btn btn-ghost btn-xs min-h-11 min-w-11" data-test-tdx-spare-stop @click="stop">Stop</button>
        </p>
        <p class="mt-1 text-xs text-base-content/75" data-test-tdx-spare-why>{{ skipped }}</p>
        <RouterLink v-if="pool.skipped.upgrade" :to="verdictsTo" class="link link-primary inline-block py-2 text-xs" data-test-tdx-spare-upgrades>
          The {{ pool.skipped.upgrade }} to equip as they are, in the verdicts ›
        </RouterLink>
        <div v-if="equipFirst.length" class="mt-2 rounded-box border border-base-300 bg-base-200/50 p-2.5" data-test-tdx-spare-equip>
          <p class="font-semibold">Equip {{ equipFirst.length === 1 ? "this one as it is" : `these ${equipFirst.length} as they are` }}: no Transducer needed</p>
          <p class="mt-0.5 text-xs opacity-80">
            Counting the Energy Regen their teams need, {{ equipFirst.length === 1 ? "this spare already beats" : "these spares already beat" }} the echo worn in that slot. The verdicts read plain damage, so they do not mark
            {{ equipFirst.length === 1 ? "it" : "them" }}.{{ equipSlotsShared ? " Where several aim at one slot, only one can be worn there: the first listed adds the most." : "" }}
          </p>
          <ul class="mt-1.5 space-y-1 text-xs">
            <li v-for="u in equipFirst" :key="u.spare.echoId" class="[overflow-wrap:anywhere]" :data-test-tdx-spare-equip-row="u.spare.echoId">
              <span class="font-medium">{{ echoName(u.spare.advice.echo) }}</span> for {{ characterName(u.spare.advice.characterId) }}, in place of
              {{ u.spare.replacedEcho ? echoName(u.spare.replacedEcho) : "an empty slot" }} ({{ slotLabel(u.spare.advice.slot) }}):
              <span class="el-up">{{ signedPct(u.spare.asIs, 2) }}</span> of {{ characterName(u.spare.advice.characterId) }}'s rotation damage, about {{ fmtInt(u.damage) }} damage a rotation.
            </li>
          </ul>
        </div>
        <p v-if="compare" class="mt-2" data-test-tdx-spare-compare>{{ compare }}</p>

        <ol v-if="paying.length" class="mt-2 space-y-2">
          <li v-for="row in paying" :key="row.key" class="rounded-box border border-base-300 bg-base-100 p-3 max-sm:p-2.5" :data-test-tdx-spare-row="row.spare.echoId">
            <div class="flex items-start gap-2">
              <span class="w-7 shrink-0 pt-1 text-center font-mono text-sm font-bold tabular-nums" :aria-label="`Rank ${row.rank}`">{{ row.rank }}</span>
              <img v-if="echoImage(row.advice.echo)" :src="echoImage(row.advice.echo) ?? undefined" alt="" class="size-9 shrink-0 rounded" loading="lazy" />
              <div class="min-w-0 flex-1">
                <div class="font-semibold leading-tight [overflow-wrap:anywhere]" data-test-tdx-spare-echo>{{ echoName(row.advice.echo) }}</div>
                <div class="text-xs text-base-content/75">Spare · echo cost {{ costOf(row.spare.echoId) ?? "?" }}</div>
              </div>
            </div>
            <div class="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs" data-test-tdx-spare-for>
              <img :src="portrait(row.advice.characterId)" alt="" class="el-portrait size-6 shrink-0" loading="lazy" />
              <span class="min-w-0 [overflow-wrap:anywhere]">
                for <span class="font-medium">{{ characterName(row.advice.characterId) }}</span>, in place of {{ row.spare.replacedEcho ? echoName(row.spare.replacedEcho) : "an empty slot" }} ({{ slotLabel(row.advice.slot) }})
              </span>
            </div>
            <div v-if="row.plan" class="mt-2 flex flex-wrap gap-1 text-xs" data-test-tdx-spare-lines>
              <span v-for="l in linesOf(row, row.plan.lockedFields)" :key="`k${l.field}`" class="el-chip el-chip--lock" :aria-label="`Lock ${lineText(l.key, l.value)}`">Lock {{ lineText(l.key, l.value) }}</span>
              <span v-for="l in linesOf(row, row.plan.rerolledFields)" :key="`r${l.field}`" class="el-chip el-chip--reroll" :aria-label="`Re-roll ${lineText(l.key, l.value)}`">Re-roll {{ lineText(l.key, l.value) }}</span>
            </div>
            <dl v-if="row.plan" class="tdx-spare__nums mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4">
              <div><dt>Transducers a try</dt><dd>{{ row.plan.cost }} ({{ row.plan.locks }} line{{ row.plan.locks === 1 ? "" : "s" }} locked)</dd></div>
              <div><dt>Chance a try beats the echo worn now</dt><dd data-test-tdx-spare-chance>{{ chanceText(row.plan.pImprove) }}</dd></div>
              <div><dt>Gain of one try, of their rotation damage</dt><dd class="el-up" data-test-tdx-spare-gain>{{ signedPct(row.plan.expectedGain, 2) }}</dd></div>
              <div><dt>Damage per Transducer</dt><dd data-test-tdx-spare-damage>{{ fmtInt(row.damagePerTransducer) }} a rotation</dd></div>
            </dl>
            <p class="mt-1 text-xs text-base-content/75" data-test-tdx-spare-asis>{{ asIsText(row.spare.asIs, characterName(row.advice.characterId), (n) => `${(n * 100).toFixed(2)}%`) }}</p>
            <p v-if="sameSlot.get(row.key)" class="mt-1 text-xs" data-test-tdx-spare-same-slot>Aims at the same slot as #{{ sameSlot.get(row.key) }} above: only one of them can be worn there.</p>
            <p v-else-if="sameSlotOff.has(row.key)" class="mt-1 text-xs" data-test-tdx-spare-same-slot>Another spare the filters hide aims at the same slot: only one of them can be worn there.</p>
            <p v-if="row.erUnknown" class="el-er-short mt-1 text-xs">Re-rolls Energy Regen: the app knows no Energy Regen need for {{ characterName(row.advice.characterId) }} (in no saved team and no team you play).</p>
            <p v-else-if="keptErText(row.advice)" class="mt-1 text-xs text-base-content/75" data-test-tdx-spare-er-kept>{{ keptErText(row.advice) }}</p>
          </li>
        </ol>
        <p v-else-if="!running" class="mt-2 rounded-box border border-dashed border-base-300 px-3 py-4 text-center text-xs opacity-80" data-test-tdx-spare-no-rows>
          {{ complete ? "No spare" : `No spare of the ${readCount} read so far` }} is expected to gain even 0.05% of its resonator's rotation damage from a Transducer under these filters.
        </p>
        <p v-if="offCount" class="mt-2 text-xs text-base-content/75" data-test-tdx-spare-off>
          {{ offCount }} spare{{ offCount === 1 ? "" : "s" }} read {{ offCount === 1 ? "does" : "do" }} not pay under these filters: left out.
        </p>
        <p v-if="erLoss" class="mt-2 text-xs opacity-80" data-test-tdx-spare-er-loss>{{ erLoss }}</p>
        <p v-if="failed.length" class="mt-2 text-xs" data-test-tdx-spare-failed>{{ failed.length }} could not be read. Reading again asks for them again.</p>
        <button v-if="!running && remaining > 0" type="button" class="btn btn-ghost btn-sm mt-2 min-h-11 w-full" data-test-tdx-spare-more @click="readAll">
          Read the other {{ remaining }}
        </button>
        <button v-else-if="!running && failed.length" type="button" class="btn btn-ghost btn-sm mt-2 min-h-11 w-full" data-test-tdx-spare-retry @click="read(askedCount)">Read again</button>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { BestOwnerResult } from "./bestOwner";
import type { RerollAdviceResult } from "./rerollAdvice";
import { extraOf, chanceText, keptErNote, rerollExtraKey, type TransducerView } from "./transducerView";
import { keptUnknownEr, transducerRows, type TransducerFilter, type TransducerRow } from "./transducerRank";
import { characterName, echoImage, echoName, fmtInt, lineText, portrait, signedPct, slotLabel } from "./echoLabView";
import { asIsText, erLossText, spareErLossRows, sameSlotAbove, sameSlotHidden, skippedText, spareCandidates, spareCompareText, spareRows, spareBestOf, type SpareBest, spareEquipFirst } from "./spareView";
import { useSpareRun, type SpareItem } from "./spareRun";
import type { SpareRerollResult } from "./spareTransducers";
import { gearRoleOf } from "../gearMap/gearMap";
import { KIT_INDEX_ENTRIES } from "../kits/load";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";

const props = defineProps<{
  result: BestOwnerResult;
  view: TransducerView;
  /** the equipped echoes' advice read so far, for saying how the best spare compares */
  advices: readonly RerollAdviceResult[];
}>();

const spareRun = useSpareRun();
/** the Echo Lab's Verdicts tab, where a spare that already beats what is worn is marked as a swap, with the same gain */
const verdictsTo = { path: "/echo-lab", query: { tab: "verdicts" } };
const fp = computed(() => props.result.fingerprint);
const extra = computed(() => extraOf(props.view));
const pool = computed(() => spareCandidates(props.result));
const skipped = computed(() => skippedText(pool.value.skipped) ?? "");
const costOf = (echoId: string): number | null => pool.value.candidates.find((c) => c.echoId === echoId)?.cost ?? null;

const askedCount = computed(() => spareRun.askedOf(fp.value));
const items = computed<SpareItem[]>(() =>
  pool.value.candidates.slice(0, askedCount.value).map((c) => ({ echoId: c.echoId, target: { characterId: c.best!.characterId, slot: c.best!.slot } })),
);
const remaining = computed(() => Math.max(0, pool.value.candidates.length - askedCount.value));
const answered = computed(() => items.value.map((item) => spareRun.answerOf(fp.value, extra.value, item)));
const readCount = computed(() => answered.value.filter((a) => a && !("error" in a)).length);
const results = computed(() => answered.value.filter((a): a is SpareRerollResult => Boolean(a) && !("error" in (a as object))));
const failed = computed(() => answered.value.flatMap((a) => (a && "error" in a ? [a.error] : [])));

// the tab's filters: one resonator, the damage dealers or everyone, Transducers a try, lines kept
const isDealer = (id: string): boolean => gearRoleOf(id, KIT_INDEX_ENTRIES) === "dealer";
const filter = computed<TransducerFilter>(() => {
  const ids = new Set([...results.value.map((r) => r.target.characterId), ...props.advices.map((a) => a.characterId)]);
  return {
    characterId: props.view.character,
    characterIds: props.view.character || props.view.who === "everyone" ? null : new Set([...ids].filter(isDealer)),
    cost: props.view.cost,
    keep: props.view.keep,
  };
});
const rows = computed(() => spareRows(results.value, filter.value, props.view.sort));
const paying = computed(() => rows.value.filter((r) => r.pays));
// spares that already beat the echo worn as they are, on the advice's scale (the Energy Regen need counted): equipped, not re-rolled
const equipFirst = computed(() => spareEquipFirst(results.value, filter.value));
const equipSlotsShared = computed(() => new Set(equipFirst.value.map((u) => `${u.spare.advice.characterId}|${u.spare.advice.slot}`)).size < equipFirst.value.length);
const erLoss = computed(() => erLossText(spareErLossRows(results.value, filter.value, props.view.sort), characterName));
const offCount = computed(() => rows.value.length - paying.value.length);
const equippedRows = computed<TransducerRow[]>(() => transducerRows(props.advices, filter.value, props.view.sort));
const sameSlot = computed(() => sameSlotAbove(rows.value));
const sameSlotOff = computed(() => sameSlotHidden(rows.value, spareRows(results.value, { ...filter.value, cost: null, keep: null }, props.view.sort)));
const keptErText = (advice: RerollAdviceResult): string | null =>
  keptErNote(
    keptUnknownEr(advice).map((l) => lineText(l.key, l.value)),
    characterName(advice.characterId),
  );
// every candidate answered (a failed one counts: it says so below); until then no row is the answer
const complete = computed(() => askedCount.value >= pool.value.candidates.length && answered.value.every((a) => a !== null));
const compare = computed(() => spareCompareText(rows.value, equippedRows.value, fmtInt, { read: readCount.value, total: pool.value.candidates.length }));
// the tab's "Best use of a Transducer" reads equipped echoes: it says when the best spare here does better
const emit = defineEmits<{ best: [value: SpareBest | null] }>();
const bestSpare = computed(() => spareBestOf(rows.value, complete.value));
watch(bestSpare, (value) => emit("best", value), { immediate: true });

const linesOf = (row: TransducerRow, fields: readonly number[]) => row.advice.lines.filter((l) => fields.includes(l.field)).sort((a, b) => a.field - b.field);

// ── the run: nothing until asked; one job at a time; cancelled when the tab is left ──
const running = ref(false);
const runMs = ref<number | null>(null);
let controller: AbortController | null = null;
async function runAsked(): Promise<void> {
  controller?.abort();
  if (!items.value.length) {
    running.value = false;
    return;
  }
  const mine = new AbortController();
  controller = mine;
  running.value = true;
  const started = performance.now();
  try {
    await spareRun.run(fp.value, items.value, mine.signal, extra.value);
  } finally {
    if (controller === mine) {
      running.value = false;
      if (!mine.signal.aborted) runMs.value = performance.now() - started;
    }
  }
}
/** One press reads every candidate (the best spare is only known once all are read). */
function read(n: number): void {
  const want = Math.min(n, pool.value.candidates.length);
  // a larger count moves the watch below; the same count (read again after a failure) runs here
  if (want > askedCount.value) spareRun.ask(fp.value, want);
  else void runAsked();
}
const readAll = (): void => read(pool.value.candidates.length);
/** Stop: the job in hand is cancelled, and what was read is what stays asked for ("Read the other N" reads on) */
function stop(): void {
  controller?.abort();
  running.value = false;
  spareRun.stopAt(fp.value, answered.value.filter((a) => a !== null).length);
}
// what was asked for before (this page load) reads on when the tab opens again, a switch changes the job or the
// Energy Regen needs change
const energyNeeds = useEnergyNeeds();
watch([fp, () => rerollExtraKey(extra.value), () => items.value.length, () => energyNeeds.needsEpoch?.value], () => void runAsked(), { immediate: true });
onBeforeUnmount(() => controller?.abort());
</script>

<style scoped>
.tdx-spare__nums dt {
  font-size: var(--plus-fs-micro, 0.72rem);
  opacity: 0.7;
}
.tdx-spare__nums dd {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
</style>
