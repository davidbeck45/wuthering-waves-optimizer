<template>
  <FollowTeams v-if="follows" :quiet="quiet" />
  <div v-if="line" class="wt-syncn" :class="{ 'wt-syncn--quiet': quiet }" role="status" data-test-sync-notice>
    <div v-if="quiet" class="wt-syncn__row">
      <span class="wt-syncn__words"><b v-bind="hook">{{ line }}</b>{{ more }}</span>
      <span class="wt-syncn__acts"><SyncNoticeActions v-bind="acts" @go="go" @hide="hide" @undo="undo" @close="close" /></span>
    </div>
    <Notice v-else :tone="tone">
      <b v-bind="hook">{{ line }}</b>{{ more }}
      <template #actions><SyncNoticeActions v-bind="acts" @go="go" @hide="hide" @undo="undo" @close="close" /></template>
    </Notice>
  </div>
  <SyncQuestion />
</template>

<script setup lang="ts">
// Wuthering Tools+: "Your saved teams from Team rankings are behind" (keptNotice.ts says why), at the top of /account
// with its other notices (AccountView.vue) and as one quiet line in the engine's row on /teams (TeamListEngineNote.vue).
// Its button does the sync here, with the question and the Undo of the one on /rankings (rankings/syncMyTeams.ts, loaded
// on the press); then the line says what came of it. Hide keeps it away until something else falls behind.
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { useToast } from "../../composables/useToast";
import { useBeta } from "../beta/useBeta";
import Notice from "../ui/Notice.vue";
import { keptNotice, markHandledNow } from "./keptNotice";
import SyncNoticeActions from "./SyncNoticeActions.vue";
import SyncQuestion from "./SyncQuestion.vue";
import { NOTICE_SYNC_TEXT, SYNC_NOTICE_KEY, readHandled } from "./syncNotice";
import { plural, syncState } from "./syncState";
import type { StampedTeam } from "./teamState";

defineOptions({ name: "SyncNotice" });
defineProps<{
  /** one small line instead of a notice (/teams) */
  quiet?: boolean;
}>();

const { teams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: StampedTeam[] } };
const characterStore = useCharacterStore();
const handled = ref<string | null>(readHandled());
const { syncing, progress, report, syncError, undoRecord, undone } = syncState;
/** "Saved teams keep up by themselves" (beta): the notice speaks only of what that leaves */
const follows = useBeta("followTeams");
/** its code, loaded only with the switch on; until it is here the notice waits, so it never speaks of a team that follows */
const FollowTeams = defineAsyncComponent(() => import("../followTeams/FollowTeams.vue"));
const following = shallowRef<{ takenCareOf: typeof import("../followTeams/follow").takenCareOf; history: typeof import("../followTeams/history").history } | "gone" | null>(null);
watch(follows, async (on) => {
  if (!on || (following.value && following.value !== "gone")) return;
  try {
    const [{ takenCareOf }, { history }] = await Promise.all([import("../followTeams/follow"), import("../followTeams/history")]);
    following.value = { takenCareOf, history };
  } catch {
    following.value = "gone"; // could not be loaded: nothing follows on this visit
  }
}, { immediate: true });
const spoken = computed(() => {
  if (!follows.value || following.value === "gone") return teams.value;
  if (!following.value) return [];
  const taken = following.value.takenCareOf(teams.value, characterStore.characters, following.value.history.value);
  return teams.value.filter((t) => !taken.has(t.id));
});
const behind = computed(() => keptNotice(spoken.value, characterStore.characters, handled.value));

/** what a sync of this visit came to */
const outcome = computed(() => {
  if (syncError.value) return syncError.value;
  if (undone.value) return [`Undone: ${plural(undone.value.restored, "team")} put back.`, ...undone.value.kept.map((k) => `${k.name}: ${k.why}.`)].join(" ");
  const r = report.value;
  if (!r) return null;
  const failed = r.teams.filter((t) => t.status === "failed");
  return [
    r.updated ? `${plural(r.updated, "team")} brought up to date.` : r.unchanged ? "Read again: nothing moved in your teams." : "",
    ...failed.slice(0, 2).map((t) => `${t.name.replace(/ \(wuwa_calc.*\)$/, "")}: ${t.reason}.`),
    failed.length > 2 ? `${failed.length - 2} more could not be read.` : "",
  ].filter(Boolean).join(" ");
});
const kind = computed<"behind" | "busy" | "done">(() => (syncing.value ? "busy" : outcome.value ? "done" : "behind"));
const line = computed(() =>
  kind.value === "busy" ? (progress.value && progress.value.total > 1 ? `Bringing ${progress.value.done + 1} of ${progress.value.total} teams up to date…` : "Bringing your team up to date…") : kind.value === "done" ? outcome.value : (behind.value?.headline ?? null),
);
const tone = computed(() => (kind.value === "done" && !syncError.value ? "ok" : kind.value === "busy" ? "info" : "warn"));

const hook = computed(() => ({ [`data-test-sync-notice-${kind.value === "behind" ? "text" : kind.value}`]: "" }));
const more = computed(() => (kind.value === "behind" ? ` ${NOTICE_SYNC_TEXT}` : ""));
const acts = computed(() => ({ kind: kind.value, busy: syncing.value, undo: Boolean(undoRecord.value) }));

/** the work, loaded when asked for */
async function work(run: (m: typeof import("../rankings/syncMyTeams")) => Promise<unknown>): Promise<void> {
  try {
    await run(await import("../rankings/syncMyTeams"));
  } catch {
    useToast().showToast("The sync could not be loaded. Check your connection, then try again.", "error", 8000);
  }
  handled.value = readHandled();
}
const go = (): Promise<void> => work((m) => m.syncMyTeams("mine"));
const undo = (): Promise<void> => work((m) => m.undoLastSync());
const close = (): void => {
  report.value = null;
  undone.value = null;
  syncError.value = null;
};
function hide(): void {
  handled.value = markHandledNow(teams.value, characterStore.characters);
}

// another tab hid it, or ran a Sync
const onStorage = (e: StorageEvent): void => {
  if (e.key === SYNC_NOTICE_KEY || e.key === null) handled.value = readHandled();
};
onMounted(() => window.addEventListener("storage", onStorage));
onBeforeUnmount(() => {
  window.removeEventListener("storage", onStorage);
  // the outcome was read here; the bar on /rankings starts with its own
  if (!syncing.value) close();
});
</script>

<style scoped>
.wt-syncn {
  margin-bottom: var(--plus-gap-item, 0.6rem);
}
.wt-syncn--quiet {
  max-width: 48rem;
  font-size: 0.75rem;
  line-height: 1.375;
}
.wt-syncn__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
}
.wt-syncn__words {
  flex: 1 1 18rem;
  min-width: 0;
}
.wt-syncn__words b {
  font-weight: 600;
}
.wt-syncn__acts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
}
</style>
