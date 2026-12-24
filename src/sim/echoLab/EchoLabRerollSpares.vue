<template>
  <section class="rounded-box border border-base-300 bg-base-100 px-4 py-3" data-test-echo-lab-reroll-spares>
    <h3 class="text-base font-semibold leading-tight">Spare echoes for {{ name }}</h3>
    <p class="mt-0.5 text-xs leading-snug text-base-content/75" data-test-echo-lab-reroll-spares-what>
      Echoes nobody wears, each in the slot of its cost where it does the most for {{ name }}. Chances and gains are against the echo worn there now: a re-roll on a spare only pays once you equip it.
    </p>

    <p v-if="!pool.candidates.length" class="mt-2 text-sm opacity-80" data-test-echo-lab-reroll-spares-none>No spare echo can take a Transducer for {{ name }}.<template v-if="skippedLine"> {{ skippedLine }}</template></p>

    <template v-else>
      <!-- the sonata filter: an empty pick is every set -->
      <div class="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Sonata set" data-test-echo-lab-reroll-spares-sets>
        <span class="mr-0.5 text-xs font-semibold text-base-content/80">Sonata</span>
        <button
          type="button"
          class="btn btn-xs min-h-8 h-8 rounded-full"
          :class="!pick.length ? 'btn-primary' : 'btn-ghost border-base-300'"
          :aria-pressed="!pick.length"
          data-test-echo-lab-reroll-spares-set="all"
          @click="picked = []">
          All <span class="tabular-nums opacity-70">{{ pool.candidates.length }}</span>
        </button>
        <button
          v-for="o in chipOptions"
          :key="o.set"
          type="button"
          class="btn btn-xs min-h-8 h-8 gap-1 rounded-full font-normal"
          :class="pick.includes(o.set) ? 'btn-primary' : 'btn-ghost border-base-300'"
          :aria-pressed="pick.includes(o.set)"
          :title="o.worn ? `${setLabel(o.set)}: ${name} wears ${o.worn} piece${o.worn === 1 ? '' : 's'}` : setLabel(o.set)"
          :data-test-echo-lab-reroll-spares-set="o.set"
          @click="toggle(o.set)">
          <img v-if="setIcon(o.set)" :src="setIcon(o.set) ?? undefined" alt="" class="size-3.5" loading="lazy" />
          {{ setLabel(o.set) }}
          <span class="tabular-nums opacity-70">{{ o.count }}</span>
        </button>
        <button
          v-if="hiddenSets"
          type="button"
          class="btn btn-ghost btn-xs min-h-8 h-8 rounded-full font-normal underline"
          data-test-echo-lab-reroll-spares-more-sets
          @click="allSets = true">
          {{ hiddenSets }} more set{{ hiddenSets === 1 ? "" : "s" }}
        </button>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-2">
        <button v-if="toRead.length && !reading" type="button" class="btn btn-primary btn-sm min-h-11 max-sm:w-full" data-test-echo-lab-reroll-spares-read @click="read">
          Read {{ toRead.length }}{{ readCount ? " more" : "" }} spare echo{{ toRead.length === 1 ? "" : "es" }} on {{ name }}
        </button>
        <template v-if="reading">
          <span class="flex items-center gap-2 text-xs opacity-80" data-test-echo-lab-reroll-spares-progress>
            <span class="loading loading-spinner loading-xs"></span> Reading {{ queuedRead }} of {{ queued.size }}…
          </span>
          <button type="button" class="btn btn-ghost btn-xs min-h-8 border-base-300" data-test-echo-lab-reroll-spares-stop @click="stop">Stop</button>
        </template>
        <span v-else-if="shown.length && !toRead.length" class="text-xs text-base-content/75" data-test-echo-lab-reroll-spares-done>{{ shown.length }} read · {{ summary }}</span>
      </div>
      <p v-if="skippedLine" class="mt-1 text-xs text-base-content/75" data-test-echo-lab-reroll-spares-skipped>{{ skippedLine }}</p>

      <div v-if="shownRows.length" class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
        <article
          v-for="row in shownRows"
          :key="row.echo.echoId"
          class="flex min-w-0 flex-col rounded-box border bg-base-100 p-3"
          :class="row.kind === 'equip' || row.kind === 'reroll' ? 'border-primary/50' : 'border-base-300'"
          data-test-echo-lab-reroll-spare
          :data-echo="row.echo.echoId"
          :data-kind="row.kind">
          <div class="mb-2 flex items-start justify-between gap-2">
            <EchoLabEcho :echo="row.echo.echo" :set="row.echo.set" :cost="row.echo.cost" :main="row.echo.main" :rank="row.echo.rank" :lines="row.echo.lines" />
            <span v-if="row.spare" class="shrink-0 text-right text-xs text-base-content/75" data-test-echo-lab-reroll-spare-slot>→ {{ slotLabel(row.spare.target.slot) }}</span>
          </div>
          <p v-if="row.spare" class="text-xs leading-snug opacity-80" data-test-echo-lab-reroll-spare-replaces>
            Would replace <b>{{ row.spare.replacedEcho ? echoName(row.spare.replacedEcho) : "an empty slot" }}</b> ({{ slotLabel(row.spare.target.slot) }}).
            <template v-if="row.kind !== 'equip'">{{ asIsText(row.spare.asIs, name, (n) => pct(n, 2)) }}</template>
          </p>

          <div v-if="row.kind === 'equip'" class="mt-2 rounded-lg bg-success/10 px-3 py-2 text-sm" data-test-echo-lab-reroll-spare-equip>
            <div class="font-semibold">Equip it as it is</div>
            <div class="text-xs">Already {{ signedPct(row.spare!.asIs, 2) }} of {{ name }}'s rotation damage over the echo worn there (about {{ compact(row.damage) }} a rotation): no Transducer needed.</div>
          </div>
          <EchoLabRerollAdvice
            v-else-if="row.kind === 'reroll' || row.kind === 'keep'"
            :lines="row.echo.subs"
            :advice="row.spare!.advice"
            improve-label="to beat the worn echo"
            keep-text="No re-roll pays: even re-rolled, it rarely beats the echo worn there." />
          <p v-else-if="row.kind === 'erLoss'" class="mt-2 rounded-lg bg-base-200 px-3 py-2 text-sm opacity-80" data-test-echo-lab-reroll-spare-erloss>
            Not advised: whatever lines are locked, this swap takes {{ erPoints(row.spare!.erLoss) }} points of Energy Regen from {{ name }}'s build, and the app knows no Energy Regen need for {{ name }} (in no saved team and no team you play). Mark the team you play them in under "Whole account" or on the Energy check, or save it, and the app will know.
          </p>
          <p v-else-if="row.kind === 'noSlot'" class="rounded-lg bg-base-200 px-3 py-2 text-sm opacity-80" data-test-echo-lab-reroll-spare-noslot>
            Every slot of {{ name }}'s that takes it is closed to a swap: it would break a set bonus {{ name }} has, or cost more Energy Regen than one roll, or cost Healing Bonus.
          </p>
          <p v-else-if="row.kind === 'error'" class="rounded-lg bg-base-200 px-3 py-2 text-sm text-error">{{ errorWords(row.error ?? "") }}</p>
          <ul v-else class="space-y-0.5 text-sm" data-test-echo-lab-reroll-spare-pending>
            <li v-for="l in row.echo.subs" :key="l.key" class="flex items-center gap-1.5 opacity-80">
              <img v-if="substatIcon(l.key)" :src="substatIcon(l.key) ?? undefined" alt="" class="el-icon" loading="lazy" />
              <span class="truncate">{{ lineText(l.key, l.value) }}</span>
            </li>
            <li class="pt-1 text-xs text-base-content/75">{{ reading && queued.has(row.echo.echoId) ? "In the queue…" : "Not read yet" }}</li>
          </ul>
        </article>
      </div>
      <button v-if="rows.length > limit" type="button" class="btn btn-ghost btn-sm mt-3 w-full border-base-300" data-test-echo-lab-reroll-spares-more @click="limit = rows.length">
        Show all {{ rows.length }}
      </button>
    </template>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — the Re-roll advisor's spare echoes (2026-12-01): the echoes nobody wears, judged on the
