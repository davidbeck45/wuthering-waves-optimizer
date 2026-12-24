<template>
  <AppModal
    ref="modalRef"
    :title="t('echoes.importTitle')"
    box-class="max-w-5xl"
    @close="resetDuplicateReview">
    <template v-if="!isReviewingDuplicates">
      <CalculatorEchoParser
        :inventory-only="inventoryOnly"
        @echoes-parsed="handleEchoesParsed"></CalculatorEchoParser>
      <!-- Wuthering Tools+: batch import from phone screenshots (inventory only) -->
      <PhoneEchoBatchParser v-if="inventoryOnly" @echoes-parsed="handleEchoesParsed" />
    </template>
    <EchoDuplicateReviewList
      v-else
      :items="duplicateReviewItems"
      :inventory-only="inventoryOnly"
      :has-selected-echoes="hasSelectedEchoes"
      @cancel="handleCancelDuplicateReview"
      @confirm="handleConfirmDuplicateReview"
      @apply-to-character-only="handleApplyToCharacterOnly"></EchoDuplicateReviewList>
  </AppModal>
</template>

<script setup lang="ts">
import { useUiText } from "../i18n/ui";
import { ref } from "vue";
import AppModal from "./AppModal.vue";
// Wuthering Tools+: both parsers (tesseract.js, the build-card scanner, the phone-screenshot scanner) load the
// first time the importer opens, not with the calculator, and say so when they cannot
import { lazyPanel } from "../sim/perf/lazyPanel";
const CalculatorEchoParser = lazyPanel(() => import("./CalculatorEchoParser.vue"));
const PhoneEchoBatchParser = lazyPanel(() => import("../sim/echoScan/PhoneEchoBatchParser.vue"));
import EchoDuplicateReviewList from "./EchoDuplicateReviewList.vue";
import { useEchoDuplicateReview } from "../composables/useEchoDuplicateReview";

const { t } = useUiText();

const props = withDefaults(
  defineProps<{
    character?: string;
    inventoryOnly?: boolean;
  }>(),
  { character: "", inventoryOnly: false },
);

const modalRef = ref<InstanceType<typeof AppModal> | null>(null);

async function triggerOpenModal() {
  await modalRef.value?.triggerOpenModal();
}

/**
 * Programmatic close (finished or cancelled review). A user close (✕,
 * backdrop, Escape) is handled by AppModal itself, which then emits
 * `close` → resetDuplicateReview (see the template).
 */
function triggerCloseModal() {
  modalRef.value?.triggerCloseModal();
  resetDuplicateReview();
}

const {
  isReviewingDuplicates,
  duplicateReviewItems,
  hasSelectedEchoes,
  resetDuplicateReview,
  handleEchoesParsed,
  handleConfirmDuplicateReview,
  handleApplyToCharacterOnly,
} = useEchoDuplicateReview({
  inventoryOnly: () => props.inventoryOnly,
  character: () => props.character,
  onFinalized: triggerCloseModal,
});

function handleCancelDuplicateReview() {
  triggerCloseModal();
}

defineExpose({ triggerOpenModal, triggerCloseModal });
</script>
