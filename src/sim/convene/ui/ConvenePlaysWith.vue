<template>
  <div v-if="lines.length" class="with" data-test-convene-plays-with>
    <p v-for="l in lines" :key="l.lead">
      {{ l.lead }}
      <template v-for="(m, i) in l.mates" :key="m.key"
        >{{ i ? " and " : "" }}<span class="with__mate" :class="{ 'with__mate--none': !m.owned }"
          >{{ characterShortName(m.key) }}
          <span aria-hidden="true">{{ m.owned ? "✓" : "✗" }}</span><span class="sr-only">{{ m.owned ? "(yours)" : "(not yours)" }}</span></span
        ></template
      >.
      <RouterLink v-if="l === lines.at(-1)" :to="kitPath(riley)" class="plus-link">Brief</RouterLink>
    </p>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the first line of an Advisor row: the partners of Riley's strongest standard team, each with a
// tick when the account has them (../playsWith.ts). The briefs' table is a file of its own, fetched once per visit
// after the rows stand; without it the line is left out and the row is as it was.
import { computed, onMounted, shallowRef } from "vue";
import { useCharacterStore } from "../../../stores/character";
import { accountCharacterOf } from "../../account/accountState";
import { characterShortName, isRosterCharacter } from "../../display/names";
import briefsUrl from "../../kits/data/kits.json?url";
import { findKit, kitPath, type KitsFile } from "../../kits/kits";
import { KIT_INDEX_ENTRIES, loadKits } from "../../kits/load";
import { onAccountOf } from "../../kits/onAccount";
import { rileyNameOf } from "../../rankings/rileyNames";
import { hasMate, playsWith } from "../playsWith";

const props = defineProps<{ characterKey: string }>();
const store = useCharacterStore();
const file = shallowRef<KitsFile | null>(null);
onMounted(async () => {
  file.value = await loadKits(briefsUrl).catch(() => null);
});

const riley = computed(() => rileyNameOf(props.characterKey));
const lines = computed(() => {
  const table = file.value;
  const kit = table && findKit(Object.values(table.kits), riley.value);
  if (!table || !kit) return [];
  const characters = (store.characters ?? {}) as Record<string, any>;
  const side = (key: string) => (characters[key] ? accountCharacterOf(key, characters[key]) : null);
  return playsWith(onAccountOf({ file: table, kit, index: KIT_INDEX_ENTRIES, inApp: isRosterCharacter, characters, side, rankedTeams: null }), riley.value, (key) => hasMate(key, characters));
});
</script>

<style scoped>
.with {
  margin-top: 0.5rem;
  font-size: var(--plus-fs-body, 0.9rem);
  line-height: 1.45;
}
.with__mate {
  font-weight: 600;
  white-space: nowrap;
}
.with__mate > [aria-hidden] {
  color: oklch(var(--su));
}
.with__mate--none > [aria-hidden] {
  color: inherit;
}
</style>
