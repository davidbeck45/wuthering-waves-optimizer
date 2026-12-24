<template>
  <RileyPageHost kind="tierlist" title="Tier list" :views="['Main DPS', 'Sub DPS', 'Support']" views-label="Which block of the tier list to show" :next="NEXT">
    <template #lead>Everyone at the best team they reach, T0 best. Press a portrait for that team.</template>
    <template #about>
      A figure is the {{ per }} of the best team that resonator stands in, at the Team Cost you pick, with
      ChemX32 substats against an enemy at level 100 with 20% resistance. The small tag on a portrait is what they cost in
      that team: their sequence and their signature weapon's rank ("S2R1"; "S0" for S0 on another weapon). Main DPS is a
      team's main damage dealer; Sub DPS and Support are everyone else, Support being the resonators that may stand in two
      teams in the Endstate Matrix (2 vigor). The Numbers switch picks DPR (the average damage of the fight's 4 rotations)
      or DPS (the fight's damage per second). The tier lines are drawn anew for each Team Cost, on round figures,
      so that each tier holds about as many main DPS and sub DPS; supports fall wherever their figure lands. They are drawn
      on the figures without Matrix Buffs, so turning them on shows who they lift (▲). Damage only: no healing, shields
      or ease of play.
    </template>
    <template #table-key>Under a portrait: their best team's {{ perShort }}. On it: their sequence and weapon rank there (S2R1; R1 is S0).</template>
    <template #board="{ view }">
      <TierBoard :view="view" />
    </template>
  </RileyPageHost>
</template>

<script setup lang="ts">
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import RileyPageHost from "./RileyPageHost.vue";
import TierBoard from "./TierBoard.vue";
import { computed } from "vue";
import { useHasAccount } from "./hasAccount";
import { rileyTeamMode } from "./controller";

// his Numbers switch (DPR or DPS, 87afee7): the words name the figure on screen
const per = computed(() => (rileyTeamMode.value === "dps" ? "damage per second (DPS)" : "damage per rotation (DPR)"));
const perShort = computed(() => (rileyTeamMode.value === "dps" ? "damage per second" : "damage per rotation"));

const hasAccount = useHasAccount();
const NEXT = computed(() => [
  { title: hasAccount.value ? "Who would help my account most?" : "Who would help an account most?", text: hasAccount.value ? "Everyone ranked by what they add to yours" : "Everyone ranked by what they add to a roster you tick", to: "/roster-value", attrs: { "data-test-riley-to-value": "" } },
  { title: "See the teams", text: hasAccount.value ? "Every team you can field, strongest first" : "Every team, strongest first", to: "/rankings", attrs: { "data-test-riley-to-rankings": "" } },
]);

useDocumentTitle(
  "Tier list — Wuthering Waves Calculator & Optimizer",
  "Riley31415's wuwa_calc tier list inside Wuthering Tools+: every resonator at the best team damage they reach, at any Team Cost or at your own account.",
);
</script>
