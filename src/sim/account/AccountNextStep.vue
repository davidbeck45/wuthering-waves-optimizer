<template>
  <section class="acc-next" :data-kind="step.kind" aria-labelledby="acc-next-title" data-test-account-next>
    <div class="acc-next__eyebrow">Next step</div>
    <div class="acc-next__row">
      <CharacterAvatar v-if="step.characterId" :id="step.characterId" :size="40" dot title="" />
      <span v-else-if="step.kind === 'checking' || step.kind === 'wait'" class="acc-next__mark" aria-hidden="true"><span class="plus-spin"></span></span>
      <span v-else class="acc-next__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="step.kind === 'done' ? 'M5 13l4 4L19 7' : 'M21 21l-4.3-4.3M11 18a7 7 0 100-14 7 7 0 000 14z'" /></svg>
      </span>
      <div class="acc-next__words">
        <h2 id="acc-next-title" class="acc-next__title">{{ step.title }}</h2>
        <p class="acc-next__text">{{ step.text }}</p>
      </div>
      <p v-if="step.gain" class="acc-next__gain plus-num">
        <b class="acc-gain-up" data-test-account-next-gain>{{ step.gain.text }}</b>
        <span>{{ step.gain.of }}</span>
      </p>
    </div>
    <div class="acc-next__actions">
      <RouterLink v-if="step.to && step.button" :to="step.to" class="plus-btn plus-btn--primary" data-test-account-next-go>{{ step.button }}</RouterLink>
      <button v-else-if="step.button" type="button" class="plus-btn plus-btn--primary" data-test-account-next-go @click="act">{{ step.button }}</button>
      <button v-if="step.offerCheck" type="button" class="plus-btn" title="Looks for better echoes you already own, about a second for each resonator. Nothing is saved." data-test-account-next-check @click="startCheck">Check my echoes</button>
      <button ref="all" type="button" class="plus-btn plus-btn--ghost" :class="{ 'acc-next__all--spare': step.offerCheck }" data-test-account-next-all @click="emit('all')">All next steps</button>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the one next step under /account's best team (nextStep.ts says which).
import { nextTick, ref } from "vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import type { NextStep } from "./nextStep";

const props = defineProps<{ step: NextStep }>();
const emit = defineEmits<{ check: []; open: [characterId: string]; all: [] }>();
const all = ref<HTMLButtonElement | null>(null);
/** the pressed button goes while the check runs: the focus stays in the card */
async function startCheck(): Promise<void> {
  emit("check");
  await nextTick();
  all.value?.focus({ preventScroll: true });
}
function act(): void {
  if (props.step.kind === "check") void startCheck();
  else if (props.step.characterId) emit("open", props.step.characterId);
}
</script>

<style scoped>
.acc-next {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  padding: 0.8rem 0.9rem;
  border-radius: var(--plus-r-card);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.45);
}
.acc-next__eyebrow {
  font-size: var(--plus-fs-small);
  font-weight: 600;
  color: oklch(var(--bc) / 0.72);
}
.acc-next__row {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}
.acc-next__mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 9999px;
  color: oklch(var(--p));
  background: oklch(var(--p) / 0.12);
}
.acc-next__mark svg {
  width: 20px;
  height: 20px;
}
.acc-next__words {
  flex: 1;
  min-width: 0;
}
.acc-next__title {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.3;
}
/* two lines are kept whatever the step says, so the page under it holds still while the step changes */
.acc-next__text {
  min-height: 2.7em;
  font-size: var(--plus-fs-small);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.75);
}
.acc-next__gain {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-end;
  font-size: var(--plus-fs-micro);
  color: oklch(var(--bc) / 0.72);
}
.acc-next__gain b {
  font-size: 1.2rem;
  font-weight: 750;
  line-height: 1.2;
}
.acc-next__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  min-height: 2.5rem;
}
/* a phone wraps the longer titles onto a second line: that room is kept too, and a short step stands in its middle */
@media (max-width: 767px) {
  .acc-next__words {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 4.8rem;
  }
  .acc-next__text {
    min-height: 0;
  }
  /* three buttons take two rows: the list "All next steps" goes to is the next thing on the page */
  .acc-next__all--spare {
    display: none;
  }
}
/* a 360 px phone at 130 %: without the face the title keeps one line, and the button stays over the bottom bar */
@media (max-width: 385px) {
  .acc-next {
    gap: 0.35rem;
    padding-block: 0.6rem;
  }
  .acc-next__words {
    min-height: 3.4rem;
  }
  .acc-next__row > :first-child:not(.acc-next__words) {
    display: none;
  }
}
@media (pointer: coarse) {
  .acc-next__actions {
    min-height: var(--plus-tap);
  }
}
</style>
