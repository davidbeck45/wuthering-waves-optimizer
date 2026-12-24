<template>
  <Fold v-model:open="open" class="mt-2" title="Who instead, slot by slot" data-test-kit-instead>
    <p class="kit-muted">Against this team's {{ dpsText(team.dps) }} team DPS, by wuwa_calc on its standard builds.{{ anyOwned ? " Resonators you have come first." : "" }}</p>
    <div v-for="s in slots" :key="s.out.name" class="kit-instead" data-test-kit-instead-slot>
      <h4 class="kit-h3">Instead of {{ labelOf(s.out) }}</h4>
      <p v-if="!s.rows.length" class="kit-muted">wuwa_calc's table has nobody else beside the other two at this Team Cost.</p>
      <ul v-else>
        <li v-for="r in s.rows" :key="r.member.name" data-test-kit-instead-row>
          <CharacterAvatar :id="keyOf(r.member)" :size="28" />
          <span class="kit-instead__text">
            <span class="kit-instead__name">{{ labelOf(r.member) }}<span v-if="r.owned" class="kit-sub"> yours</span></span>
            <span v-if="reasons.get(r.member.name + s.out.name)" class="kit-sub">Brings {{ reasons.get(r.member.name + s.out.name) }}.</span>
          </span>
          <span class="kit-instead__vs">{{ Math.abs(r.vs) < 0.0005 ? "the same" : signedPercent(r.vs) }}</span>
        </li>
      </ul>
      <p v-if="s.more" class="kit-sub">{{ s.more }} more on Team rankings.</p>
    </div>
  </Fold>
</template>

<script setup lang="ts">
// Wuthering Tools+ — "Who instead" under a team of a brief (whoInstead.ts): three slots, the account's own first, each
// with that team's DPS against this one's. The reasons are the Buff finder's rows, loaded when this is opened.
import { computed, ref, shallowRef, watch } from "vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterShortName, isRosterCharacter } from "../display/names";
import { accountKeyOf } from "../rankings/rileyNames";
import Fold from "../ui/Fold.vue";
import { dpsText, signedPercent, type KitMember, type KitsFile, type KitTeam } from "./kits";
import { helpedBy, whoInstead } from "./whoInstead";

const props = defineProps<{ file: KitsFile; team: KitTeam; cost: string; characters: Record<string, any>; owned: (member: KitMember) => boolean }>();
const open = ref(false);
const keyOf = (m: KitMember): string => accountKeyOf(m.appKey, props.characters);
const labelOf = (m: KitMember): string => m.label.replace(m.name, characterShortName(keyOf(m)));
const slots = computed(() => (open.value ? whoInstead(props.file, props.cost, props.team, isRosterCharacter, props.owned) : []));
const anyOwned = computed(() => slots.value.some((s) => s.rows.some((r) => r.owned)));
const reasons = shallowRef(new Map<string, string>());
watch(slots, async (list) => {
  if (!list.length) return;
  // without them the figures stand alone
  const mod = await import("./insteadReasons").catch(() => null);
  if (!mod || slots.value !== list) return;
  const out = new Map<string, string>();
  for (const s of list)
    for (const r of s.rows) {
      const to = helpedBy(r);
      const text = to && mod.reasonFor(props.file.kits, r.member, { name: to.name, appKey: to.appKey, label: characterShortName(keyOf(to)) });
      if (text) out.set(r.member.name + s.out.name, text);
    }
  reasons.value = out;
});
</script>
