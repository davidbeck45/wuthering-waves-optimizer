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
        <div
          v-if="breakpoints"
          class="rounded-box border border-base-300 bg-base-200/60 p-3 text-sm"
          data-test-rotations-breakpoints>
          <div class="font-semibold">
            Sequence breakpoints
            <span class="font-normal opacity-70">(wuwa_calc)</span>
          </div>
          <p v-for="(l, i) in breakpoints.loadouts" :key="i" class="mt-1">
            <span class="opacity-70">{{ l.label }}:</span>
            {{ describeBreakpoints(l) }}
          </p>
          <details v-if="breakpoints.sequences.length" class="mt-1">
            <summary class="cursor-pointer opacity-80">What each sequence does</summary>
            <ul class="mt-1 pl-4 list-disc">
              <li v-for="s in breakpoints.sequences" :key="s.level" class="mt-1">
                <span class="font-medium">S{{ s.level }}</span> {{ s.name }}
                <span v-if="s.note" class="opacity-70">— {{ s.note }}</span>
              </li>
            </ul>
          </details>
        </div>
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
import { describeBreakpoints, type ResonatorBreakpoints } from "../sim/presets"; // Wuthering Tools+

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
