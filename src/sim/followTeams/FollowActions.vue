<template>
  <template v-if="kind === 'ask'">
    <button type="button" class="plus-btn" data-test-follow-yes @click="emit('answer', true)">Let them follow</button>
    <button type="button" class="plus-btn plus-btn--ghost" data-test-follow-no @click="emit('answer', false)">No, leave them</button>
  </template>
  <template v-else>
    <template v-if="kind === 'done'">
      <RouterLink class="plus-link" :to="{ path: '/whats-new', query: { tab: 'numbers' } }" data-test-follow-moved>What moved</RouterLink>
      <button type="button" class="plus-btn" :disabled="busy" data-test-follow-undo @click="emit('undo')">Undo</button>
    </template>
    <button type="button" class="plus-btn plus-btn--ghost" data-test-follow-close @click="emit('close')">Close</button>
  </template>
</template>

<script setup lang="ts">
// The buttons of the line about teams that keep up by themselves (FollowTeams.vue), the same on /teams and /account.
defineOptions({ name: "FollowActions" });
defineProps<{ kind: "ask" | "done" | "said" | null; busy: boolean }>();
const emit = defineEmits<{ answer: [yes: boolean]; undo: []; close: [] }>();
</script>
