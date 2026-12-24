<template>
  <button v-if="kind !== 'done'" type="button" class="plus-btn" :disabled="busy" data-test-sync-notice-go @click="emit('go')">
    <span v-if="busy" class="plus-spin" aria-hidden="true"></span>{{ busy ? "Syncing…" : "Sync my teams" }}
  </button>
  <button v-if="kind === 'behind'" type="button" class="plus-btn plus-btn--ghost" :aria-label="HIDE" :title="HIDE" data-test-sync-notice-hide @click="emit('hide')">Hide</button>
  <template v-if="kind === 'done'">
    <RouterLink class="plus-link" :to="{ path: '/whats-new', query: { tab: 'numbers' } }" data-test-sync-notice-moved>What moved</RouterLink>
    <button v-if="undo" type="button" class="plus-btn" data-test-sync-notice-undo @click="emit('undo')">Undo</button>
    <button type="button" class="plus-btn plus-btn--ghost" data-test-sync-notice-close @click="emit('close')">Close</button>
  </template>
</template>

<script setup lang="ts">
// The sync notice's buttons (SyncNotice.vue), the same in the notice on /account and the quiet line on /teams.
defineOptions({ name: "SyncNoticeActions" });
defineProps<{ kind: "behind" | "busy" | "done"; busy: boolean; undo: boolean }>();
const emit = defineEmits<{ go: []; hide: []; undo: []; close: [] }>();
const HIDE = "Hide this notice until the next update of Team rankings or of these resonators";
</script>
