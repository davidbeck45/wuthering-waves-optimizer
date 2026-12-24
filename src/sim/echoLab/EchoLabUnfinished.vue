<template>
  <!-- equipped echoes a Transducer cannot take yet: a note under the ranking, or under the empty state when it is all there is -->
  <div v-if="list.length" class="rounded-box border border-base-300 bg-base-100 px-3 py-2 text-sm" data-test-tdx-unfinished>
    <div class="font-semibold">Not fully tuned ({{ list.length }})</div>
    <p class="text-xs text-base-content/75">
      A Transducer takes an echo with all five lines. <a :href="href" class="link link-primary inline-block py-1" @click.prevent="emit('tune')">The odds of finishing each, under Level next</a>
    </p>
    <ul class="mt-1 space-y-0.5">
      <li v-for="u in list" :key="u.key">{{ u.name }}: {{ u.lines }} of 5 lines</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
defineProps<{ list: readonly { key: string; name: string; lines: number }[]; href: string }>();
const emit = defineEmits<{ tune: [] }>();
</script>
