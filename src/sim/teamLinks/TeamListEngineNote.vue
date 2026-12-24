<template>
  <SyncNotice quiet />
  <div lang="en" class="team-list-engine mb-3 flex max-w-3xl items-center gap-1 text-xs leading-snug" data-test-team-list-engine>
    <span class="opacity-80">Damage and DPS here are <b class="font-semibold">this app's calculator</b> over each action list.</span>
    <InfoPop id="teams-engine" label="Why DPS differs on other pages">
      Energy check, Rotation cue cards and Tower of Adversity show the DPS of Riley's wuwa_calc, which plays its own timed
      rotation of the team. The two are different simulations, so their figures differ. My account uses this app's
      calculator too, but on an enemy with no stacks, so its damage can differ as well.
    </InfoPop>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one line over the Teams list's summary tiles (night critic item 17), worded like the Teams
// editor's wuwa_calc line (TeamPlusLinks.vue): the tiles and the team cards show this app's calculator over each saved
// action list (378,332 DPS for David's Aemeath team), while /energy, /rotation and /endgame show wuwa_calc's own play of
// the team (367,567), so the two figures are never read as one. Mounted with one line in TeamRotations.vue, under the
// "All Teams Summary" heading. (No comment in the template: a root comment makes the component a fragment in dev.)
// Batch 31: which pages differ, and why, is behind the (i): on a phone the two sentences took 125 px above the first team.
// Batch 5: the sync notice (src/sim/syncNotice) rides here too, so /teams shows it with no further line in Ryan's file.
import SyncNotice from "../syncNotice/SyncNotice.vue";
import InfoPop from "../ui/InfoPop.vue";

defineOptions({ name: "TeamListEngineNote" });
</script>
