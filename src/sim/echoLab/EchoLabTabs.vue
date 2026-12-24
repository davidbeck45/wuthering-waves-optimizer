<template>
  <div class="echo-lab__views" data-test-echo-lab-tabs>
    <!-- wide enough: one row, each group under the question it answers -->
    <nav class="echo-lab__tabs" aria-label="Echo Lab views">
      <div v-for="g in groups" :key="g.label" class="echo-lab__group">
        <span class="echo-lab__group-label" aria-hidden="true">{{ g.label }}</span>
        <div class="echo-lab__group-tabs">
          <button
            v-for="t in g.tabs"
            :key="t.id"
            type="button"
            class="plus-seg__item echo-lab__tab"
            :class="model === t.id && 'plus-seg__item--on'"
            :aria-current="model === t.id ? 'true' : undefined"
            :data-test-echo-lab-tab="t.id"
            @click="model = t.id">
            {{ t.label }}<span v-if="t.count != null" class="plus-seg__count">{{ t.count }}</span>
          </button>
        </div>
      </div>
    </nav>
    <!-- a phone: the row showed two of its tabs, the rest behind a sideways swipe -->
    <select v-model="model" class="echo-lab__pick select select-bordered" aria-label="Echo Lab views" data-test-echo-lab-view>
      <optgroup v-for="g in groups" :key="g.label" :label="g.label">
        <option v-for="t in g.tabs" :key="t.id" :value="t.id">{{ t.label }}{{ t.count != null ? ` (${t.count})` : "" }}</option>
      </optgroup>
    </select>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
// Wuthering Tools+ Echo Lab — the switch between the page's views: a row of tabs, or one select where the row does not
// fit (a container query in echoLab.css, in rem, so a phone's larger text counts).
defineProps<{ groups: ReadonlyArray<{ label: string; tabs: ReadonlyArray<{ id: T; label: string; count?: number | null }> }> }>();
const model = defineModel<T>({ required: true });
</script>
