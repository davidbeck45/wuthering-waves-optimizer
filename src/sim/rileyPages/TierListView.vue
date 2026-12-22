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
    <template #table-key>
      <span class="wt-tkey-long">Under each portrait: the {{ perShort }} of the best team that resonator stands in,
        at this Team Cost. The tag on a portrait: what they cost in that team ("S2R1": sequence 2 with their signature
        weapon at rank 1; "R1": S0 with it; "S0": S0 on another weapon). Press a portrait for the team; the Board shows the
        names.</span>
      <!-- a phone's Table: this stands in for the lead (RileyPageHost.vue), so the first row stays on the first screen -->
      <span class="wt-tkey-short">Under a portrait: their best team's {{ perShort }}. On it: their sequence and
        weapon rank there (S2R1; R1 is S0).</span>
    </template>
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
import { rileyTeamMode } from "./controller";

// his Numbers switch (DPR or DPS, 87afee7): the words name the figure on screen
const per = computed(() => (rileyTeamMode.value === "dps" ? "damage per second (DPS)" : "damage per rotation (DPR)"));
const perShort = computed(() => (rileyTeamMode.value === "dps" ? "damage per second" : "damage per rotation"));

const NEXT = [
  { title: "Who would help my account most?", text: "Everyone ranked by what they add to yours", to: "/roster-value", attrs: { "data-test-riley-to-value": "" } },
  { title: "See the teams", text: "Every team you can field, strongest first", to: "/rankings", attrs: { "data-test-riley-to-rankings": "" } },
];

useDocumentTitle(
  "Tier list — Wuthering Waves Calculator & Optimizer",
  "Riley31415's wuwa_calc tier list inside Wuthering Tools+: every resonator at the best team damage they reach, at any Team Cost or at your own account.",
);
</script>
