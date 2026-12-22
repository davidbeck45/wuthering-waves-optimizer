<template>
  <div v-if="advice.lines.length === 5" class="mt-2">
    <button ref="opener" type="button" class="btn btn-sm btn-outline min-h-11" data-test-rlog-open :data-test-rlog-echo="advice.echoId ?? ''" @click="open">I re-rolled this</button>
    <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" data-test-rlog-sheet :aria-labelledby="titleId" @close="onClose" @keydown.esc.prevent="dialog?.close()">
      <!-- the sheet's content exists only once it has been opened: a ranking shows 20 rows and a best use, each with this
           sheet, and their closed sheets were three quarters of the tab's elements (3,045 of 4,072 on a 24-resonator account) -->
      <div v-if="shown" class="modal-box rlog-sheet max-h-[90dvh] max-w-lg p-0">
        <header class="border-b border-base-300 px-4 pb-3 pt-4">
          <div class="text-xs font-semibold text-base-content/80">{{ characterName(advice.characterId) }} · {{ slotLabel(advice.slot) }}</div>
          <h2 :id="titleId" class="text-lg font-bold leading-tight">Log a re-roll of {{ echoName(advice.echo) }}</h2>
          <p class="mt-1 text-xs text-base-content/75">What the game showed after your Transducer: the log keeps it, and a result you kept updates the echo here.</p>
        </header>

        <div v-if="!done" class="space-y-3 px-4 py-3 text-sm">
          <fieldset>
            <legend class="mb-1 text-xs font-semibold text-base-content/80">Lines you kept (locked in the game)</legend>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="l in before"
                :key="l.field"
                type="button"
                class="btn btn-sm min-h-11 h-auto py-1"
                :class="kept.has(l.field) ? 'btn-primary' : 'btn-ghost border-base-300'"
                :aria-pressed="kept.has(l.field)"
                :disabled="!kept.has(l.field) && kept.size >= 4"
                :data-test-rlog-keep="l.field"
                @click="toggle(l.field)">
                {{ kept.has(l.field) ? "Kept" : "Re-rolled" }}: {{ lineText(l.key, l.value) }}
              </button>
            </div>
            <p class="mt-1 text-xs text-base-content/75" data-test-rlog-cost>{{ kept.size }} line{{ kept.size === 1 ? "" : "s" }} kept: {{ cost }} Transducer{{ cost === 1 ? "" : "s" }} this try (the game's rule). At most four can be kept.</p>
          </fieldset>

          <fieldset>
            <legend class="mb-1 text-xs font-semibold text-base-content/80">What the game showed for each re-rolled line</legend>
            <div v-for="l in rerolled" :key="l.field" class="mb-2 rounded-lg bg-base-200 p-2" :data-test-rlog-line="l.field">
              <div class="mb-1 text-xs text-base-content/75">In place of {{ lineText(l.key, l.value) }}</div>
              <div class="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
                <label class="min-w-0">
                  <span class="sr-only">New stat in place of {{ lineText(l.key, l.value) }}</span>
                  <select class="select select-bordered w-full min-h-11" :value="picks.get(l.field)?.key ?? ''" :data-test-rlog-stat="l.field" @change="onStat(l.field, ($event.target as HTMLSelectElement).value)">
                    <option value="" disabled>Stat</option>
                    <option v-for="k in statChoices(l.field)" :key="k" :value="k">{{ statName(k) }}</option>
                  </select>
                </label>
                <label class="min-w-0">
                  <span class="sr-only">Its value</span>
                  <select class="select select-bordered w-full min-h-11" :value="picks.get(l.field)?.value ?? ''" :disabled="!picks.get(l.field)?.key" :data-test-rlog-value="l.field" @change="onValue(l.field, Number(($event.target as HTMLSelectElement).value))">
                    <option value="" disabled>Value</option>
                    <option v-for="v in valueChoices(l.field)" :key="v" :value="v">{{ valueText(picks.get(l.field)!.key, v) }}</option>
                  </select>
                </label>
              </div>
            </div>
          </fieldset>

          <p v-if="!inInventory(advice.echoId)" class="text-xs opacity-80" data-test-rlog-inline>This echo is saved inside {{ characterName(advice.characterId) }}'s build, not in your inventory: the try is logged, but the echo is not changed here. Edit it in the build if you kept the new lines.</p>
          <p v-if="error" class="text-xs text-error" role="alert">{{ error }}</p>

          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button type="button" class="btn btn-primary min-h-11" :disabled="!valid || saving" data-test-rlog-save="kept" @click="submit('kept')">I kept the new lines</button>
            <button type="button" class="btn min-h-11" :disabled="!valid || saving" data-test-rlog-save="discarded" @click="submit('discarded')">I discarded them</button>
          </div>
          <p v-if="saving" class="text-xs text-base-content/75" aria-live="polite">Measuring the new lines with the calculator…</p>
        </div>

        <div v-else class="space-y-2 px-4 py-3 text-sm" data-test-rlog-done aria-live="polite">
          <p class="font-semibold">Logged: {{ done.entry.result === "kept" ? "you kept the new lines" : "you discarded them" }}, {{ done.entry.cost }} Transducer{{ done.entry.cost === 1 ? "" : "s" }}.</p>
          <p v-if="done.entry.measured != null" data-test-rlog-measured>The new lines: {{ signedPct(done.entry.measured, 2) }} {{ measureScale(characterName(advice.characterId), done.entry.erNeed) }}, against the lines before (the calculator's own score).</p>
          <p v-else class="opacity-80">The calculator could not score the new lines; the try is logged without a measure.</p>
          <template v-if="done.writable">
            <p v-if="!skipped" data-test-rlog-will-write>When you close this, {{ echoName(advice.echo) }} in your inventory takes the new lines and the Echo Lab reads your account again. "Your re-rolls" below keeps an Undo.</p>
            <p v-else class="opacity-80" data-test-rlog-skipped>The echo keeps its old lines; the try stays in the log.</p>
            <button v-if="!skipped" type="button" class="btn min-h-11" data-test-rlog-skip @click="skipped = true">Don't change the echo</button>
          </template>
          <p v-else-if="done.inline && done.entry.result === 'kept'" class="opacity-80">The echo is inside the build, so it is not changed here.</p>
          <p v-if="done.notKept" class="text-error" role="alert">This browser refused to keep the log (its storage may be full): the entry is shown until you leave the page.</p>
        </div>

        <div class="modal-action mt-0 border-t border-base-300 px-4 py-3">
          <form method="dialog"><button class="btn min-h-11" data-test-rlog-close>Close</button></form>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop"><button aria-label="Close" tabindex="-1">close</button></form>
    </dialog>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — "I re-rolled this" (batch 8, lane `reroll-log`): on every Transducers ranking row and on
// the best use, a sheet (a bottom sheet on a phone, a real <dialog>: Escape closes, focus goes back to the button) where
// the player says which lines they kept and what the game showed for the others, then whether they kept the result.
// The Transducers spent follow from the lines kept; the stats offered for a re-rolled line are those the kept lines do
// not hold and no other new line already took, the values are the tiers the game rolls for that stat.
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import type { LockPlan, RerollAdviceResult } from "./rerollAdvice";
import { costOfTry, afterLines, measureScale, statsOpen, validTry, type LogLine } from "./rerollLog";
import { useRerollLog, type LogTryOutcome } from "./rerollLogStore";
import { characterName, echoName, lineText, signedPct, slotLabel } from "./echoLabView";
import { SUBSTAT_LABELS, rollTiers, type SubstatKey } from "../substats/substatWeights";

const props = defineProps<{
  advice: RerollAdviceResult;
  plan: LockPlan | null;
}>();

const rlog = useRerollLog();
const { inInventory } = rlog;
const dialog = ref<HTMLDialogElement | null>(null);
const opener = ref<HTMLButtonElement | null>(null);
const titleId = `rlog-${props.advice.characterId}-${props.advice.slot}-${Math.random().toString(36).slice(2, 7)}`;

const before = computed<LogLine[]>(() => props.advice.lines.map((l) => ({ field: l.field, key: l.key, value: l.value })).sort((a, b) => a.field - b.field));
const kept = ref(new Set<number>());
const picks = ref(new Map<number, { key: string; value: number }>());
const saving = ref(false);
const error = ref<string | null>(null);
const done = ref<LogTryOutcome | null>(null);
const skipped = ref(false);
let settled = false;

const rerolled = computed(() => before.value.filter((l) => !kept.value.has(l.field)));
const cost = computed(() => costOfTry(kept.value.size));
const keptKeys = computed(() => before.value.filter((l) => kept.value.has(l.field)).map((l) => l.key));
const valid = computed(() => validTry(before.value, [...kept.value], picks.value));

const statName = (k: string): string => SUBSTAT_LABELS[k as SubstatKey] ?? k;
const isFlat = (k: string): boolean => k.endsWith("_FLAT");
const valueText = (k: string, v: number): string => (isFlat(k) ? String(v) : `${v}%`);

/** stats a re-rolled line may show: not held by a kept line, not taken by another new line */
function statChoices(field: number): string[] {
  const taken = new Set([...picks.value].filter(([f]) => f !== field && !kept.value.has(f)).map(([, p]) => p.key));
  return statsOpen(keptKeys.value).filter((k) => !taken.has(k));
}
const valueChoices = (field: number): readonly number[] => {
  const key = picks.value.get(field)?.key;
  return key ? rollTiers(key as SubstatKey) : [];
};

function reset(): void {
  kept.value = new Set(props.plan?.lockedFields ?? []);
  picks.value = new Map();
  saving.value = false;
  error.value = null;
  done.value = null;
  skipped.value = false;
  settled = false;
}

/** the sheet has been opened at least once (its content stays after that, so a close can fade out what it showed) */
const shown = ref(false);
async function open(): Promise<void> {
  // pressed again before the browser reported the last closing: the kept result is written first, or reset() loses it
  settle();
  reset();
  shown.value = true;
  await nextTick();
  dialog.value?.showModal?.();
}

/** a kept result goes on the echo once the sheet is closed (or the row goes away with it open): the account change makes
 *  the Echo Lab read everything again, which would take the sheet away under the player's finger */
function settle(): void {
  const d = done.value;
  if (!d?.writable || settled) return;
  settled = true;
  if (skipped.value) rlog.skipWrite(d.entry.id);
  else rlog.writeLines(d.entry.id);
}

function onClose(): void {
  // the browser puts focus back on the opener of a modal dialog; a browser that does not gets it here
  if (document.activeElement === document.body) opener.value?.focus();
  settle();
}
onBeforeUnmount(settle);

function toggle(field: number): void {
  const next = new Set(kept.value);
  if (next.has(field)) next.delete(field);
  else if (next.size < 4) next.add(field);
  kept.value = next;
  // a pick that the new kept lines rule out goes
  const m = new Map(picks.value);
  for (const f of [...m.keys()]) if (next.has(f)) m.delete(f);
  const keys = before.value.filter((l) => next.has(l.field)).map((l) => l.key);
  for (const [f, p] of [...m]) if (keys.includes(p.key)) m.delete(f);
  picks.value = m;
}

function onStat(field: number, key: string): void {
  const m = new Map(picks.value);
  const tiers = rollTiers(key as SubstatKey);
  m.set(field, { key, value: tiers.includes(m.get(field)?.value ?? NaN) ? m.get(field)!.value : NaN });
  picks.value = m;
}
function onValue(field: number, value: number): void {
  const m = new Map(picks.value);
  const p = m.get(field);
  if (p) m.set(field, { ...p, value });
  picks.value = m;
}

async function submit(result: "kept" | "discarded"): Promise<void> {
  if (!valid.value || saving.value) return;
  saving.value = true;
  error.value = null;
  try {
    const keptFields = [...kept.value];
    done.value = await rlog.logTry({ advice: props.advice, keptFields, after: afterLines(before.value, keptFields, picks.value), result });
    // closed while the engine measured: the sheet's close has passed, so the write happens now
    if (!dialog.value?.open) settle();
  } catch (err) {
    error.value = `The try was not logged: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    saving.value = false;
  }
}

</script>

<style scoped>
.rlog-sheet {
  overscroll-behavior: contain;
}
</style>
