<template>
  <InfoPop id="my-rankings-info" label="How this ranking is scored" align="right" data-test-my-rankings-info>
    <ul class="mr-info__list">
      <li>
        Every character with a weapon is scored by <b>this app's own damage engine on your real build</b>: weapon,
        echoes, sequence nodes and buffs as you have them set up.
      </li>
      <li>Every saved rotation, curated preset and wuwa_calc loop is tried; <b>the best one counts</b>.</li>
      <li>
        Teams: your saved teams with actions, plus the curated and wuwa_calc team presets whose three members you
        have. Team buffs come from the real members when the switch is on.
      </li>
      <li>
        Enemy: <b>level 100, 20% resistance</b>, no stacks: Riley's target, so the numbers sit beside the
        wuwa_calc rankings. The figure is the average {{ DMG_ROT }}.
      </li>
      <li>
        <b>Best upgrade</b> estimates the next sequence node (its first entry when it has variants) and the weapon at
        R5, each on the same best rotation.
      </li>
    </ul>
  </InfoPop>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the methodology behind the header's (i) on /my-rankings: it used to be a paragraph above the
// table, then a popover of its own; now the shared InfoPop (a sheet at the bottom of a phone, the top layer elsewhere).
import InfoPop from "../ui/InfoPop.vue";
import { DMG_ROT } from "../display/terms";
</script>

<style scoped>
.mr-info__list {
  display: grid;
  gap: 0.4rem;
  padding-left: 1rem;
  list-style: disc;
}
</style>
