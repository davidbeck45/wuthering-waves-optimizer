<template>
  <Fold v-model:open="open" class="echo-lab__odds" card data-test-tune-now>
    <template #title>Tuning one now?</template>
    <div class="tune-now">
      <p class="tune-now__lead">Enter each line as it opens in the game, and read whether the next one is worth its Tuners.</p>

      <div class="tune-now__pick">
        <label class="tune-now__who">
          <span class="tune-now__label">For</span>
          <select :value="characterId" class="select select-bordered select-sm" data-test-tune-now-character @change="pick(($event.target as HTMLSelectElement).value, slot)">
            <option v-for="c in sorted" :key="c.id" :value="c.id">{{ characterName(c.id) }}</option>
          </select>
        </label>
        <SegControl :model-value="slot" label="Slot" :options="slotOptions" @update:model-value="(s: number) => pick(characterId, s)" />
      </div>
      <p v-if="worn" class="tune-now__worn" data-test-tune-now-worn>
        <b>To beat:</b> {{ echoName(worn.echo) }}, {{ worn.cost }}-cost, {{ mainLabel(worn.main) }}<template v-if="worn.lines.length">. {{ worn.lines.map((l) => lineText(l.key, l.value)).join(" · ") }}</template>
      </p>

      <!-- the answer: above the buttons, in a box of one height, so nothing moves under the thumb -->
      <div class="tune-now__answer" :data-kind="answer?.kind ?? 'wait'" data-test-tune-now-answer aria-live="polite">
        <WorkFailed v-if="failed" what="This slot" :error="failed" @again="ask" />
        <template v-else-if="answer">
          <strong data-test-tune-now-headline>{{ answer.headline }}</strong>
          <span data-test-tune-now-why>{{ answer.why }}</span>
        </template>
        <span v-else class="tune-now__wait"><span class="loading loading-spinner loading-sm" aria-hidden="true"></span> Reading what {{ characterName(characterId) }} wears…</span>
      </div>

      <ol class="tune-now__lines" aria-label="Lines on this echo" data-test-tune-now-lines>
        <li v-for="n in 5" :key="n" :class="{ 'is-open': lines[n - 1] }">
          <span class="tune-now__level">+{{ n * 5 }}</span>
          <span>{{ lines[n - 1] ? lineText(lines[n - 1]!.key, lines[n - 1]!.value) : "–" }}</span>
        </li>
      </ol>

      <div v-if="lines.length < 5" ref="pad" class="tune-now__pad">
        <template v-if="!stat">
          <p id="tune-now-ask" class="tune-now__label">Which stat opened at +{{ (lines.length + 1) * 5 }}?</p>
          <div class="tune-now__grid" role="group" aria-labelledby="tune-now-ask">
            <button v-for="key in SUBSTAT_KEYS" :key="key" type="button" class="plus-btn" :disabled="lines.some((l) => l.key === key)" :data-test-tune-now-stat="key" @click="chooseStat(key)">
              {{ SUBSTAT_SHORT_LABELS[key] }}
            </button>
          </div>
        </template>
        <template v-else>
          <p id="tune-now-ask" class="tune-now__label">How much {{ SUBSTAT_SHORT_LABELS[stat] }}?</p>
          <div class="tune-now__grid tune-now__grid--values" role="group" aria-labelledby="tune-now-ask">
            <button v-for="value in tierOdds(stat).values" :key="value" type="button" class="plus-btn" :data-test-tune-now-value="value" @click="chooseValue(value)">
              {{ valueText(stat, value) }}
            </button>
            <button type="button" class="plus-btn plus-btn--ghost" data-test-tune-now-other @click="chooseStat(null)">Other stat</button>
          </div>
        </template>
      </div>

      <div v-if="lines.length" class="tune-now__acts">
        <button type="button" class="plus-btn" data-test-tune-now-back @click="back">Take back +{{ lines.length * 5 }}</button>
        <button type="button" class="plus-btn" data-test-tune-now-next @click="next">Start the next echo</button>
      </div>

      <Fold v-if="answer && answer.kind !== 'never'" v-model:open="costOpen" title="What a better one costs" data-test-tune-now-cost>
        <div class="tune-now__cost">
          <p v-if="cost" data-test-tune-now-cost-text>{{ costText }}</p>
          <p v-else-if="cost === null">With this rule no echo gets through here.</p>
          <p v-else-if="costFailed">The cost could not be worked out.</p>
          <p v-else class="tune-now__wait"><span class="loading loading-spinner loading-sm" aria-hidden="true"></span> Counting…</p>
          <EchoLabCostSource />
        </div>
      </Fold>
      <Fold data-test-tune-now-how>
        <div class="tune-now__cost">
          <p>The echo is taken to have the set, cost and main stat of the one worn. Its chance counts everything the lines still to come can be, against {{ characterName(characterId) }}'s damage per rotation with the one worn.</p>
          <p>It is worth going on while that chance is at least {{ GO_ON_TEXT }} of a new echo's. On the slots it was tried on, that costs at most 1% more Tuners than the cheapest order there is.</p>
          <p>Only damage counts: an echo that wins here can still leave a resonator short of Energy Regen.</p>
          <EchoLabOddsSource />
        </div>
      </Fold>
    </div>
  </Fold>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — "Tuning one now?", the first card of Level next (batch 36, E1). A phone beside the game: two
