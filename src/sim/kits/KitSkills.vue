<template>
  <Fold v-model:open="open" class="mt-2" title="Which skills first" data-test-kit-skills>
    <WorkFailed v-if="error" what="The skill order" :error="error" @again="run" />
    <p v-else-if="!order" class="kit-muted" role="status" data-test-kit-skills-wait>Working it out on {{ owned ? "your build" : "the build above" }}…</p>
    <template v-else>
      <ol class="kit-skills" data-test-kit-skills-list>
        <li v-for="r in order.rows" :key="r.key">
          <span class="kit-skills__name">{{ r.label }} <span v-if="r.at != null" class="kit-sub">yours: {{ r.at }}</span></span>
          <span class="kit-skills__gain">{{ r.gain || "not used here" }}</span>
        </li>
      </ol>
      <p v-if="order.next" class="kit-text mt-2" data-test-kit-skills-next>{{ order.next }}</p>
      <p class="kit-muted mt-1">{{ order.basis }}</p>
      <p v-if="owned"><RouterLink :to="levelsTo" class="kit-link" data-test-kit-skills-all>Every level and what it costs</RouterLink></p>
    </template>
  </Fold>
</template>

<script setup lang="ts">
// Wuthering Tools+ — "Which skills first" on a brief (skillOrder.ts). It runs this app's calculator, so nothing starts
// until the player opens it; a build or a resonator picked meanwhile starts it again.
import { onBeforeUnmount, ref, shallowRef, watch } from "vue";
import Fold from "../ui/Fold.vue";
import WorkFailed from "../ui/WorkFailed.vue";
import type { SkillInput, SkillOrder } from "./skillOrder";

const props = defineProps<{
  /** what the order is worked out from; read when it starts */
  input: () => Omit<SkillInput, "signal">;
  /** changes with everything `input` reads */
  stamp: string;
  owned: boolean;
  levelsTo: string;
}>();
const open = ref(false);
const order = shallowRef<SkillOrder | null>(null);
const error = shallowRef<unknown>(null);
let signal = { cancelled: false };
let shown = "";

async function run(): Promise<void> {
  signal.cancelled = true;
  const mine = (signal = { cancelled: false });
  shown = props.stamp;
  order.value = null;
  error.value = null;
  try {
    const { skillOrder } = await import("./skillOrder");
    const result = await skillOrder({ ...props.input(), signal: mine });
    if (!mine.cancelled) order.value = result;
  } catch (err) {
    if (!mine.cancelled) error.value = err;
  }
}
watch([open, () => props.stamp], () => {
  if (open.value && shown !== props.stamp) void run();
});
onBeforeUnmount(() => (signal.cancelled = true));
</script>
