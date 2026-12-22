<template>
  <div class="plus-run" :data-state="state" data-test-run-status>
    <span v-if="words" class="plus-status" :class="`plus-status--${TONES[state]}`" :data-state="state" :title="title" v-bind="stateAttrs">
      <span v-if="state === 'working'" class="plus-spin" aria-hidden="true"></span>
      <span v-else class="plus-status__dot" aria-hidden="true"></span>
      <span class="plus-status__text"><LiveText :text="words" /></span>
    </span>
    <button
      v-if="state === 'working' && stop"
      type="button"
      class="plus-btn plus-run__btn"
      data-test-run-stop
      v-bind="stopAttrs"
      @click="emit('stop')">
      {{ stop }}
    </button>
    <button
      v-else-if="again"
      type="button"
      class="plus-btn plus-run__btn"
      :class="{ 'plus-run__btn--due': state === 'changed' || state === 'failed' }"
      :disabled="disabled || state === 'working'"
      :title="againTitle"
      data-test-run-again
      v-bind="againAttrs"
      @click="emit('again')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="plus-run__icon" aria-hidden="true"><path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <span class="plus-run__word">{{ again }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the state of a page's figures and the one button that works them out again (src/sim/README.md,
// "The shared page pieces"; batch 31). Six plus pages each drew this: "Scoring · this browser", "Live", "1,061 engine
// runs · 1.2 s", a filled "Check again", an icon alone, or nothing. One place (the page header's `actions` slot), one
// look, one set of words:
//
//   <RunStatus :state="busy ? 'working' : changed ? 'changed' : 'fresh'" verb="Scored" busy-verb="Scoring" :at="scoredAt"
//              :done="done" :total="total" :again="SCORE_AGAIN" @again="refresh()" />
//
//   working   ◌ Scoring 12 of 26        the button waits (or is `stop`, when the page can stop the work)
//   fresh     ● Scored 4 min ago        the time ticks by itself
//   changed   ● Your account changed    the button stands out: pressing it is the next step
//   failed    ● Could not finish        the page's own Notice says why
//   idle      nothing                   no figures yet, nothing to say
//
// On a phone the button keeps its icon and its name (for a screen reader), not its word. The chip is not a live
// region: display/WorkStatus.vue says the start and the end of a long run.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { fmtAgo } from "../display/format";
import { LiveText } from "./liveText";

export type RunState = "idle" | "working" | "fresh" | "changed" | "failed";

const props = withDefaults(
  defineProps<{
    state: RunState;
    /** what the page did, in the past: "Scored", "Checked", "Planned" (with `at`: "Scored 4 min ago") */
    verb?: string;
    /** the same while it runs: "Scoring", "Checking" */
    busyVerb?: string;
    /** when the figures on screen were worked out (ms) */
    at?: number | null;
    done?: number | null;
    total?: number | null;
    /** the chip's words when the page knows better than the ones above */
    text?: string | null;
    changedText?: string;
    failedText?: string;
    /** the button's word, from display/terms.ts; no button without it */
    again?: string;
    againTitle?: string;
    /** the word of a stop button shown while it works; without it the "again" button waits */
    stop?: string;
    disabled?: boolean;
    title?: string;
    /** extra attributes for the chip and the two buttons (test hooks a spec already reads) */
    stateAttrs?: Record<string, unknown>;
    againAttrs?: Record<string, unknown>;
    stopAttrs?: Record<string, unknown>;
  }>(),
  { verb: "Worked out", busyVerb: "Working", changedText: "Your account changed", failedText: "Could not finish" },
);
const emit = defineEmits<{ again: []; stop: [] }>();

const TONES = { idle: "idle", working: "working", fresh: "ok", changed: "warn", failed: "error" } as const;

// "4 min ago" moves on its own while the page is open
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  timer = setInterval(() => (now.value = Date.now()), 30_000);
});
onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});

const words = computed<string>(() => {
  if (props.text != null) return props.text;
  switch (props.state) {
    case "working":
      return props.total ? `${props.busyVerb} ${props.done ?? 0} of ${props.total}` : props.busyVerb;
    case "fresh":
      return props.at ? `${props.verb} ${fmtAgo(props.at, Math.max(now.value, props.at))}` : props.verb;
    case "changed":
      return props.changedText;
    case "failed":
      return props.failedText;
    default:
      return "";
  }
});
</script>

<style>
.plus-run {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}
.plus-run__icon {
  flex: none;
  width: 1rem;
  height: 1rem;
}
/* the figures are behind the account: the one press that mends it stands out, without a second primary on the page */
.plus-run__btn--due:not(:disabled) {
  color: oklch(var(--p));
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.6);
}
@media (max-width: 639.98px) {
  .plus-run__btn:has(> .plus-run__icon) {
    width: var(--plus-tap, 44px);
    padding: 0;
  }
  .plus-run__icon + .plus-run__word {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
}
</style>
