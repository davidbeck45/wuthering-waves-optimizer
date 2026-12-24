<template>
  <LiveTeamLine v-if="on && character" :character="character" @undone="emit('undone')" />
</template>

<script setup lang="ts">
// Wuthering Tools+: the one component Ryan's Calculator.vue mounts for the live team line (a beta feature), and the one
// place its switch is asked. Off: the line's code is not fetched and nothing is drawn (README, "Live team damage in the
// calculator").
import { defineAsyncComponent } from "vue";
import { useBeta } from "../beta/useBeta";

defineProps<{ character: string }>();
const emit = defineEmits<{ undone: [] }>();
const on = useBeta("liveLink");
// no line where it cannot be fetched: the calculator is complete without it
const LiveTeamLine = defineAsyncComponent(() => import("./LiveTeamLine.vue"));
</script>
