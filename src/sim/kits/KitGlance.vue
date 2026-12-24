<template>
  <section id="kit-builds" class="kit-card kit-section kit-glance" aria-labelledby="kit-builds-h" data-test-kit-builds :data-test-kit-build="build.id">
    <div class="kit-glance__head">
      <h2 id="kit-builds-h" class="kit-h2">Build</h2>
      <p class="kit-glance__age" data-test-kit-age>{{ age }}</p>
    </div>
    <SegControl v-if="options.length === 2" v-model="picked" class="kit-glance__switch" block label="Build" :options="options" data-test-kit-build-pick />
    <select v-else-if="options.length > 2" v-model="picked" class="select select-bordered select-sm kit-glance__switch" aria-label="Build" data-test-kit-build-pick>
      <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select>

    <dl class="kit-glance__rows">
      <template v-for="r in rows" :key="r.id">
        <dt>{{ r.label }}</dt>
        <dd :data-test-kit-glance="r.id" :class="{ 'kit-glance__pending': r.pending }" :aria-hidden="r.pending || undefined">
          <span class="kit-glance__value">{{ allButLastWord(r.value) }}</span>
          <!-- the tick stays on the line of the last word -->
          <span class="kit-glance__last"><span class="kit-glance__value">{{ lastWord(r.value) }}</span>
            <span v-if="r.worn?.ok" class="kit-glance__ok" data-test-kit-glance-ok>
              <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="3.2" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
              <span class="sr-only">you have this</span>
            </span>
          </span>
          <span v-if="r.worn?.text" class="kit-glance__yours" :class="{ 'kit-glance__yours--short': r.short }">yours: {{ r.worn.text }}</span>
          <span v-if="r.note" class="kit-sub">{{ r.note }}</span>
        </dd>
      </template>
    </dl>

    <slot />
    <Fold title="More on this build" data-test-kit-build-more>
      <p v-if="build.mode" class="kit-muted mb-2">{{ build.mode }}.</p>
      <dl class="kit-dl">
        <template v-for="r in build.more" :key="r.label">
          <dt>{{ r.label }}</dt>
          <dd>{{ r.text }}</dd>
        </template>
      </dl>
      <p class="mt-2">
        <RouterLink :to="compareTo" class="kit-link" data-test-kit-compare-mains>Compare main stats</RouterLink>
        <span class="kit-sub">Every main-stat layout of this build in its best team, on Team rankings.</span>
      </p>
    </Fold>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the first block of a brief: one build in eight lines beside what the account wears (glance.ts), a
// switch where Riley's table holds more than one, and everything else about the build behind one line.
import { computed } from "vue";
import Fold from "../ui/Fold.vue";
import SegControl from "../ui/SegControl.vue";
import type { Worn } from "./glance";

const picked = defineModel<string>({ required: true });
const props = defineProps<{
  builds: ReadonlyArray<{ id: string; short: string }>;
  build: { id: string; mode: string | null; more: Array<{ label: string; text: string }> };
  rows: ReadonlyArray<{ id: string; label: string; value: string; worn: Worn | null; note?: string; /** what is worn falls short of a need */ short?: boolean; /** worked out right now: the words only hold the place */ pending?: boolean }>;
  /** "From version 4.0, Dec 22" */
  age: string;
  compareTo: string;
}>();
const cut = (text: string): number => text.lastIndexOf(" ") + 1;
const allButLastWord = (text: string): string => text.slice(0, cut(text));
const lastWord = (text: string): string => text.slice(cut(text));
const options = computed(() => (props.builds.length > 1 ? props.builds.map((b) => ({ value: b.id, label: b.short })) : []));
</script>
