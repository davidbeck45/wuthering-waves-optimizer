<template>
  <div class="cnr" :data-test-convene-new-resonator="characterKey">
    <p class="cnr__lead">
      wuwa_calc can run {{ name }}'s teams at your account as if you had one copy: S0, with a weapon that is not a signature. It says whether any main DPS you own gets a better team.
    </p>
    <WorkStatus :busy="running" :busy-text="`Running ${name}'s teams`" done-text="" />
    <div class="cnr__actions">
      <button v-if="!running" type="button" class="btn btn-sm btn-outline" data-test-convene-new-resonator-run @click="run">
        {{ verdict ? `Check ${name} again` : `Check ${name} on my account` }}
      </button>
      <template v-else>
        <span class="cnr__busy" data-test-convene-new-resonator-busy>
          <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
          Running wuwa_calc{{ progress.total ? `: ${progress.done} of ${progress.total} teams` : "…" }}
        </span>
        <button type="button" class="btn btn-ghost btn-xs" data-test-convene-new-resonator-cancel @click="cancel">Cancel</button>
      </template>
    </div>
    <div v-if="verdict" class="cnr__verdict" :data-tone="verdict.tone" role="status" data-test-convene-new-resonator-verdict>
      <p class="cnr__headline">{{ verdict.headline }}</p>
      <ul v-if="verdict.lines.length" class="cnr__lines">
        <li v-for="line in verdict.lines" :key="line">{{ line }}</li>
      </ul>
      <p class="cnr__foot">
        From wuwa_calc, at your account and on your own substats, best set ({{ name }} has none, so Riley's standard substats). DPS here is damage per second: compare it with Team rankings, not with
        the calculator's damage.
      </p>
    </div>
    <p v-if="error" class="cnr__error" role="alert" data-test-convene-new-resonator-error>{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — on the pull advisor, under a featured resonator the account does not own: one button that asks
// wuwa_calc what a copy would add (newResonator.ts has the why and the wording, useNewResonatorRun.ts the run).
import { computed, shallowRef } from "vue";
import WorkStatus from "../../display/WorkStatus.vue";
import { onAccountAdopted } from "../../storage/crossTabSync";
import { newResonatorVerdict, type NewResonatorVerdict } from "../newResonator";
import { useNewResonatorRun } from "./useNewResonatorRun";

const props = defineProps<{ characterKey: string; name: string }>();

const { running, progress, failed, run: ask, cancel } = useNewResonatorRun();
const verdict = shallowRef<NewResonatorVerdict | null>(null);
const error = computed(() => (failed.value ? `wuwa_calc could not run ${props.name}'s teams: ${failed.value}. Nothing was changed; try again.` : null));

async function run(): Promise<void> {
  const rows = await ask([props.characterKey]);
  if (rows) verdict.value = newResonatorVerdict(rows[0]!, props.name);
}
// another tab changed the account (as ConveneCompareNew.vue)
onAccountAdopted(() => {
  if (!verdict.value && !running.value) return;
  cancel();
  void run();
});
</script>

<style scoped>
.cnr {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid oklch(var(--bc) / 0.1);
  min-width: 0;
}
/* the tab's body ink at 0.8: 4.5 to 1 and better on every theme (the 0.7 beside it is the tab's own muted line) */
.cnr__lead,
.cnr__foot {
  color: oklch(var(--bc) / 0.8);
}
.cnr__lead {
  font-size: 0.875rem;
  line-height: 1.5;
}
.cnr__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
/* "Check Yangyang: Xuanling on my account" is wider than a 360 px phone at 130 % text: the button wraps its words
   instead of pushing the page sideways */
.cnr__actions > .btn {
  max-width: 100%;
  height: auto;
  padding-block: 0.25rem;
  white-space: normal;
  text-align: left;
}
.cnr__busy {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.875rem;
}
.cnr__verdict {
  margin-top: 0.75rem;
  padding: 0.75rem 0.85rem;
  border-radius: var(--rounded-box, 1rem);
  border: 1px solid oklch(var(--bc) / 0.12);
  background: oklch(var(--b2) / 0.6);
  overflow-wrap: anywhere;
}
.cnr__verdict[data-tone="gain"] {
  border-color: oklch(var(--su) / 0.55);
}
.cnr__headline {
  font-weight: 600;
  line-height: 1.4;
}
.cnr__lines {
  margin-top: 0.4rem;
  padding-left: 1.1rem;
  list-style: disc;
  font-size: 0.875rem;
  line-height: 1.5;
}
.cnr__lines li + li {
  margin-top: 0.3rem;
}
.cnr__foot {
  margin-top: 0.6rem;
  font-size: 0.75rem;
  line-height: 1.5;
}
.cnr__error {
  margin-top: 0.5rem;
  font-size: 0.875rem;
  line-height: 1.5;
}
</style>
