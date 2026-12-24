<template>
  <Fold v-model:open="open" title="By place" :note="open ? '' : `first: ${places[0].place.name}`" class="farm-places" data-test-echo-lab-farm-places>
    <ol class="farm-places__list">
      <li v-for="p in places" :key="placeName(p.place)" class="farm-place" :data-test-echo-lab-farm-place="p.place.name">
        <div class="farm-place__where">
          <b>{{ placeName(p.place) }}</b>
          <span class="farm-place__small">{{ p.place.region ? `${p.place.region} · ` : "" }}{{ placeCost(p.place) }}{{ p.place.check ? " · check in game" : "" }}</span>
        </div>
        <ul class="farm-place__sets">
          <li v-for="s in p.sets" :key="s.set">
            <img v-if="setIcon(s.set)" :src="setIcon(s.set)!" alt="" class="size-4 shrink-0" loading="lazy" />
            <span>{{ setLabel(s.set) }}: <b>{{ namesText(s.characterIds.map(characterName)) }}</b></span>
          </li>
        </ul>
        <div class="farm-place__gain">
          <b class="el-up plus-num">{{ signedPct(gainOf(p.best, by), 2) }}</b>
          <span class="farm-place__small">{{ by === "team" && p.best.team ? "team" : "own" }} gain a try: {{ characterName(p.best.characterId) }}{{ p.slots > 1 ? `, best of ${p.slots} slots` : "" }}</span>
        </div>
      </li>
    </ol>
  </Fold>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab: "Farm next" by place, above the list: the Tacet Fields and Nightmare Nests worth a visit,
// in the list's own order (farmFields.ts). One closed line that names the first: every card says its place too, and open it
// pushed the list off a desktop's first screen.
import { ref } from "vue";
import Fold from "../ui/Fold.vue";
import { characterName, setIcon, setLabel, signedPct } from "./echoLabView";
import { placeCost, placeName } from "./echoSources";
import type { FarmPlace } from "./farmFields";
import { gainOf, namesText, type FarmSort } from "./farmView";

defineProps<{ places: FarmPlace[]; by: FarmSort }>();
const open = ref(false);
</script>

<style scoped>
/* a table's worth of columns, not a paragraph */
.farm-places :deep(.plus-fold__body) {
  max-width: none;
  padding-left: 0;
}
.farm-places__list {
  display: grid;
  gap: 1px;
  overflow: hidden;
  border-radius: var(--plus-r-card, 0.9rem);
  background: oklch(var(--bc) / 0.08);
}
.farm-place {
  display: grid;
  gap: 0.25rem 1rem;
  padding: 0.5rem 0.75rem;
  background: oklch(var(--b2));
}
.farm-place__where,
.farm-place__gain {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.farm-place__small {
  font-size: var(--plus-fs-micro, 0.72rem);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.72);
}
.farm-place__sets li {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
@media (min-width: 768px) {
  .farm-place {
    grid-template-columns: minmax(0, 15rem) minmax(0, 1fr) minmax(0, 17rem);
    align-items: center;
  }
}
</style>
