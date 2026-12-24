<template>
  <span v-if="edited" data-test-team-kept="edited">Edited by you</span>
  <button v-else-if="updated && entry" type="button" class="wt-kept" :title="`What was updated in this team, and undo`" data-test-team-kept="updated" @click.stop="open">Updated {{ fmtDate(updated) }}</button>
  <span v-else-if="updated" data-test-team-kept="updated">Updated {{ fmtDate(updated) }}</span>
</template>

<script setup lang="ts">
// Wuthering Tools+: a saved team's card says when it was last brought up to date, or that the player edited it and it is
// left alone (batch 36, beta "followTeams": with the switch off the card is as it was). Pressed, the date shows what the
// last changes were and puts the team back as it was before the newest.
import { computed } from "vue";
import { useConfirm } from "../../composables/useConfirm";
import { useToast } from "../../composables/useToast";
import { useBeta } from "../beta/useBeta";
import { fmtDate } from "../display/format";
import { undoFollow } from "../followTeams/follow";
import { history } from "../followTeams/history";
import { undoText } from "../followTeams/undoText";
import { parsePresetName } from "../presets/presetName";
import { contentHash } from "../syncNotice/teamOrigin";
import { isEdited, type StampedTeam } from "../syncNotice/teamState";

defineOptions({ name: "TeamKeptMark" });
const props = defineProps<{ team: StampedTeam & { syncedAt?: number | null } }>();

const on = useBeta("followTeams");
const edited = computed(() => on.value && isEdited(props.team));
const updated = computed(() => (on.value && props.team.syncedAt ? props.team.syncedAt : null));
const entry = computed(() => {
  const rec = history.value.teams[props.team.id];
  // changed since, by the player or a sync by hand: nothing here to undo
  return rec?.changes.length && rec.before && rec.after === contentHash(props.team) ? rec : null;
});

async function open(): Promise<void> {
  const { ask } = useConfirm();
  const rec = entry.value!;
  const { id, name } = props.team;
  const title = parsePresetName(name).title || name;
  const choice = await ask(`Brought up to date by itself. Undo puts it back as it was before ${fmtDate(rec.changes[0]!.at)}, and it then stays so until you sync by hand.`, {
    title,
    items: rec.changes.map((c) => `${fmtDate(c.at)}: ${c.cause}. ${c.moved.charAt(0).toUpperCase()}${c.moved.slice(1)}.`),
    confirmLabel: "Undo",
    cancelLabel: "Close",
  });
  if (choice !== "confirm") return;
  const answer = await undoFollow(id);
  useToast().showToast(undoText([{ name, answer }]), answer === "undone" ? "success" : "info", 7000);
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
