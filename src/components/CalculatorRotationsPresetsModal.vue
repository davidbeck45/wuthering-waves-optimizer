<template>
  <AppModal
    ref="modalRef"
    :title="t('rotations.presets.title')"
    box-class="max-w-lg"
    :lazy="false"
    :sheet="false"
    close-test-attr="data-test-rotations-presets-cancel"
    data-test-rotations-presets-modal
    @close="isOpen = false">
    <div data-test-rotations-presets>
      <div class="flex flex-col gap-2">
        <!-- Wuthering Tools+: which sequences change this kit's loop in wuwa_calc (generated table, src/sim/presets) -->
        <SequenceBreakpoints v-if="breakpoints" :breakpoints="breakpoints" />
        <div v-if="!presets.length" class="text-sm opacity-70">
          {{ t("rotations.presets.none", { name: characterDisplayName(characterName) }) }}
        </div>
        <div
          v-for="preset in presets"
          :key="preset.name"
          class="card card-bordered card-compact bg-base-100">
          <div class="card-body">
            <h4 class="card-title text-base">{{ preset.name }}</h4>
            <p class="text-sm">{{ preset.description }}</p>
            <p class="italic text-sm opacity-80">{{ t("rotations.presets.author", { name: preset.author }) }}</p>
            <button
              type="button"
              class="btn btn-primary btn-sm w-fit"
              @click="emit('import', preset)">
              {{ t("rotations.import") }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </AppModal>
</template>

<script setup lang="ts">
import { characterDisplayName } from "../i18n/displayNames";
import { useUiText } from "../i18n/ui";
import { ref, watch } from "vue";
import type { CharacterRotationPreset } from "../characters/rotationExportImport";
import AppModal from "./AppModal.vue";
import type { ResonatorBreakpoints } from "../sim/presets"; // Wuthering Tools+
import SequenceBreakpoints from "../sim/presets/SequenceBreakpoints.vue"; // Wuthering Tools+

const { t } = useUiText();

defineProps<{
  presets: CharacterRotationPreset[];
  characterName: string;
  /** Wuthering Tools+: the wuwa_calc sequence-breakpoints entry for this character, when one exists */
  breakpoints?: ResonatorBreakpoints | null;
}>();

const emit = defineEmits<{
  import: [preset: CharacterRotationPreset];
}>();

const isOpen = defineModel<boolean>("open", { default: false });
const modalRef = ref<InstanceType<typeof AppModal> | null>(null);

watch(isOpen, (open) => {
  if (open) {
    modalRef.value?.triggerOpenModal();
  } else {
    modalRef.value?.triggerCloseModal();
  }
});
</script>