// resonator the tab shows, filtered by sonata set. One `spareRerollFor` job a spare (the engine picks the slot), on a
// press, one at a time; the answers stay for the page load (spareRun.ts). The tab keys this block by resonator, so a
// new pick starts it fresh and cancels what was being read.
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import type { BestOwnerResult, LabCharacterSummary } from "./bestOwner";
import EchoLabEcho from "./EchoLabEcho.vue";
import EchoLabRerollAdvice from "./EchoLabRerollAdvice.vue";
import { characterName, compact, echoName, lineText, pct, setIcon, setLabel, signedPct, slotLabel, substatIcon, worthwhilePlan, errorWords } from "./echoLabView";
import { bySonata, defaultSonatas, rerollSparePool, rerollSpareRows, sonataOptions } from "./rerollSpares";
import { useSpareRun } from "./spareRun";
import { asIsText } from "./spareView";

const props = defineProps<{ result: BestOwnerResult; character: LabCharacterSummary }>();
const spareRun = useSpareRun();

const name = computed(() => characterName(props.character.id));
const fp = computed(() => props.result.fingerprint);
const pool = computed(() => rerollSparePool(props.result.echoes, props.character));
const options = computed(() => sonataOptions(pool.value.candidates, props.character));
/** the sonata chips on: the set the resonator wears most of (where it has spares) when the block opens */
const picked = ref<string[]>(defaultSonatas(options.value));
/** the pick among the sets the spares still have (a new pass can leave a picked set none: then it is every set, "All") */
const pick = computed(() => picked.value.filter((set) => options.value.some((o) => o.set === set)));
const toggle = (set: string): void => {
  picked.value = pick.value.includes(set) ? pick.value.filter((s) => s !== set) : [...pick.value, set];
};
const shown = computed(() => bySonata(pool.value.candidates, pick.value));
/** the chips shown: the sets the resonator wears, the ones picked, and the next few by spares; a button opens the rest
 *  (16 sets took a phone's whole screen at 130 % text) */
