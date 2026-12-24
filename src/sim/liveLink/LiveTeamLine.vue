<template>
  <!-- the element stays, empty, so a screen reader hears what is put into it -->
  <section class="live-team" :data-shown="line ? '' : undefined" :aria-label="line ? 'Your team after this change' : undefined">
    <p class="sr-only" role="status" data-test-live-team-said>{{ said }}</p>
    <div v-if="line" ref="bar" class="live-team__bar wt-plus-bar" :data-kind="line.kind" :data-menu="menuOpen ? '' : undefined" data-test-live-team @keydown.esc="closeMenu(true)">
      <p v-if="line.kind === 'working'" class="live-team__note" data-test-live-team-working>
        <span class="live-team__spin" aria-hidden="true"></span>Working out your team's damage
        <BetaTag feature="liveLink" class="live-team__beta" />
      </p>
      <template v-else-if="line.kind === 'note'">
        <p class="live-team__note"><span data-test-live-team-note>{{ noteText }}</span><BetaTag feature="liveLink" class="live-team__beta" /></p>
        <RouterLink v-if="line.note === 'noTeam'" to="/teams" class="plus-btn live-team__button">Open Teams</RouterLink>
      </template>
      <template v-else>
        <RouterLink :to="teamLink" class="live-team__open" :title="openTitle" :aria-label="openTitle" data-test-live-team-open></RouterLink>
        <div class="live-team__text" :aria-busy="line.busy">
          <p v-if="line.text" class="live-team__off" data-test-live-team-off>{{ line.text }}</p>
          <p v-else class="live-team__figures">
            <b class="live-team__change" :data-tone="tone" data-test-live-team-change>{{ change }}</b>
            <span class="live-team__now"><span data-test-live-team-now>{{ fmtInt(line.now) }}</span> DPS</span>
          </p>
          <p class="live-team__small">
            <span v-if="!line.text" class="live-team__was">was <span data-test-live-team-before>{{ fmtInt(line.before) }}</span></span>
            <TeamFaces :ids="ids" :size="22" :dots="false" class="live-team__faces" aria-hidden="true" />
            <span class="live-team__with">{{ mates }}</span>
            <BetaTag feature="liveLink" class="live-team__beta" />
            <span v-if="shortNote" class="live-team__warn" :title="line.warning || undefined" data-test-live-team-warning>{{ shortNote }}</span>
          </p>
        </div>
      </template>
      <button v-if="line.kind === 'team' && canUndo" type="button" class="plus-btn live-team__button" data-test-live-team-undo @click="keepPlace(undo, places)">Undo</button>
      <button ref="menuButton" type="button" class="plus-btn plus-btn--ghost plus-btn--icon live-team__more" :aria-label="`More for ${name}`" :aria-expanded="menuOpen" data-test-live-team-more @click="menuOpen = !menuOpen">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      </button>
      <div v-if="menuOpen" class="live-team__menu" data-test-live-team-menu>
        <p class="live-team__menu-title">Tools for {{ name }}</p>
        <RouterLink v-for="t in tools" :key="t.id" :to="t.to" :title="t.why" :data-test-live-team-tool="t.id">{{ t.label }}</RouterLink>
        <RouterLink to="/settings?section=labs#beta-liveLink" data-test-live-team-beta>Beta: turn this line off</RouterLink>
        <button type="button" data-test-live-team-hide @click="hide">Hide until the next change</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+: the line that says what an edit in the calculator does to the team (README, "Live team damage in
// the calculator"). What it knows is useLiveLink.ts; this is the words, the links and the menu.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { characterLinks } from "../account/characterLinks";
import BetaTag from "../beta/BetaTag.vue";
import { keepPlace } from "../a11y/keepPlace";
import { fmtInt, fmtSignedPct } from "../display/format";
import { characterShortName } from "../display/names";
import { rotationPath } from "../rotation/hash";
import { usePlusBar } from "../shell/plusBar";
import { pageHeading } from "../shell/routeFocus";
import { savedRotationOf, teamCharsOf } from "../teamLinks/teamLinks";
import TeamFaces from "../ui/TeamFaces.vue";
import { useLiveLink } from "./useLiveLink";
import "./liveLink.css";

const props = defineProps<{ character: string }>();
const emit = defineEmits<{ undone: [] }>();

const { line, canUndo, undo, hide: hideLine } = useLiveLink(() => props.character, { onUndo: () => emit("undone") });

const bar = ref<HTMLElement | null>(null);
usePlusBar(bar);

const name = computed(() => characterShortName(props.character));
const team = computed(() => (line.value && line.value.kind !== "working" ? line.value.team : null));
const ids = computed(() => teamCharsOf(team.value?.characterIds ?? []) ?? []);
const others = computed(() => ids.value.filter((id) => id !== props.character).map(characterShortName).join(" + "));
const mates = computed(() => `with ${others.value}`);

const share = computed(() => (line.value?.kind === "team" && line.value.before ? line.value.now / line.value.before - 1 : 0));
const still = computed(() => Math.abs(share.value) < 0.0005);
const change = computed(() => (still.value ? "No change" : fmtSignedPct(share.value)));
const tone = computed(() => (still.value ? "same" : share.value > 0 ? "up" : "down"));

const noteText = computed(() => {
  if (line.value?.kind !== "note") return "";
  return {
    noTeam: `Save a team with ${name.value} to see its damage move here.`,
    otherBuild: `Your team with ${others.value} runs another build of ${name.value}, so this change does not move it.`,
    noRotation: `wuwa_calc has no rotation for ${name.value} with ${others.value}, so there is no team figure here.`,
    noEngine: "wuwa_calc did not start, so there is no team figure here.",
  }[line.value.note];
});
const shortNote = computed(() => {
  if (line.value?.kind !== "team") return "";
  if (line.value.warning) return /energy/i.test(line.value.warning) ? "Too little Energy Regen for it" : "Too little Crit. Rate for it";
  return line.value.otherRotation ? "Another rotation is best now" : "";
});

const teamLink = computed(() => rotationPath(savedRotationOf(ids.value, team.value?.id, useTeamRotationsStore().teams)));
const summary = computed(() => {
  if (line.value?.kind !== "team") return noteText.value;
  const l = line.value;
  return [l.text || `${change.value}: ${fmtInt(l.now)} DPS, was ${fmtInt(l.before)}`, `${name.value} ${mates.value}`, shortNote.value].filter(Boolean).join(". ");
});
const openTitle = computed(() => `${summary.value}. Open the team's cue card`);
/** said when an answer stands, not while the next one is worked out */
const said = ref("");
watch([line, summary], () => {
  if (!line.value || line.value.kind === "working") said.value = "";
  else if (line.value.kind === "note" || !line.value.busy) said.value = summary.value;
});

const tools = computed(() => {
  const owned = Boolean((useCharacterStore().characters as Record<string, { weapon?: string | null }>)[props.character]?.weapon);
  return characterLinks(props.character, owned, { team: ids.value });
});

const menuOpen = ref(false);
const menuButton = ref<HTMLButtonElement | null>(null);
function closeMenu(back = false): void {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  if (back) void nextTick(() => menuButton.value?.focus());
}
function hide(): void {
  void keepPlace(() => {
    closeMenu();
    hideLine();
  }, places);
}
/** where the player was in the calculator when the line last moved: Undo and Hide take the line away, and the keyboard goes back there */
let edited: HTMLElement | null = null;
watch(line, () => {
  const at = document.activeElement as HTMLElement | null;
  if (at && at !== document.body && !bar.value?.contains(at)) edited = at;
});
const places = (): Array<HTMLElement | null> => [edited, pageHeading(document)];
const onOutside = (e: Event): void => {
  if (!bar.value?.contains(e.target as Node)) closeMenu();
};
onMounted(() => document.addEventListener("click", onOutside));
onBeforeUnmount(() => document.removeEventListener("click", onOutside));
watch(line, (l) => {
  if (!l) menuOpen.value = false;
});
</script>
