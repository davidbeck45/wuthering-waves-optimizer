<template>
  <div v-if="shown" class="wt-syncn" role="status" data-test-sync-notice>
    <Notice tone="warn">
      <b data-test-sync-notice-text>{{ headline }}</b>
      {{ NOTICE_SYNC_TEXT }}
      <template #actions>
        <button type="button" class="plus-btn" data-test-sync-notice-go @click="go">Sync my teams</button>
        <button
          type="button"
          class="plus-btn plus-btn--ghost"
          aria-label="Hide this notice until Team rankings' next update"
          title="Hide this notice until Team rankings' next update"
          data-test-sync-notice-hide
          @click="hide">
          Hide
        </button>
      </template>
    </Notice>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — "Your saved teams from Team rankings are behind" (syncNotice.ts): one notice, mounted at the top of
// /account with its other notices (AccountView.vue) and on /teams' summary (TeamListEngineNote.vue). Its button opens the existing
// Sync my teams on /rankings (?sync=1, read by RankingsAccountBar.vue); Hide keeps it away until the next engine update.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import { useRouter } from "vue-router";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import Notice from "../ui/Notice.vue";
import { NOTICE_SYNC_TEXT, SYNC_HASH, SYNC_NOTICE_KEY, SYNC_QUERY, behindTeams, markHandled, noticeHeadline, readHandled, showSyncNotice, type TeamOrigin } from "./syncNotice";

defineOptions({ name: "SyncNotice" });

const router = useRouter();
const { teams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: TeamOrigin[] } };
const handled = ref<string | null>(readHandled());
const behind = computed(() => behindTeams(teams.value));
const shown = computed(() => showSyncNotice(behind.value, handled.value));
const headline = computed(() => noticeHeadline(behind.value));

function hide(): void {
  markHandled(behind.value.current);
  handled.value = behind.value.current;
}

function go(): void {
  void router.push({ path: "/rankings", query: { [SYNC_QUERY]: "1" }, hash: SYNC_HASH });
}

// another tab hid it, or ran a Sync
const onStorage = (e: StorageEvent): void => {
  if (e.key === SYNC_NOTICE_KEY || e.key === null) handled.value = readHandled();
};
onMounted(() => window.addEventListener("storage", onStorage));
onBeforeUnmount(() => window.removeEventListener("storage", onStorage));
</script>

<style scoped>
.wt-syncn {
  margin-bottom: var(--plus-gap-item, 0.6rem);
}
</style>
