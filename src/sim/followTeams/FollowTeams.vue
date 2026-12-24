<template>
  <div v-if="line" class="wt-syncn" role="status" data-test-follow-teams>
    <component :is="quiet ? 'div' : Notice" v-bind="quiet ? { class: 'wt-follow__row' } : { tone: 'info' }">
      <span class="wt-follow__words"><b :data-test-follow-line="kind">{{ line }}</b>{{ more }}</span>
      <span class="wt-follow__acts">
        <template v-if="kind === 'ask'">
          <button type="button" class="plus-btn" data-test-follow-yes @click="answer(true)">Let them follow</button>
          <button type="button" class="plus-btn plus-btn--ghost" data-test-follow-no @click="answer(false)">No, leave them</button>
        </template>
        <template v-else-if="kind === 'done'">
          <RouterLink class="plus-link" :to="{ path: '/whats-new', query: { tab: 'numbers' } }" data-test-follow-moved>What moved</RouterLink>
          <button type="button" class="plus-btn" :disabled="undoing" data-test-follow-undo @click="undo">Undo</button>
          <button type="button" class="plus-btn plus-btn--ghost" data-test-follow-close @click="followed = null">Close</button>
        </template>
        <button v-else type="button" class="plus-btn plus-btn--ghost" @click="said = null">Close</button>
      </span>
    </component>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+: the line of the teams that keep up by themselves (follow.ts, beta "followTeams"), beside the sync
// notice on /teams and /account (SyncNotice.vue mounts it only with the switch on, and that starts the work). It asks once
// about teams from before the stamps or from a file, says once what a pass did, and undoes it.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { plural } from "../syncNotice/syncState";
import type { StampedTeam } from "../syncNotice/teamState";
import Notice from "../ui/Notice.vue";
import { answerAsk, followed, following, keepFollowing, toAskAbout, undoFollow } from "./follow";
import { history } from "./history";
import { undoText } from "./undoText";

defineOptions({ name: "FollowTeams" });
defineProps<{ quiet?: boolean }>();

const { teams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: StampedTeam[] } };
const characterStore = useCharacterStore();
const said = ref<string | null>(null);
const undoing = ref(false);
const ask = computed(() => toAskAbout(teams.value, characterStore.characters, history.value));
const kind = computed(() => (said.value ? "said" : followed.value ? "done" : ask.value.length && !following.value ? "ask" : null));
const line = computed(() => {
  if (kind.value === "said") return said.value;
  if (kind.value === "done") return `${plural(followed.value!.ids.length, "team")} brought up to date.`;
  if (kind.value === "ask") return `${plural(ask.value.length, "team")} from Team rankings: let ${ask.value.length === 1 ? "it" : "them"} follow your account?`;
  return null;
});
const more = computed(() =>
  kind.value === "ask" ? ` Changes you made to ${ask.value.length === 1 ? "its" : "their"} actions, rotation time or enemy settings until now are replaced; a team you edit from now on is left alone.` : "",
);

async function answer(yes: boolean): Promise<void> {
  const ids = ask.value.map((t) => t.id);
  const done = await answerAsk(ids, yes);
  if (yes && !done.length && ids.some((id) => !teams.value.find((t) => t.id === id)?.generatedAs)) said.value = "They could not be brought up to date just now. Sync my teams does it by hand.";
}

async function undo(): Promise<void> {
  if (undoing.value || !followed.value) return;
  undoing.value = true;
  const out: Array<{ name: string; answer: Awaited<ReturnType<typeof undoFollow>> }> = [];
  for (const id of followed.value.ids) out.push({ name: teams.value.find((t) => t.id === id)?.name ?? "", answer: await undoFollow(id) });
  undoing.value = false;
  followed.value = null;
  said.value = undoText(out);
}

let stop = (): void => {};
onMounted(() => (stop = keepFollowing()));
onBeforeUnmount(() => stop());
</script>

<style scoped>
.wt-syncn {
  margin-bottom: var(--plus-gap-item, 0.6rem);
}
.wt-follow__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
  max-width: 48rem;
  font-size: 0.75rem;
  line-height: 1.375;
}
.wt-follow__words {
  flex: 1 1 18rem;
  min-width: 0;
}
.wt-follow__words b {
  font-weight: 600;
}
.wt-follow__acts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
}
</style>
