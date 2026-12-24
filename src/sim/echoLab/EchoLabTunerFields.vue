<template>
  <div class="rounded-box border border-base-300 bg-base-100 px-4 py-3 max-sm:px-3" data-test-echo-lab-plan-budget>
    <div class="grid grid-cols-2 gap-3 sm:max-w-xl">
      <label class="form-control min-w-0">
        <span class="label-text pb-1 text-xs font-semibold">Tuners you have</span>
        <input v-model="form.tuners" type="number" inputmode="numeric" min="0" step="1" placeholder="e.g. 120" class="input input-sm input-bordered w-full min-w-0" data-test-echo-lab-plan-tuners @change="save" />
      </label>
      <label class="form-control min-w-0">
        <span class="label-text pb-1 text-xs font-semibold">Echo EXP you have</span>
        <input v-model="form.exp" type="number" inputmode="numeric" min="0" step="1000" placeholder="e.g. 300000" class="input input-sm input-bordered w-full min-w-0" data-test-echo-lab-plan-exp @change="save" />
      </label>
    </div>
    <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-base-content/75">
      <button type="button" class="btn btn-ghost btn-xs -ml-2" :aria-expanded="weeklyOpen" data-test-echo-lab-plan-weekly-toggle @click="weeklyOpen = !weeklyOpen">
        {{ weeklyOpen ? "Hide weekly income" : "Add a weekly income" }}
      </button>
      <template v-if="hasInput">
        <span>Saved in this browser only.</span>
        <button type="button" class="link" data-test-echo-lab-plan-clear @click="clear">Clear</button>
      </template>
    </div>
    <div v-if="weeklyOpen" class="mt-2" data-test-echo-lab-plan-weekly>
      <div class="grid grid-cols-2 gap-3 sm:max-w-xl">
        <label class="form-control min-w-0">
          <span class="label-text pb-1 text-xs font-semibold">Tuners a week</span>
          <input v-model="form.weeklyTuners" type="number" inputmode="numeric" min="0" step="1" class="input input-sm input-bordered w-full min-w-0" data-test-echo-lab-plan-weekly-tuners @change="save" />
        </label>
        <label class="form-control min-w-0">
          <span class="label-text pb-1 text-xs font-semibold">Echo EXP a week</span>
          <input v-model="form.weeklyExp" type="number" inputmode="numeric" min="0" step="1000" class="input input-sm input-bordered w-full min-w-0" data-test-echo-lab-plan-weekly-exp @change="save" />
        </label>
      </div>
      <p class="mt-1.5 text-xs text-base-content/75">Only what you type here: the plan never guesses your income. With it, the echoes that do not fit now get the week they will.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — what the player has to spend on "Level next": Tuners, Echo EXP and an optional weekly
// income, all typed in and remembered in this browser (useTunerBudget.ts).
import { useTunerBudget } from "./useTunerBudget";

const { form, weeklyOpen, hasInput, save, clear } = useTunerBudget();
</script>