const CHIPS = 4;
const allSets = ref(false);
const chipOptions = computed(() =>
  allSets.value ? options.value : options.value.filter((o, i) => o.worn > 0 || pick.value.includes(o.set) || i < CHIPS),
);
const hiddenSets = computed(() => options.value.length - chipOptions.value.length);

const answerOf = (echoId: string) => spareRun.answerFor(fp.value, props.character.id, echoId);
const rows = computed(() => rerollSpareRows(shown.value, answerOf, (s) => worthwhilePlan(s.advice.recommended)));
const limit = ref(12);
const shownRows = computed(() => rows.value.slice(0, limit.value));
const readCount = computed(() => shown.value.filter((e) => answerOf(e.echoId) !== null).length);
const toRead = computed(() => shown.value.filter((e) => {
  const a = answerOf(e.echoId);
  return !a || "error" in a;
}));

const summary = computed(() => {
  const n = (k: string) => rows.value.filter((r) => r.kind === k).length;
  const parts = [
    n("equip") ? `${n("equip")} to equip as ${n("equip") === 1 ? "it is" : "they are"}` : "",
    n("reroll") ? `${n("reroll")} worth a re-roll` : "",
    n("keep") ? `${n("keep")} not worth one` : "",
    n("erLoss") ? `${n("erLoss")} costing Energy Regen` : "",
    n("noSlot") ? `${n("noSlot")} with no slot` : "",
  ].filter(Boolean);
  return parts.join(", ") || "none worth a Transducer";
});
const skippedLine = computed(() => {
  const s = pool.value.skipped;
  const parts = [
    s.held ? `${s.held} held by a saved build` : "",
    s.unfinished ? `${s.unfinished} not a fully tuned 5-star (a Transducer re-rolls only those)` : "",
    s.noCost ? `${s.noCost} of a cost ${name.value} has no slot for` : "",
    s.noFit ? `${s.noFit} no slot of ${name.value}'s takes (the main-echo slot takes only another copy of the main echo, and a species goes on once)` : "",
  ].filter(Boolean);
  return parts.length ? `Not listed: ${parts.join(", ")}.` : null;
});

const erPoints = (n: number | null): string => (Math.round((n ?? 0) * 10) / 10).toFixed(1);

// reading: one job at a time, the spares shown under the chips that have no answer yet (`queued`: what this read asked
// for, so a chip turned on meanwhile does not read as queued)
const reading = ref(false);
const queued = shallowRef<Set<string>>(new Set());
const queuedRead = computed(() => [...queued.value].filter((id) => answerOf(id) !== null).length);
let controller: AbortController | null = null;
async function read(): Promise<void> {
  controller?.abort();
  const mine = new AbortController();
  controller = mine;
  const ids = toRead.value.map((e) => e.echoId);
  queued.value = new Set(ids);
  reading.value = true;
  try {
    await spareRun.runFor(fp.value, props.character.id, ids, mine.signal);
  } finally {
    if (controller === mine) {
      reading.value = false;
      controller = null;
    }
  }
}
function stop(): void {
  controller?.abort();
  controller = null;
  reading.value = false;
}
// a new pass (the account or a build changed) or new Energy Regen needs: the answers are keyed under the new ones, so
// what is being read would land where nothing reads it; stop, and the Read button offers the spares again
// (as spareRun's epochOf: the needs store wants Pinia, which a component test may not have)
const needsEpoch = (() => {
  try {
    return useEnergyNeeds().needsEpoch ?? null;
  } catch {
    return null;
  }
})();
watch([fp, () => needsEpoch?.value], stop);
onBeforeUnmount(() => controller?.abort());
</script>
