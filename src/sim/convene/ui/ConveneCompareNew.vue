<template>
  <section class="plus-card cmp" aria-labelledby="convene-compare" data-test-convene-compare>
    <div class="cmp__head">
      <h2 id="convene-compare" class="plus-section-title">Someone new</h2>
      <BetaTag feature="compareNew" />
    </div>
    <p v-if="!rows && !running" class="plus-section-sub">{{ list }} are not set up on your account. See side by side what one copy of each would add to it.</p>
    <p v-if="rows" class="cmp__answer" role="status" data-test-convene-compare-answer>{{ compareSentence(rows, characterShortName) }}</p>

    <ProgressCard v-if="running" title="Working out their teams on your account" :done="progress.done" :total="progress.total" stop="Stop" :stop-attrs="{ 'data-test-convene-compare-stop': '' }" @stop="cancel" />
    <p v-if="failed" class="cmp__failed" role="alert">wuwa_calc could not run their teams: {{ failed }}. Nothing was changed; try again.</p>

    <ul v-if="rows" class="cmp__cards">
      <li v-for="r in rows" :key="r.key" class="cmp__card" :data-test-convene-compare-card="r.key">
        <ConveneItemIcon :name="characterShortName(r.key)" :item-key="r.key" kind="resonator" size="lg" />
        <h3 class="font-semibold">{{ characterShortName(r.key) }}</h3>
        <ul class="cmp__facts">
          <li v-for="fact in newResonatorFacts(r)" :key="fact">{{ fact }}</li>
          <li v-if="costOf(r.key)" data-test-convene-compare-cost>{{ costOf(r.key) }}</li>
        </ul>
      </li>
    </ul>
    <p v-if="rows" class="cmp__note">
      Each as one copy at S0 with a weapon that is not a signature, on standard gear, beside your own builds. DPS is wuwa_calc's, damage per second: not the damage in the rows below.
    </p>
    <div class="cmp__foot">
      <button v-if="!running" type="button" class="plus-btn" data-test-convene-compare-run @click="compare">{{ rows ? "Compare again" : "Compare them" }}</button>
      <RouterLink to="/weapons?tab=selector" class="plus-link">Compare any others</RouterLink>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — two or more featured resonators the account does not have, side by side (batch 36, P2; beta
// `compareNew`). The same run as "Check <name> on my account" (useNewResonatorRun.ts), once for all of them, with the
// price of each beside it. The words are ../newResonator.ts's; no advice.
import { computed, shallowRef, watch } from "vue";
import BetaTag from "../../beta/BetaTag.vue";
import { characterShortName } from "../../display/names";
import { onAccountAdopted } from "../../storage/crossTabSync";
import ProgressCard from "../../ui/ProgressCard.vue";
import type { ResonatorPickRow } from "../../weaponValue/selector";
import { compareSentence, newResonatorFacts } from "../newResonator";
import ConveneItemIcon from "./ConveneItemIcon.vue";
import { useNewResonatorRun } from "./useNewResonatorRun";

const props = defineProps<{
  /** app keys of the featured resonators the account lacks */
  keys: readonly string[];
  /** "81 pulls on average, 60% by Jan 14" for one of them */
  // eslint-disable-next-line no-unused-vars -- the parameter of a function type
  costOf: (key: string) => string | null;
}>();

const { running, progress, failed, run, cancel } = useNewResonatorRun();
const rows = shallowRef<ResonatorPickRow[] | null>(null);
async function compare(): Promise<void> {
  const answer = await run(props.keys);
  if (answer) rows.value = answer;
}
// another set of banners is another question
watch(
  () => props.keys.join(),
  () => {
    cancel();
    rows.value = null;
  },
);
// another tab changed the account: asked again (at once from this visit's memory when nothing they count on has changed)
onAccountAdopted(() => {
  if (!rows.value && !running.value) return;
  cancel();
  void compare();
});

const list = computed(() => {
  const names = props.keys.map(characterShortName);
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
});
</script>

<style scoped>
.cmp {
  display: grid;
  gap: 0.6rem;
}
.cmp__head,
.cmp__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}
.cmp__answer {
  font-weight: 600;
  line-height: 1.4;
}
.cmp__cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
  gap: 0.6rem;
}
.cmp__card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  column-gap: 0.75rem;
  padding: 0.75rem;
  border-radius: 0.6rem;
  background: oklch(var(--b1) / 0.55);
}
.cmp__card > :first-child {
  grid-row: 1 / -1;
}
.cmp__facts {
  display: grid;
  gap: 0.25rem;
  align-content: start;
  margin-top: 0.25rem;
  font-size: var(--plus-fs-body, 0.9rem);
  line-height: 1.45;
}
/* a phone: beside the picture there were 200 px for a line of facts, and four facts read as one block */
@media (max-width: 639px) {
  .cmp__card > :first-child {
    grid-row: 1;
  }
  .cmp__card > h3 {
    align-self: center;
  }
  .cmp__facts {
    grid-column: 1 / -1;
    gap: 0.35rem;
    margin-top: 0.5rem;
  }
}
.cmp__note,
.cmp__failed {
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.45;
  color: oklch(var(--bc) / 0.75);
}
</style>
