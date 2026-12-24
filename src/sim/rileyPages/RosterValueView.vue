<template>
  <RileyPageHost kind="value" title="Roster value" :views="['Not owned', 'Owned']" views-label="Which side of the value table to show" :next="NEXT">
    <template #lead>What each resonator adds to {{ hasAccount ? "your account's best teams together" : "the best teams of the ticked roster" }}, as Neutral Matrix Score.</template>
    <template #answer="{ view, busy }">
      <RosterAnswer :answer="rosterAnswer" :busy="busy" :view="view" />
    </template>
    <template #about>
      <p>The page packs the best account out of the ticked resonators: the teams with the most damage per rotation
        together, each resonator in one team (two for the 2-vigor supports, one Rover form at a time). For everyone not
        ticked, the figure is what owning them would add; for everyone ticked, what the account would lose without them.</p>
      <p>Neutral Matrix Score is Riley's model of the Endstate Matrix on a neutral phase (no elements, a flat 20% damage
        bonus). Press its heading for Account DPR, the packed teams' damage per rotation added up. Every Matrix Buff is on,
        with ChemX32 substats, against an enemy at level 100 with 20% resistance. Damage only. A figure that is a link
        opens the team that earns it.</p>
      <p>The Pull advisor answers for one resonator at a time, in this app's own calculator with your real builds and echoes.
        This page ranks everyone at once, at a fixed Team Cost or at your sequences and weapons.</p>
    </template>
    <template #extra>
      <div v-if="!owned" class="wt-riley-owned" aria-hidden="true"><span class="plus-skel wt-riley-owned__wait"></span></div>
      <div v-else class="wt-riley-owned" data-test-riley-owned>
        <span data-test-riley-owned-line>{{ owned.line }}</span>
        <button
          v-if="owned.trying"
          type="button"
          class="plus-btn"
          data-test-riley-owned-clear
          @click="clearTries()">{{ owned.source.kind === "reset" ? "Tick my resonators" : "Clear what I am trying" }}</button>
      </div>
    </template>
  </RileyPageHost>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import RileyPageHost from "./RileyPageHost.vue";
import { useHasAccount } from "./hasAccount";
import RosterAnswer from "./RosterAnswer.vue";
import { clearTries, onOwnedState, rosterAnswer, type OwnedState } from "./controller";

const hasAccount = useHasAccount();
const NEXT = computed(() => [
  { title: "Is a pull worth it for me?", text: "One resonator, with your real builds and echoes", to: "/convene?tab=advisor", attrs: { "data-test-riley-to-advisor": "" } },
  { title: "See the teams", text: hasAccount.value ? "Every team you can field, strongest first" : "Every team, strongest first", to: "/rankings", attrs: { "data-test-riley-to-rankings": "" } },
  { title: "See everyone's tier", text: "The tier list, T0 to T4", to: "/tier-list", attrs: { "data-test-riley-to-tierlist": "" } },
]);

useDocumentTitle(
  "Roster value — Wuthering Waves Calculator & Optimizer",
  "Riley31415's wuwa_calc value page on your own roster: what each resonator would add to your account's Neutral Matrix Score.",
);
const owned = ref<OwnedState | null>(null);
onOwnedState((s) => { owned.value = s; });
onBeforeUnmount(() => onOwnedState(null));
</script>

<style scoped>
.wt-riley-owned {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.75rem;
  margin-bottom: 0.75rem;
  font-size: var(--plus-fs-small);
  line-height: 1.4;
  min-height: 2.25rem;
}
.wt-riley-owned__wait {
  width: min(24rem, 80%);
}
</style>
