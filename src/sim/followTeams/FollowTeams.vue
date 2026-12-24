<template>
  <div v-if="line" ref="root" class="wt-syncn wt-follow" role="status" tabindex="-1" data-test-follow-teams>
    <div v-if="quiet" class="wt-follow__row">
      <span class="wt-follow__words"><b :data-test-follow-line="kind">{{ line }}</b>{{ more }}</span>
      <span class="wt-follow__acts"><FollowActions v-bind="acts" @answer="answer" @undo="undo" @close="close" /></span>
    </div>
    <Notice v-else tone="info">
      <b :data-test-follow-line="kind">{{ line }}</b>{{ more }}
      <template #actions><FollowActions v-bind="acts" @answer="answer" @undo="undo" @close="close" /></template>
    </Notice>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+: the line of the teams that keep up by themselves (follow.ts, beta "followTeams"), beside the sync
// notice on /teams and /account (SyncNotice.vue mounts it only with the switch on, and that starts the work). It asks once
// about teams from before the stamps or from a file (which ones, with a tick each, is SyncQuestion.vue's), says while they
// are brought up to date and once what a pass did, and undoes it. A press takes its own button away: the keyboard's place
// goes on to the line's next button, to the line while it works, or to what follows a line that is gone.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { plural, syncState } from "../syncNotice/syncState";
import type { StampedTeam } from "../syncNotice/teamState";
import { teamTitle } from "../syncNotice/teamTitle";
import Notice from "../ui/Notice.vue";
import FollowActions from "./FollowActions.vue";
import { answerAsk, followed, keepFollowing, toAskAbout, undoFollow, type LeftOut } from "./follow";
import { history } from "./history";
import { undoText } from "./undoText";

defineOptions({ name: "FollowTeams" });
defineProps<{ quiet?: boolean }>();

const { teams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: StampedTeam[] } };
const characterStore = useCharacterStore();
const root = ref<HTMLElement | null>(null);
const said = ref<string | null>(null);
const room = ref(false);
/** how many teams the answer is at */
const at = ref(0);
const undoing = ref(false);
const ask = computed(() => toAskAbout(teams.value, characterStore.characters, history.value));
const kind = computed<"ask" | "busy" | "done" | "said" | null>(() => (at.value ? "busy" : said.value ? "said" : followed.value ? "done" : ask.value.length ? "ask" : null));

const titleOf = (id: string): string => {
  const team = teams.value.find((t) => t.id === id);
  return team ? teamTitle(team) : "A team";
};
const leftText = (left: readonly LeftOut[]): string => [...left.slice(0, 2).map((l) => `${titleOf(l.id)}: ${l.why}.`), left.length > 2 ? `${left.length - 2} more could not be read.` : ""].filter(Boolean).join(" ");
/** "Anna is S1 now": why, when it is one reason, and the player did not just say so */
const cause = computed(() => {
  const [first, ...others] = [...new Set(followed.value?.causes)];
  return first && !others.length && first !== "you let it follow your account" ? first : null;
});
const line = computed(() => {
  const done = followed.value;
  if (kind.value === "busy") return `Bringing ${plural(at.value, "team")} up to date…`;
  if (kind.value === "said") return said.value;
  if (kind.value === "done") return `${done!.ids.length === 1 ? titleOf(done!.ids[0]!) : plural(done!.ids.length, "team")} brought up to date${cause.value ? `: ${cause.value}` : ""}.`;
  if (kind.value === "ask") return `${plural(ask.value.length, "team")} from Team rankings: let ${ask.value.length === 1 ? "it" : "them"} follow your account?`;
  return null;
});
const more = computed(() => (kind.value === "ask" ? " You see which first." : kind.value === "done" && followed.value!.left.length ? ` ${leftText(followed.value!.left)}` : ""));

const acts = computed(() => ({ kind: kind.value, undoing: undoing.value, room: room.value && kind.value === "said" }));

/** a press in the line was the last thing the keyboard did */
let pressed = false;
let after: HTMLElement | undefined;
const press = (): void => {
  pressed = Boolean(root.value?.contains(document.activeElement));
  after = [...document.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select")].find(
    (el) => root.value && !root.value.contains(el) && el.tabIndex >= 0 && root.value.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && el.getClientRects().length > 0,
  );
};
watch([kind, line], async () => {
  if (!pressed) return;
  await nextTick();
  const now = document.activeElement;
  if (now && now !== document.body && !root.value?.contains(now)) return; // gone on elsewhere
  if (kind.value !== "busy") pressed = false;
  (root.value ? (root.value.querySelector<HTMLElement>("button:not([disabled])") ?? root.value) : after?.isConnected ? after : null)?.focus({ preventScroll: true });
}, { flush: "post" });

const close = (): void => {
  press();
  said.value = null;
  room.value = false;
  followed.value = null;
};

/** Which of them? Null: not now. */
function askWhich(list: readonly StampedTeam[]): Promise<string[] | null> {
  syncState.question.value?.answer(null);
  return new Promise((resolve) => {
    syncState.question.value = {
      teams: list.map((t) => ({ id: t.id, title: teamTitle(t), edited: false, unknown: !t.generatedAs })),
      own: 0,
      spread: "",
      follow: true,
      answer: (ids) => {
        syncState.question.value = null;
        resolve(ids);
      },
    };
  });
}

const FULL = "this browser's storage is full. Delete some versions in Build history to make room";
async function answer(yes: boolean): Promise<void> {
  press();
  const ids = ask.value.map((t) => t.id);
  const chosen = yes ? await askWhich(ask.value) : [];
  if (!chosen) return void (pressed = false); // Cancel: the question gives the focus back itself
  const no = ids.filter((id) => !chosen.includes(id));
  const kept = no.length ? await answerAsk(no, false) : null;
  if (!yes) {
    if (kept?.stuck) full(`They stay as they are for this visit. The site will ask again on the next one, because it could not keep your answer: ${FULL}.`);
    return;
  }
  at.value = chosen.length;
  try {
    const out = await answerAsk(chosen, true);
    if (out.stuck === "full") full(`Nothing was changed: the site keeps a copy of each team first, and ${FULL}, then open this page again.`);
    else if (out.stuck === "busy") said.value = "Nothing was changed: another sync of your teams was at work, here or in another tab. Open this page again to let them follow.";
    else if (out.stuck) said.value = "They could not be worked out just now, and nothing was changed. Open this page again to try once more.";
    else if (!out.done.length) said.value = leftText(out.left) || "Read again: nothing moved in your teams.";
  } finally {
    at.value = 0;
  }
}
function full(text: string): void {
  said.value = text;
  room.value = true;
}

async function undo(): Promise<void> {
  if (undoing.value || !followed.value) return;
  press();
  undoing.value = true;
  const out: Array<{ title: string; answer: Awaited<ReturnType<typeof undoFollow>> }> = [];
  for (const id of followed.value.ids) out.push({ title: titleOf(id), answer: await undoFollow(id) });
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
.wt-follow:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 4px;
  border-radius: 0.25rem;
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
  gap: 0.375rem 0.625rem;
}
</style>
