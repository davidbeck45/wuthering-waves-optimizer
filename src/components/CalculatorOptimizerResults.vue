<template>
  <CalculatorOptimizerResult
    v-for="(result, i) in resultList"
    :key="result.id"
    :id="result.id"
    :index="i"
    :character="character"
    :loadout="result.loadout"
    :context="result.context"
    :character-element="characterElement"
    :all-damages="allDamages"
    :total-atk="totalAtk"
    :total-hp="totalHp"
    :total-def="totalDef"
    :total-crit-rate="totalCritRate"
    :total-crit-dmg="totalCritDmg"
    :energy-regen="energyRegen"
    :current-stat-parts="currentStatParts"
    :target-type="targetType"
    :target-value="targetValue" />
  <!-- Wuthering Tools+: the rest of what the run kept (src/sim/optimizer/moreLoadouts.ts); both labels are translated keys -->
  <button
    v-if="total > FIRST_LOADOUTS"
    type="button"
    class="btn btn-ghost btn-sm w-full border-base-300 mt-4"
    :aria-expanded="showAll"
    data-test-optimizer-more-loadouts
    @click="showAll = !showAll">
    {{ showAll ? t("teamRotations.lanes.showFewer") : t("scanners.capture.done.showAll", { n: total }) }}
  </button>
</template>

<script setup lang="ts">
import type { CurrentStatParts } from "../utils/statDeltas";
import { useUiText } from "../i18n/ui"; // Wuthering Tools+
import { FIRST_LOADOUTS, useMoreLoadouts } from "../sim/optimizer/moreLoadouts"; // Wuthering Tools+
import CalculatorOptimizerResult from "./CalculatorOptimizerResult.vue";

defineOptions({ name: "CalculatorOptimizerResults" });

const props = withDefaults(
  defineProps<{
    character: string;
    results?: unknown[];
    characterElement: string;
    targetType: string;
    targetValue: string;
    allDamages?: unknown;
    totalAtk: number;
    totalHp: number;
    totalDef: number;
    totalCritRate: number;
    totalCritDmg: number;
    energyRegen: number;
    currentStatParts?: CurrentStatParts | null;
  }>(),
  {
    results: () => [],
  },
);

type OptimizerResultRow = {
  id: string;
  loadout: unknown[];
  context: Record<string, unknown>;
};

const { t } = useUiText();
const { rows: resultList, total, showAll } = useMoreLoadouts<OptimizerResultRow>(() => props.results); // Wuthering Tools+
</script>
