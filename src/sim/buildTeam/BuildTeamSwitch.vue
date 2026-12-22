<template>
  <SegControl class="bt-switch" :model-value="modelValue" label="Member" block :options="options" @update:model-value="$emit('update:modelValue', $event)">
    <template #option="{ option }">
      <CharacterAvatar :id="ids[option.value]!" :size="26" />
      <span class="truncate">{{ option.label }}</span>
      <span v-if="deltas" class="bt-switch__d" :class="`bt-delta--${deltas[option.value]?.tone ?? 'flat'}`">{{ deltas[option.value]?.text ?? "" }}</span>
    </template>
  </SegControl>
</template>

<script setup lang="ts">
// Wuthering Tools+ "Build it for me": on a phone, one member card at a time, the members in priority order. The
// shared radio group, so the arrow keys move between them (batch 31, a11y-06: it was a tab list without arrow keys).
import { computed } from "vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterDisplayName, characterShortName } from "../display/names";
import SegControl from "../ui/SegControl.vue";

const props = defineProps<{ slots: number[]; ids: Array<string | null>; modelValue: number; deltas?: Array<{ text: string; tone: string } | undefined> }>();
defineEmits<{ "update:modelValue": [slot: number] }>();
const label = (id: string): string => characterShortName(id) || characterDisplayName(id);
const options = computed(() => props.slots.map((slot) => ({ value: slot, label: label(props.ids[slot]!), attrs: { "data-test-build-team-switch": props.ids[slot] } })));
</script>