// presses a line (the stat, its value), no typing, and one answer. The slot is read by the engine once (tuneSlot.ts);
// every press after that is counted here (tuneNow.ts).
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import Fold from "../ui/Fold.vue";
import SegControl from "../ui/SegControl.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import { SUBSTAT_KEYS, SUBSTAT_SHORT_LABELS, isFlatSubstat, type SubstatKey } from "../substats/substatWeights";
import type { LabCharacterSummary } from "./bestOwner";
import EchoLabCostSource from "./EchoLabCostSource.vue";
import EchoLabOddsSource from "./EchoLabOddsSource.vue";
import { getEchoLabClient } from "./echoLabClient";
import { characterName, echoName, lineText, mainLabel } from "./echoLabView";
import { stopCostText } from "./tunerBudget";
import { tierOdds } from "./rolls";
import { GO_ON_TEXT, tuneAnswer } from "./tuneNow";
import type { SlotCost, TuneSlotResult } from "./tuneSlot";
import { useEchoLab } from "./useEchoLab";
import { useTuneNow } from "./useTuneNow";

const props = defineProps<{ characters: readonly LabCharacterSummary[]; preferred?: string | null }>();

const { echo, load, choose, addLine, takeBack, startOver } = useTuneNow();
load();
const open = ref(echo.value.lines.length > 0);
const lines = computed(() => echo.value.lines);
const sorted = computed(() => [...props.characters].sort((a, b) => characterName(a.id).localeCompare(characterName(b.id))));

/** the one chosen here, else the one open in the calculator, else the first: a resonator who left the account is passed over */
const characterId = computed(() => [echo.value.characterId, props.preferred].find((id) => id && props.characters.some((c) => c.id === id)) ?? sorted.value[0]?.id ?? "");
const slots = computed(() => props.characters.find((c) => c.id === characterId.value)?.slots ?? []);
const slot = computed(() => (slots.value[echo.value.slot] ? echo.value.slot : Math.max(0, slots.value.findIndex(Boolean))));
const worn = computed(() => slots.value[slot.value] ?? null);
const slotOptions = computed(() => [0, 1, 2, 3, 4].map((s) => ({ value: s, label: s === 0 ? "Main" : String(s + 1), disabled: !slots.value[s], attrs: { "data-test-tune-now-slot": s } })));

function pick(id: string, s: number): void {
  choose(id, s);
}

// ── the slot, from the engine ──
const ready = shallowRef<TuneSlotResult | null>(null);
const failed = ref<string | null>(null);
const cost = shallowRef<SlotCost | undefined>(undefined);
const costOpen = ref(false);
const costFailed = ref(false);
let running: AbortController | null = null;
const known = new Map<string, TuneSlotResult>();
const lab = useEchoLab();

