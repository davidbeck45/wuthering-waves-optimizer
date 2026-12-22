<template>
  <section class="wt-ranswer" :data-wt-view="view" aria-label="The answer" :aria-busy="busy" data-test-roster-answer>
    <div v-for="s in sides" :key="s.key" class="wt-ranswer__side" :data-test-roster-answer-side="s.key">
      <h2 class="plus-section-title">{{ s.title }}</h2>
      <SkelRows v-if="!answer" :rows="ANSWER_ROWS" avatar height="3.5rem" />
      <ol v-else-if="s.picks.length" class="wt-ranswer__list">
        <li v-for="p in s.picks" :key="p.name" class="wt-ranswer__row" data-test-roster-pick>
          <img v-if="p.icon" :src="p.icon" alt="" width="40" height="40" class="wt-ranswer__face">
          <span class="wt-ranswer__words">
            <span class="wt-ranswer__name">{{ p.label }}</span>
            <span class="wt-ranswer__links">
              <RouterLink v-if="p.team" :to="p.team" class="plus-link" :aria-label="`Best team with ${p.name}`" data-test-roster-pick-team>Best team</RouterLink>
              <RouterLink v-if="kitPathFor(p.name, briefs)" :to="kitPathFor(p.name, briefs)!" class="plus-link" :aria-label="`${p.name}'s kit brief`" data-test-roster-pick-kit>Kit brief</RouterLink>
            </span>
          </span>
          <span class="wt-ranswer__figure plus-num">{{ s.sign }}{{ p.figure }}</span>
        </li>
      </ol>
      <p v-else class="wt-ranswer__none">{{ s.none }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — Roster value's first screen: the question the page is opened with, answered in names
// (rosterAnswer.ts reads them off Riley's table under it), each with the team that earns the figure and the kit brief.
import { computed } from "vue";
import SkelRows from "../ui/SkelRows.vue";
import { KIT_INDEX_ENTRIES } from "../kits/load";
import { kitPathFor } from "./tierBoard";
import { ANSWER_ROWS, type RosterAnswer } from "./rosterAnswer";

const props = defineProps<{ answer: RosterAnswer | null; busy: boolean; /** a phone shows one side: 0 not owned, 1 owned */ view: number }>();
const briefs = new Set(KIT_INDEX_ENTRIES.map((k) => k.name));
const sides = computed(() => [
  { key: "not-owned", title: "Would add the most", sign: "+", picks: props.answer?.notOwned ?? [], none: "Nobody left to tick would add to this account." },
  { key: "owned", title: "You would miss the most", sign: "", picks: props.answer?.owned ?? [], none: "Nobody is ticked as yours yet." },
]);
</script>

<style scoped>
.wt-ranswer {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--plus-gap-item) 1.5rem;
  max-width: 66rem;
  margin-block: 0.25rem 0.5rem;
}
.wt-ranswer[aria-busy="true"] .wt-ranswer__list {
  opacity: 0.5;
}
.wt-ranswer__side > h2 {
  margin-bottom: 0.4rem;
}
.wt-ranswer__list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.wt-ranswer__row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3.5rem;
  padding: 0.4rem 0.9rem 0.4rem 0.6rem;
  border-radius: var(--plus-r-card);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.wt-ranswer__face {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 9999px;
  object-fit: cover;
}
.wt-ranswer__words {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 0.9rem;
  min-width: 0;
}
.wt-ranswer__name {
  flex: 1 1 8rem;
  min-width: 0;
  font-size: var(--plus-fs-body);
  font-weight: 650;
  line-height: 1.25;
}
.wt-ranswer__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.8rem;
  white-space: nowrap;
  font-size: var(--plus-fs-small);
}
.wt-ranswer__figure {
  flex: none;
  font-size: var(--plus-fs-section);
  font-weight: 700;
}
.wt-ranswer__none {
  font-size: var(--plus-fs-body);
}
@media (pointer: coarse) {
  .wt-ranswer__links a {
    display: inline-flex;
    align-items: center;
    min-height: var(--plus-tap);
  }
}
@media (max-width: 767px) {
  .wt-ranswer {
    grid-template-columns: minmax(0, 1fr);
    margin-bottom: 0.75rem;
  }
  .wt-ranswer[data-wt-view="0"] > [data-test-roster-answer-side="owned"],
  .wt-ranswer[data-wt-view="1"] > [data-test-roster-answer-side="not-owned"] {
    display: none;
  }
}
</style>
