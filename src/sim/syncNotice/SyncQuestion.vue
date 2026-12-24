<template>
  <Teleport to="body">
    <dialog ref="dialogEl" class="modal confirm-dialog" aria-labelledby="wt-syncq-title" aria-describedby="wt-syncq-text" data-test-sync-question @close="closed">
      <form method="dialog" class="modal-backdrop" @submit.prevent="answer(null)">
        <button type="submit" tabindex="-1">close</button>
      </form>
      <div v-if="asked" class="modal-box">
        <h3 id="wt-syncq-title" class="text-lg font-bold">{{ asked.follow ? "Let your teams follow your account" : "Sync my teams" }}</h3>
        <p id="wt-syncq-text" class="py-4" aria-live="polite">{{ questionText(asked, ticked) }}</p>
        <ul class="wt-syncq__teams">
          <li v-for="t in asked.teams" :key="t.id">
            <label class="wt-syncq__team" :data-test-sync-question-team="t.title">
              <input type="checkbox" class="checkbox checkbox-sm" :checked="ticked.has(t.id)" @change="toggle(t.id)" />
              <span class="wt-syncq__name">{{ t.title }}</span>
              <span v-if="t.edited" class="wt-syncq__edited" data-test-sync-question-edited>Edited by you</span>
            </label>
          </li>
        </ul>
        <div class="modal-action">
          <button ref="cancelEl" type="button" class="btn" @click="answer(null)">Cancel</button>
          <button type="button" class="btn btn-primary" :disabled="!ticked.size" @click="answer([...ticked])">{{ asked.follow ? `Let ${plural(ticked.size, "team")} follow` : `Sync ${plural(ticked.size, "team")}` }}</button>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
// Wuthering Tools+: which saved teams should a sync bring up to date? Dressed as Ryan's confirm question
// (ConfirmDialog.vue), whose list cannot be ticked: a team the player edited stands unticked and says so, so it is never
// rewritten without being asked for (batch 36). The teams that keep up by themselves ask here too (`follow`), before the
// first of them is rewritten. One per page, beside whatever starts the sync; asked through
// syncState.ts `question`.
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { plural, questionText, syncState } from "./syncState";

defineOptions({ name: "SyncQuestion" });

const asked = syncState.question;
const dialogEl = ref<HTMLDialogElement | null>(null);
const cancelEl = ref<HTMLButtonElement | null>(null);
const ticked = ref<Set<string>>(new Set());
let opener: HTMLElement | null = null;

function toggle(id: string): void {
  const next = new Set(ticked.value);
  if (!next.delete(id)) next.add(id);
  ticked.value = next;
}
const answer = (ids: string[] | null): void => asked.value?.answer(ids);
const closed = (): void => answer(null); // Escape

async function follow(): Promise<void> {
  const el = dialogEl.value;
  if (!el) return;
  if (!asked.value) {
    if (el.open) el.close();
    const back = opener;
    opener = null;
    void nextTick(() => back?.isConnected && back.focus({ preventScroll: true }));
    return;
  }
  ticked.value = new Set(asked.value.teams.filter((t) => !t.edited).map((t) => t.id));
  if (el.open) return;
  opener = document.activeElement as HTMLElement | null;
  await nextTick();
  el.showModal();
  cancelEl.value?.focus({ preventScroll: true });
}
watch(asked, () => void follow());
onMounted(() => asked.value && void follow());
// the page is left with the question open: that is a no
onBeforeUnmount(() => answer(null));
</script>

<style scoped>
.wt-syncq__teams {
  max-height: min(18rem, 34dvh);
  overflow-y: auto;
  margin: -0.25rem 0 1rem;
  padding: 0.25rem 0.75rem;
  border-radius: 0.5rem;
  background: oklch(var(--b2));
}
/* a small phone with large text: the title and both buttons stay in view, the list gives way */
@media (max-height: 800px) {
  .wt-syncq__teams {
    max-height: min(18rem, 26dvh);
  }
}
.wt-syncq__team {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.125rem 0.625rem;
  min-height: 44px;
  cursor: pointer;
  font-size: 0.875rem;
  line-height: 1.3;
}
.wt-syncq__name {
  flex: 1 1 10rem;
  min-width: 0;
}
.wt-syncq__edited {
  font-size: 0.75rem;
  color: oklch(var(--bc) / 0.7);
}
@media (min-width: 768px) {
  .wt-syncq__team {
    min-height: 2rem;
  }
}
</style>