async function ask(): Promise<void> {
  running?.abort();
  failed.value = null;
  ready.value = null;
  cost.value = undefined;
  costFailed.value = false;
  if (!open.value || !worn.value) return;
  const { account, fingerprint } = lab.snapshot();
  const at = `${fingerprint}|${characterId.value}|${slot.value}`;
  const own = (running = new AbortController());
  try {
    const result = known.get(at) ?? (await getEchoLabClient().run({ kind: "tuneSlot", characterId: characterId.value, slot: slot.value }, account, { signal: own.signal }));
    if (own.signal.aborted) return;
    known.set(at, result);
    ready.value = result;
    if (costOpen.value) void askCost();
  } catch (error) {
    if (!own.signal.aborted) failed.value = error instanceof Error ? error.message : String(error);
  }
}
async function askCost(): Promise<void> {
  const own = running;
  if (!own || !ready.value || cost.value !== undefined) return;
  costFailed.value = false;
  try {
    const result = await getEchoLabClient().run({ kind: "tuneCost", characterId: characterId.value, slot: slot.value }, lab.snapshot().account, { signal: own.signal });
    if (!own.signal.aborted) cost.value = result;
  } catch {
    if (!own.signal.aborted) costFailed.value = true;
  }
}
watch([open, characterId, slot, () => props.characters], () => void ask(), { immediate: true });
watch(costOpen, (now) => now && void askCost());
onBeforeUnmount(() => running?.abort());

const answer = computed(() => (ready.value ? tuneAnswer(ready.value, lines.value) : null));
const costText = computed(() => (cost.value ? stopCostText(cost.value) : ""));

// ── the buttons ──
const pad = ref<HTMLElement | null>(null);
const stat = ref<SubstatKey | null>(null);
// another tab may add the very line being entered here
watch(lines, () => (stat.value = null));
/** the keyboard's place goes on with the question */
const toPad = async (): Promise<void> => {
  await nextTick();
  pad.value?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
};
const chooseStat = (key: SubstatKey | null): void => {
  stat.value = key;
  void toPad();
};
const chooseValue = (value: number): void => {
  if (stat.value) addLine(stat.value, value, { characterId: characterId.value, slot: slot.value });
  void toPad();
};
const back = (): void => {
  takeBack();
  void toPad();
};
const next = (): void => {
  startOver();
  void toPad();
};
const valueText = (key: SubstatKey, value: number): string => (isFlatSubstat(key) ? String(value) : `${value}%`);
</script>

<style scoped>
.tune-now {
  display: grid;
  gap: 0.75rem;
  max-width: 34rem;
}
.tune-now__lead,
.tune-now__worn,
.tune-now__cost {
  font-size: var(--plus-fs-small);
  line-height: 1.45;
}
.tune-now__worn {
  overflow-wrap: anywhere;
}
.tune-now__label {
  font-size: var(--plus-fs-small);
  font-weight: 600;
}
.tune-now__pick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}
.tune-now__who {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.tune-now__answer {
  display: grid;
  align-content: center;
  gap: 0.15rem;
  min-height: 6.2rem;
  padding: 0.7rem 0.9rem;
  border-radius: var(--plus-r-control);
  background: oklch(var(--bc) / 0.06);
  font-size: var(--plus-fs-body);
  line-height: 1.4;
}
.tune-now__answer strong {
  font-size: 1.3rem;
  line-height: 1.2;
}
.tune-now__answer[data-kind="go"],
.tune-now__answer[data-kind="equip"] {
  background: oklch(var(--su) / 0.13);
  box-shadow: inset 0 0 0 1px oklch(var(--su) / 0.4);
}
.tune-now__answer[data-kind="feed"] {
  background: oklch(var(--wa) / 0.13);
  box-shadow: inset 0 0 0 1px oklch(var(--wa) / 0.4);
}
.tune-now__wait {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.tune-now__lines {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.3rem;
}
.tune-now__lines li {
  display: grid;
  gap: 0.1rem;
  align-content: start;
  padding: 0.35rem 0.2rem;
  border-radius: var(--plus-r-control);
  background: oklch(var(--bc) / 0.05);
  font-size: var(--plus-fs-micro);
  line-height: 1.25;
  text-align: center;
}
.tune-now__lines .is-open {
  background: oklch(var(--bc) / 0.12);
  font-weight: 600;
}
.tune-now__level {
  color: oklch(var(--bc) / 0.75);
  font-weight: 400;
}
/* the darker tile of an open line takes the muted text under AA on dark and nord */
.is-open .tune-now__level {
  color: inherit;
}
.tune-now__pad {
  display: grid;
  align-content: start;
  gap: 0.45rem;
}
.tune-now__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.4rem;
}
.tune-now__grid .plus-btn {
  min-height: 44px;
  padding-inline: 0.3rem;
}
.tune-now__acts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.tune-now__cost {
  display: grid;
  gap: 0.5rem;
}
</style>
