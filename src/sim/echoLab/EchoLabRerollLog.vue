<template>
  <section class="rounded-box border border-base-300 bg-base-100 p-4" data-test-rlog-section aria-labelledby="rlog-title">
    <h3 id="rlog-title" class="text-base font-bold">Your re-rolls</h3>
    <p v-if="!entries.length" class="mt-1 text-sm opacity-80" data-test-rlog-empty>
      Log a Transducer try with "I re-rolled this" on a row above: the echo is updated here when you keep the result, and a few logged tries show how lucky they were and whether the game lets a re-rolled line come back as the stat it was.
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

      <div class="mt-3 rounded-lg bg-base-200 p-3 text-sm" data-test-rlog-rule>
        <h4 class="text-xs font-semibold text-base-content/80">What your log says about the game's rule</h4>
        <template v-if="rule.verdict === 'seen'">
          <p class="mt-1" data-test-rlog-rule-seen>
            The game lets a re-rolled line come back as the stat it was: seen {{ rule.seen }} time{{ rule.seen === 1 ? "" : "s" }} in your {{ rule.tries }} tr{{ rule.tries === 1 ? "y" : "ies" }}. That is the tab's default.
          </p>
          <p v-if="!view.repeat" class="mt-1" data-test-rlog-rule-back>
            The ranking is reading it the other way now (the switch is off):
            <RouterLink class="link link-primary" :to="repeatTo" data-test-rlog-rule-back-link>read it with re-rolled lines able to come back</RouterLink>.
          </p>
        </template>
        <template v-else-if="rule.tries">
          <p class="mt-1" data-test-rlog-rule-none>
            No re-rolled line came back as a stat re-rolled in that try, in {{ rule.tries }} tr{{ rule.tries === 1 ? "y" : "ies" }}. If the game allowed it, about {{ rule.expected.toFixed(1) }} would be expected, and seeing none would happen by luck {{ pct(rule.pNone, rule.pNone < 0.1 ? 1 : 0) }} of the time.
          </p>
          <p v-if="rule.verdict === 'unlikely' && view.repeat" class="mt-1" data-test-rlog-rule-suggest>
            That is unlikely by luck alone. You can read the ranking the other way:
            <RouterLink class="link link-primary" :to="noRepeatTo" data-test-rlog-rule-link>re-rolled lines never come back as the stat they were</RouterLink>.
          </p>
          <p v-else-if="rule.verdict === 'unlikely'" class="mt-1 opacity-80">The ranking already reads it that way.</p>
          <p v-else class="mt-1 opacity-80">Too few tries to tell: keep logging.</p>
        </template>
        <p v-else class="mt-1 opacity-80">No try re-rolled a line yet.</p>
      </div>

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
// the totals against what the chances shown would give, and what the log says about the game's unpublished rule. It
// suggests the tab's switch only when none came back and luck would give that under 5 %; it never flips it.
import { computed, reactive, ref } from "vue";
import { useRoute } from "vue-router";
import type { RerollAdviceResult } from "./rerollAdvice";
import { viewToQuery, type TransducerView } from "./transducerView";
import { cameBack, choiceNote, logTotals, measureScale, type RerollLogEntry } from "./rerollLog";
import { useRerollLog } from "./rerollLogStore";
import { characterName, echoName, lineText, pct, signedPct, slotLabel } from "./echoLabView";

const props = defineProps<{
  advices: readonly RerollAdviceResult[];
  view: TransducerView;
}>();

const rlog = useRerollLog();
const route = useRoute();
const entries = rlog.entries;
const limit = ref(20);
const shown = computed(() => entries.value.slice(0, limit.value));
const totals = computed(() => logTotals(entries.value));
const rule = computed(() => cameBack(entries.value));
const noRepeatTo = computed(() => ({ path: route.path, query: { ...route.query, ...viewToQuery({ ...props.view, repeat: false }) } }));
const repeatTo = computed(() => ({ path: route.path, query: { ...route.query, ...viewToQuery({ ...props.view, repeat: true }) } }));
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
