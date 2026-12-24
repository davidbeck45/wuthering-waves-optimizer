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
  <!-- not one of wuwa_calc's compositions: nothing to show, every link would open a refusal (kept in the DOM, hidden,
  so a test can tell "settled, none" from "still measuring") -->
  <section v-else-if="chars && !linksOnly" lang="en" v-show="shown" class="team-plus plus-card plus-surface" data-test-team-plus-links :data-state="state">
    <p v-if="state === 'loading'" class="plus-section-sub flex items-center gap-2">
      <span class="plus-spin" aria-hidden="true"></span> Playing this team in wuwa_calc at your account…
    </p>
    <p v-else class="text-sm leading-snug">
      <b class="tabular-nums" data-test-team-plus-dps>{{ intText(dps) }} DPS</b> in Riley31415's wuwa_calc at your account.
      <span class="opacity-70">The DPS at the top is this app's calculator over your action list.</span>
    </p>
    <p v-if="state === 'ok' && unsetText" class="text-xs opacity-70 leading-snug" data-test-team-plus-unset>{{ unsetText }}</p>
    <div class="flex flex-wrap gap-1.5">
      <RouterLink
        v-for="l in links"
        :key="l.id"
        :to="l.to"
        class="plus-btn team-plus__link"
        :class="{ 'plus-btn--ghost team-tools__link--rest': !TEAM_LINKS_FIRST.includes(l.id) }"
        :title="l.title"
        :aria-label="`${l.label}: ${l.title}`"
        :data-test-team-plus-link="l.id"
      >
        {{ l.label }}
      </RouterLink>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one team's plus tools (batch 21, seam S5), in two forms:
//
// - In Ryan's Teams editor (mounted with one line in TeamRotationTeamEditor.vue): the saved team as the plus pages see
//   it (night audit "fight", F11 / F12): its wuwa_calc DPS at the account, labelled as that engine's (the editor's own
//   DPS is the app's calculator over the action list), and the links. Shown only once wuwa_calc has run the
//   composition: a team that is not one of its compositions shows nothing, since every link would open a refusal. It
//   reads the energy check's measurement (useEnergyNeeds: kept per account and engine commit in localStorage, so a team
//   /energy has seen paints at once; otherwise one run on the existing solver worker) and does not activate the whole
//   check. The editor passes no team id (Ryan's line stays as it is): the open team's id is read from the page's
//   sessionStorage key and used only while it still names these three.
// - `links-only` (a plus page's team-tools strip: /rotation, /build-team, /energy's cards): the links alone, the page's
//   own link left out with `omit`. The page has already run the team, so nothing is measured.
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { intText } from "../energy/energyFormat";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import type { RotationTarget } from "../rotation/hash";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { notSetUpText, savedRotationOf, savedTeamIdFor, TEAM_LINKS_FIRST, teamCharsOf, teamPlusLinks, type TeamLinkId } from "./teamLinks";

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

/* ---- the Teams editor's measurement (not in links-only) ---- */
const energy = props.linksOnly ? null : useEnergyNeeds();
const view = computed(() => (energy && chars.value ? energy.viewOf(chars.value, undefined, { teamId: savedTeamId.value }) : null));
const state = computed<"loading" | "ok" | "none">(() => {
  const s = view.value?.state;
  if (!s || s.status === "loading") return "loading";
  return s.status === "ok" ? "ok" : "none";
});
const shown = computed(() => state.value !== "none");
const dps = computed(() => view.value?.energy?.total ?? null);
/** members run without the account's build (as /rotation says it), so "at your account" is not read as theirs */
const unsetText = computed(() => notSetUpText(view.value?.energy?.members ?? []));

let timer: ReturnType<typeof setTimeout> | null = null;
function measureSoon(): void {
  if (!energy) return;
  if (timer) clearTimeout(timer);
  // the account key moves on every build edit in the calculator: settle first
  timer = setTimeout(() => {
    timer = null;
    if (chars.value) void energy.measure(chars.value, { teamId: savedTeamId.value });
  }, 400);
}
onMounted(() => {
  readOpenTeam();
  if (energy && chars.value) void energy.measure(chars.value, { teamId: savedTeamId.value });
});
watch(() => chars.value?.join("+") ?? "", readOpenTeam);
if (energy) watch(() => `${chars.value?.join("+") ?? ""}|${savedTeamId.value ?? ""}|${energy.accountKey.value}`, measureSoon);
</script>

<style scoped>
.team-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}
.team-plus {
  display: grid;
  gap: 0.6rem;
  padding: 0.75rem 0.9rem;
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
  .team-tools__link,
  .team-plus__link {
    min-height: var(--plus-tap, 44px);
  }
}
</style>
