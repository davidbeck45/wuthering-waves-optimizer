<template>
  <span v-if="edited" data-test-team-kept="edited">Edited by you</span>
  <button v-else-if="updated && entry" type="button" class="wt-kept" :title="`What was updated in this team, and undo`" data-test-team-kept="updated" @click.stop="open">Updated {{ fmtDate(updated) }}</button>
  <span v-else-if="updated" data-test-team-kept="updated">Updated {{ fmtDate(updated) }}</span>
</template>

<script setup lang="ts">
// Wuthering Tools+: a saved team's card says when it was last brought up to date, or that the player edited it and it is
// left alone (batch 36, beta "followTeams"). Pressed, the date shows what the last changes were and puts the team back as
// it was before the newest. With the switch off the card is as it was, but for that way back: it was promised, so it
// stays while its copy is kept. The Undo's own code is loaded on the press.
import { computed } from "vue";
import { useConfirm } from "../../composables/useConfirm";
import { useToast } from "../../composables/useToast";
import { useBeta } from "../beta/useBeta";
import { fmtDate } from "../display/format";
import { historyOnce } from "../followTeams/history";
import { contentHash } from "../syncNotice/teamOrigin";
import { isEdited, type StampedTeam } from "../syncNotice/teamState";
import { teamTitle } from "../syncNotice/teamTitle";

defineOptions({ name: "TeamKeptMark" });
const props = defineProps<{ team: StampedTeam & { syncedAt?: number | null } }>();

const on = useBeta("followTeams");
const history = historyOnce();
const edited = computed(() => on.value && isEdited(props.team));
const entry = computed(() => {
  const rec = history.value.teams[props.team.id];
  // changed since, by the player or a sync by hand: nothing here to undo
  return rec?.changes.length && rec.before && rec.after === contentHash(props.team) ? rec : null;
});
const updated = computed(() => ((on.value || entry.value) && props.team.syncedAt ? props.team.syncedAt : null));

async function open(): Promise<void> {
  const { ask } = useConfirm();
  const rec = entry.value!;
  const { id } = props.team;
  const title = teamTitle(props.team);
  const choice = await ask(`Brought up to date by itself. Undo puts it back as it was before ${fmtDate(rec.changes[0]!.at)}, and it then stays so until you sync by hand.`, {
    title,
    items: rec.changes.map((c) => `${fmtDate(c.at)}: ${c.cause}. ${c.moved.charAt(0).toUpperCase()}${c.moved.slice(1)}.`),
    confirmLabel: "Undo",
    cancelLabel: "Close",
  });
  if (choice !== "confirm") return;
  const { showToast } = useToast();
  try {
    const [{ putTeamBack }, { undoText }] = await Promise.all([import("../followTeams/undoFollow"), import("../followTeams/undoText")]);
    const answer = await putTeamBack(id);
    showToast(undoText([{ title, answer }]), answer === "undone" ? "success" : "info", 7000);
  } catch {
    showToast("The Undo could not be loaded. Check your connection, then try again.", "error", 8000);
  }
}
</script>

<style scoped>
.wt-kept {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.wt-kept:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
@media (max-width: 767px) {
  .wt-kept {
    min-height: 44px;
    margin-block: -0.75rem;
  }
}
</style>
