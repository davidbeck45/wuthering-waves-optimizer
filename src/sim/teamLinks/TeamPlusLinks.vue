<template>
  <!-- links only (a plus page's team-tools strip): the page already ran the team, so no measurement and no DPS line -->
  <nav lang="en" v-if="linksOnly && chars" class="team-tools" aria-label="Team tools" data-test-team-tools>
    <span class="team-tools__label">Team tools</span>
    <RouterLink
      v-for="l in links"
      :key="l.id"
      :to="l.to"
      class="plus-btn team-tools__link"
      :class="{ 'plus-btn--ghost team-tools__link--rest': !TEAM_LINKS_FIRST.includes(l.id) }"
      :title="l.title"
      :aria-label="`${l.label}: ${l.title}`"
      :data-test-team-plus-link="l.id"
    >
      {{ l.label }}
    </RouterLink>
  </nav>
  <!-- Ryan's Teams editor: the bar every team page wears. A team that is not one of wuwa_calc's compositions shows
  nothing (kept in the DOM, hidden, so a test can tell "settled, none" from "still measuring") -->
  <div v-else-if="chars && !linksOnly" lang="en" v-show="shown" data-test-team-plus-links :data-state="state">
    <TeamBar :character-ids="chars" :team-id="savedTeamId" here="damage" :level="3" card :dps-attrs="{ 'data-test-team-plus-dps': '' }">
      <p class="team-bar__last">This DPS is Riley31415's wuwa_calc at your account. The DPS at the top is this app's calculator over your action list.</p>
    </TeamBar>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one team's plus tools (batch 21, seam S5), in two forms:
//
// - In Ryan's Teams editor (mounted with one line in TeamRotationTeamEditor.vue): the team bar (TeamBar.vue, batch 36)
//   with the saved team's wuwa_calc DPS, labelled as that engine's. Shown only once wuwa_calc has run the composition.
//   The editor passes no team id (Ryan's line stays as it is): the open team's id is read from the page's sessionStorage
//   key and used only while it still names these three.
// - `links-only` (one team among many: /matrix's cards): a strip of links, the page's own link left out with `omit`.
//   The page has already run the team, so nothing is measured.
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import type { RotationTarget } from "../rotation/hash";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import TeamBar from "./TeamBar.vue";
import { savedRotationOf, savedTeamIdFor, TEAM_LINKS_FIRST, teamCharsOf, teamPlusLinks, type TeamLinkId } from "./teamLinks";

const props = withDefaults(
  defineProps<{
    characterIds: ReadonlyArray<string | null | undefined>;
    /** the saved team's id, when the page knows it */
    teamId?: string | null;
    /** the page the strip sits on, left out */
    omit?: TeamLinkId | TeamLinkId[] | null;
    /** re-gear one member alone on Build my team */
    only?: string | null;
    /** the exact /rotation row when the page has one */
    rotationTarget?: RotationTarget | null;
    /** the strip alone: no measurement, no DPS line */
    linksOnly?: boolean;
    /** whose received buffs the Buff finder link lists (the main DPS when the page knows it); default the first member */
    buffsFor?: string | null;
  }>(),
  { teamId: null, omit: null, only: null, rotationTarget: null, linksOnly: false, buffsFor: null },
);

/** Ryan's key for the Teams page's open team (TeamRotations.vue, ACTIVE_TEAM_ID_KEY) */
const TEAMS_OPEN_KEY = "teamRotationsActiveTeamId";

const chars = computed(() => teamCharsOf(props.characterIds));
const openTeamId = ref<string | null>(null);
function readOpenTeam(): void {
  try {
    openTeamId.value = sessionStorage.getItem(TEAMS_OPEN_KEY);
  } catch {
    openTeamId.value = null;
  }
}
type SavedTeam = { id: string; characterIds: Array<string | null> };
const teamsStore = useTeamRotationsStore();
const savedTeamId = computed(() => {
  if (!chars.value) return null;
  if (props.teamId) return props.teamId;
  if (props.linksOnly) return null;
  return savedTeamIdFor(chars.value, openTeamId.value, (teamsStore.teams ?? []) as SavedTeam[]);
});
const links = computed(() =>
  chars.value ? teamPlusLinks(chars.value, { savedTeamId: savedTeamId.value, omit: props.omit, only: props.only, rotationTarget: props.rotationTarget ?? savedRotationOf(chars.value, savedTeamId.value, (teamsStore.teams ?? []) as SavedTeam[]), buffsFor: props.buffsFor }) : [],
);

/* ---- the Teams editor: is there anything to show (the bar measures) ---- */
const energy = props.linksOnly ? null : useEnergyNeeds();
const view = computed(() => (energy && chars.value ? energy.viewOf(chars.value, undefined, { teamId: savedTeamId.value }) : null));
const state = computed<"loading" | "ok" | "none">(() => {
  const s = view.value?.state;
  if (!s || s.status === "loading") return "loading";
  return s.status === "ok" ? "ok" : "none";
});
const shown = computed(() => state.value !== "none");
readOpenTeam();
watch(() => chars.value?.join("+") ?? "", readOpenTeam);
</script>

<style scoped>
.team-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}
.team-tools__link--rest {
  padding-inline: 0.5rem;
  font-weight: 500;
}
.team-tools__label {
  margin-right: 0.15rem;
  font-size: var(--plus-fs-small, 0.8125rem);
  font-weight: 600;
  color: oklch(var(--bc) / 0.75);
}
@media (max-width: 640px) {
  /* a finger presses these: 44px, and the label takes its own line so the chips wrap evenly */
  .team-tools__label {
    flex-basis: 100%;
  }
  .team-tools__link {
    min-height: var(--plus-tap, 44px);
  }
}
</style>
