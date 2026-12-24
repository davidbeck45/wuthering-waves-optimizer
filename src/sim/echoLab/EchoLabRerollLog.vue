<template>
  <section class="rounded-box border border-base-300 bg-base-100 p-4" data-test-rlog-section aria-labelledby="rlog-title">
    <h3 id="rlog-title" class="text-base font-bold">Your re-rolls</h3>
    <p v-if="!entries.length" class="mt-1 text-sm opacity-80" data-test-rlog-empty>
      Log a Transducer try with "I re-rolled this" on a row above: the echo is updated here when you keep the result, and a few logged tries show how lucky they were.
    </p>
    <template v-else>
      <p class="mt-1 text-sm opacity-80">The Transducer tries you logged, in this browser, and what they add up to.</p>

      <dl class="rlog-totals mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-3" data-test-rlog-totals>
        <div><dt class="text-xs text-base-content/75">Transducers spent</dt><dd class="font-semibold" data-test-rlog-spent>{{ totals.transducers }} over {{ totals.tries }} tr{{ totals.tries === 1 ? "y" : "ies" }}</dd></div>
        <div>
          <dt class="text-xs text-base-content/75">Tries that beat the lines before</dt>
          <dd class="font-semibold" data-test-rlog-beat>{{ totals.beat }} of {{ totals.compared }}<span class="font-normal opacity-80">; the chances shown then expect about {{ totals.beatExpected.toFixed(1) }}</span></dd>
        </div>
        <div>
          <dt class="text-xs text-base-content/75">Gain you kept, added over the echoes (each a share of that resonator's rotation damage)</dt>
          <dd class="font-semibold" data-test-rlog-gain>{{ signedPct(totals.gainKept, 2) }}<span class="font-normal opacity-80">; the expected gains shown then, over the same {{ totals.compared }} measured tr{{ totals.compared === 1 ? "y" : "ies" }} kept or discarded (each counting a better result kept, a worse one discarded), add to {{ signedPct(totals.gainExpected, 2) }}</span></dd>
        </div>
      </dl>

      <ul class="mt-3 space-y-2" data-test-rlog-list>
        <li v-for="e in shown" :key="e.id" class="rounded-lg border border-base-300 p-3 text-sm" :data-test-rlog-entry="e.id">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3">
            <div class="min-w-0 font-semibold">{{ characterName(e.characterId) }}'s {{ echoName(e.echo) }} <span class="font-normal opacity-70">· {{ slotLabel(e.slot) }}</span></div>
            <div class="text-xs text-base-content/75">{{ dateText(e.at) }}</div>
          </div>
          <div class="mt-1 text-xs" data-test-rlog-entry-result>
            {{ e.result === "kept" ? "Kept the new lines" : "Discarded them" }}<template v-if="e.undone"> (undone: the echo keeps its old lines)</template> · {{ e.keptFields.length }} line{{ e.keptFields.length === 1 ? "" : "s" }} locked · {{ e.cost }} Transducer{{ e.cost === 1 ? "" : "s" }}
          </div>
          <div class="mt-1.5 flex flex-wrap gap-1">
            <template v-for="(l, i) in e.before" :key="l.field">
              <span v-if="e.keptFields.includes(l.field)" class="el-chip el-chip--keep" :aria-label="`Locked ${lineText(l.key, l.value)}`">Locked {{ lineText(l.key, l.value) }}</span>
              <span v-else class="el-chip el-chip--reroll" :aria-label="`${lineText(l.key, l.value)} became ${lineText(e.after[i].key, e.after[i].value)}`">{{ lineText(l.key, l.value) }} → {{ lineText(e.after[i].key, e.after[i].value) }}</span>
            </template>
          </div>
          <div class="mt-1.5 text-xs" data-test-rlog-entry-gain>
            <template v-if="e.measured != null">The new lines: {{ signedPct(e.measured, 2) }} {{ measureScale(characterName(e.characterId), e.erNeed) }}</template>
            <template v-else>Not measured</template>
            <template v-if="e.advice"> · expected gain shown then {{ signedPct(e.advice.expectedGain, 2) }}, chance to improve {{ pct(e.advice.pImprove, 0) }}</template>
          </div>
          <p v-if="choiceNote(e, (x) => signedPct(x, 2))" class="mt-1 text-xs font-semibold" :data-test-rlog-entry-note="e.id">{{ choiceNote(e, (x) => signedPct(x, 2)) }}</p>
          <p v-if="pendingWrite(e)" class="mt-1 text-xs" :data-test-rlog-entry-pending="e.id">Not on the echo yet: the page was left (or the echo changed) before the sheet closed, so the new lines were not written.</p>
          <p v-if="!e.written && e.result === 'kept' && !e.echoId" class="mt-1 text-xs text-base-content/75">Inside the build, not the inventory: not written here.</p>
          <p v-if="messages.get(e.id)" class="mt-1 text-xs" role="status">{{ messages.get(e.id) }}</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <button v-if="pendingWrite(e)" type="button" class="btn btn-sm min-h-11" :data-test-rlog-entry-write="e.id" @click="doWrite(e.id)">Put the new lines on the echo</button>
            <button v-if="e.written && !e.undone" type="button" class="btn btn-sm min-h-11" :data-test-rlog-entry-undo="e.id" @click="doUndo(e.id)">Undo: put the old lines back</button>
            <button type="button" class="btn btn-sm btn-ghost min-h-11" :data-test-rlog-entry-remove="e.id" :aria-label="`Remove this entry: ${characterName(e.characterId)}'s ${echoName(e.echo)}, ${dateText(e.at)}`" @click="rlog.remove(e.id)">Remove</button>
          </div>
        </li>
      </ul>
      <button v-if="entries.length > shown.length" type="button" class="btn btn-sm btn-ghost mt-2 min-h-11" @click="limit += 20">Show {{ Math.min(20, entries.length - shown.length) }} more</button>
    </template>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — "Your re-rolls" (batch 8, lane `reroll-log`), at the end of the Transducers tab: the
// logged tries newest first (before → after as chips, the engine's measure beside the expected gain shown at the time),
// and the totals against what the chances shown would give.
import { computed, reactive, ref } from "vue";
import { choiceNote, logTotals, measureScale, type RerollLogEntry } from "./rerollLog";
import { useRerollLog } from "./rerollLogStore";
import { characterName, echoName, lineText, pct, signedPct, slotLabel } from "./echoLabView";

const rlog = useRerollLog();
const entries = rlog.entries;
const limit = ref(20);
const shown = computed(() => entries.value.slice(0, limit.value));
const totals = computed(() => logTotals(entries.value));
const messages = reactive(new Map<string, string>());

const dateText = (at: number): string => new Date(at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

/** A kept result on an inventory echo that never reached it: the sheet writes on its close, which a reload, Back out of
 *  the app or a closed tab skip. The open sheet's own entry is not shown here (the dialog is modal and writes on close). */
const pendingWrite = (e: RerollLogEntry): boolean => e.result === "kept" && !e.written && !e.undone && Boolean(e.echoId) && rlog.inInventory(e.echoId);

function doWrite(id: string): void {
  const r = rlog.writeLines(id);
  messages.set(id, r === "done" ? "The echo has the new lines now." : r === "changed" ? "The echo's lines changed since the try: they are left as they are now." : "The echo is no longer in your inventory.");
}

function doUndo(id: string): void {
  const r = rlog.undo(id);
  messages.set(id, r === "done" ? "The old lines are back on the echo." : r === "changed" ? "The echo was edited since: its lines are left as they are now." : "The echo is no longer in your inventory.");
}
</script>
