<template>
  <article class="en-card" :class="{ 'en-card--folded': !unfolded, 'en-card--alone': alone }" :data-test-energy-team="view.name" :data-test-energy-team-id="view.id" :data-test-energy-team-state="stateKind">
    <!-- one line until it is opened; the team that stands alone has the bar above it for a head -->
    <TeamRow
      v-if="!alone"
      class="en-card__head"
      :chars="view.characterIds"
      :main="mainId"
      :title="teamTitle(view.name, view.characterIds)"
      :full-name="view.name"
      :dps="view.energy?.total"
      :press="!!view.checks"
      :heading="3"
      :title-attrs="{ class: 'en-card__title' }"
      :aria-expanded="view.checks ? unfolded : undefined"
      :aria-controls="view.checks ? `en-body-${uid}` : undefined"
      :data-test-energy-team-fold="view.checks ? '' : undefined"
      @click="view.checks && (chosen = !unfolded)">
      <template v-if="verdict" #meta><span class="plus-tag" :class="verdict.tone" v-bind="shortCount ? { 'data-test-energy-team-short': '' } : {}" data-test-energy-verdict>{{ verdict.text }}</span></template>
      <template #end><svg v-if="view.checks" class="en-card__caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6l4 4 4-4" stroke-linecap="round" stroke-linejoin="round" /></svg></template>
    </TeamRow>

    <!-- what a member wears that wuwa_calc has no build for: the figure and the needs counted the nearest (the bar says it for a team alone) -->
    <template v-if="!alone && (unfolded || !view.checks)">
      <p v-for="l in offLines" :key="l.appKey" class="en-card__off" :data-test-energy-off="l.appKey">{{ l.text }}</p>
    </template>

    <!-- being checked (or the builds' Energy Regen still being read) -->
    <div v-if="stateKind === 'loading'" class="en-card__body" aria-busy="true">
      <p class="en-card__note"><span class="plus-spin" aria-hidden="true"></span> Checking this team…</p>
    </div>

    <!-- could not be worked out: the page's own notice speaks for all of them when no team could -->
    <div v-else-if="stateKind === 'error'" class="en-card__body en-card__empty" data-test-energy-team-error>
      <p>Not measured.<template v-if="!pageFailed"> Until it is, substat scores count Energy Regen as worth nothing.</template></p>
      <button v-if="!pageFailed" type="button" class="plus-btn" data-test-energy-retry @click="$emit('retry')">{{ TRY_AGAIN }}</button>
    </div>

    <!-- not one of wuwa_calc's compositions, unreleased member, no build at this state -->
    <div v-else-if="stateKind === 'notMeasured'" class="en-card__body en-card__empty" data-test-energy-team-not-measured>
      <p><b>Not measured:</b> {{ measureNote(view.state).replace(/^Not measured: /, "") }}.</p>
      <p v-if="(view.state as { reason?: string } | null)?.reason !== 'error'" class="en-card__note">
        The need is read from wuwa_calc's rotation for the three, and there is none for this team.
        <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash(view.characterIds) }" class="plus-link">Look for these three on Team rankings</RouterLink>.
      </p>
    </div>

    <!-- measured -->
    <div v-else-if="view.checks && unfolded" :id="`en-body-${uid}`" class="en-card__body">
      <div v-for="c in view.checks" :key="c.characterId" class="en-member" :class="{ 'en-member--open': open === c.characterId }">
        <button
          type="button"
          class="en-row"
          :class="{ 'en-row--fine': isFine(c) }"
          :aria-expanded="open === c.characterId"
          :aria-controls="`en-bd-${uid}-${c.characterId}`"
          :data-test-energy-member="c.characterId"
          @click="open = open === c.characterId ? null : c.characterId">
          <img class="en-row__face" :src="characterPortraitUrl(c.characterId)" alt="" loading="lazy" />
          <span class="en-row__who">
            <span class="en-row__name">{{ nameOf(c.characterId) }}<span v-if="c.member.mainDps" class="plus-tag">Main DPS</span></span>
            <span v-if="!isFine(c)" class="en-row__gear">{{ gearText(c.member) }}</span>
          </span>
          <EnergyChip :check="c" class="en-row__chip" />
          <svg class="en-row__caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6l4 4 4-4" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <!-- a pinned or named build keeps its own sequence and weapon: why this team did not move with the calculator -->
        <p v-if="otherBuildText(c)" class="en-member__ceiling" :data-test-energy-other-build="c.characterId">{{ otherBuildText(c) }}</p>
        <!-- short or close: the way to fix it, one member re-geared for this team, the teammates keeping theirs -->
        <RouterLink
          v-if="c.status === 'short' || c.status === 'tight'"
          :to="regearLinkOf(view.characterIds, savedTeamId, c)"
          class="plus-btn en-member__regear"
          :data-test-energy-regear="c.characterId"
          >{{ bare.has(c.characterId) ? "Gear" : "Re-gear" }} {{ nameOf(c.characterId) }}</RouterLink
        >
        <!-- a kit whose own team buffs grow with Energy Regen past the need: "ok" on the Liberation is not the whole story -->
        <p v-if="ceilings.get(c.characterId)?.below" class="en-member__ceiling" :data-test-energy-buff-ceiling="c.characterId">{{ ceilings.get(c.characterId)!.text }}</p>
        <div v-if="open === c.characterId" :id="`en-bd-${uid}-${c.characterId}`" class="en-member__detail">
          <EnergyBreakdown :view="view" :character-id="c.characterId" inline />
        </div>
      </div>
      <div class="en-card__foot">
        <!-- the same team's other two places; alone, the bar above has them all -->
        <TeamPlusLinks v-if="!alone" :character-ids="view.characterIds" :team-id="savedTeamId" :omit="OTHERS" links-only class="en-card__tools" />
        <ExplainButton :request="() => explainEnergyTeam(view)" :what="`the Energy Regen needs of ${view.name}`" :test-id="`energy:${view.name}`" size="xs" label="Explain these needs" />
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one team on /energy: three members, each with a chip saying how their build's ER stands against the need
// of the team's wuwa_calc loop; a member opens into the full breakdown, with the bar. A team is one line that names who is
// short until it is opened: the page opens the first alone (eight teams were 9 phone screens: batches 31 and 36). `alone`:
// the page shows this team only. Loading, failed and not-measured states say why and what to do.
import { computed, ref } from "vue";
import { teamTitle } from "../display/teamName";
import { TRY_AGAIN } from "../display/terms";
import TeamRow from "../teamLinks/TeamRow.vue";
import { characterPortraitUrl } from "../../characters/characters";
import { rankingsMineHash } from "../account/accountState";
import EnergyBreakdown from "./EnergyBreakdown.vue";
import EnergyChip from "./EnergyChip.vue";
import ExplainButton from "../ai/explain/ExplainButton.vue";
import { explainEnergyTeam } from "../ai/explain/explainPayloads";
import { regearLinkOf, type TeamLinkId } from "../teamLinks/teamLinks";
import { memberIdOf } from "./energyCheck";
import TeamPlusLinks from "../teamLinks/TeamPlusLinks.vue";
import { buffCeilingNote, erBuffCeiling, type BuffCeilingNote } from "./buffCeiling";
import { gearText, measureNote, nameOf, otherBuildText, verdictOf } from "./energyFormat";
import { wornOffLines } from "../engine/wornWords";
import type { TeamView } from "./useEnergyNeeds";
import "./energy.css";

const props = defineProps<{ view: TeamView; /** open at first, when there is something to fix */ expanded?: boolean; /** the only team on the page: open, without its line */ alone?: boolean; /** no team could be measured: the page says so once */ pageFailed?: boolean }>();
defineEmits<{ retry: [] }>();

const uid = Math.random().toString(36).slice(2, 8);
const open = ref<string | null>(null);
const stateKind = computed(() => {
  const s = props.view.state;
  if (!s || s.status === "loading" || (s.status === "ok" && !props.view.checks)) return "loading";
  return s.status;
});
/** a team the player saved opens Build my team on itself; any other on its three */
const savedTeamId = computed(() => (props.view.source === "saved" ? props.view.id : null));
const offLines = computed(() => wornOffLines(props.view.energy?.members));
/** who wears no echo: nothing to re-gear yet, as My account words it (account/ownUpgrades.ts) */
const bare = computed(() => new Set((props.view.energy?.members ?? []).filter((m) => m.off?.some((o) => o.what === "echoes")).map((m) => memberIdOf(m, props.view.characterIds))));
const OTHERS: TeamLinkId[] = ["energy", "rankings", "timeline", "buffs", "endgame"];
const mainId = computed(() => {
  const m = props.view.energy?.members.find((x) => x.mainDps);
  return m ? memberIdOf(m, props.view.characterIds) : null;
});
const isFine = (c: { status: string }): boolean => c.status === "ok" || c.status === "noGate";
const verdict = computed(() => (props.view.checks ? verdictOf(props.view.checks) : null));
/** the player's own press wins */
const chosen = ref<boolean | null>(null);
const unfolded = computed(() => props.alone || (chosen.value ?? (!!props.expanded && !(props.view.checks ?? []).every(isFine))));
const shortCount = computed(() => props.view.checks?.filter((c) => c.status === "short").length ?? 0);
/** per member: what their own team buffs still gain from Energy Regen above the need (Lily, Suisui, Shorekeeper) */
const ceilings = computed(
  () => new Map<string, BuffCeilingNote | null>((props.view.checks ?? []).map((c) => [c.characterId, buffCeilingNote(nameOf(c.characterId), erBuffCeiling(c.characterId), c.need, c.have)])),
);
</script>

<style scoped>
.en-card {
  min-width: 0;
  border-radius: var(--plus-r-card);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
  overflow: hidden;
}
.en-card__head.team-row {
  padding: 0.75rem 1rem;
  background: none;
  box-shadow: none;
}
button.en-card__head.team-row:hover {
  background: oklch(var(--bc) / 0.04);
}
button.en-card__head.team-row:focus-visible {
  outline-offset: -2px;
}
.en-card__off {
  margin: 0;
  padding: 0 1rem 0.7rem;
  font-size: var(--plus-fs-small);
  line-height: 1.4;
  color: var(--en-ink-2);
  overflow-wrap: anywhere;
}
.en-card__caret {
  flex: none;
  width: 1rem;
  height: 1rem;
  color: var(--en-ink-3);
  transform: rotate(180deg);
  transition: transform 0.15s;
}
.en-card--folded .en-card__caret {
  transform: none;
}
.en-card__body {
  border-top: 1px solid oklch(var(--bc) / 0.08);
}
.en-card--alone .en-card__body {
  border-top: 0;
}
.en-card__empty {
  display: grid;
  gap: 0.6rem;
  justify-items: start;
  padding: 0.85rem 1rem 1rem;
  font-size: 0.85rem;
}
.en-card__note {
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--en-ink-2);
  padding: 0.6rem 1rem 0.8rem;
}
.en-card__empty .en-card__note {
  padding: 0;
}
.en-member__regear {
  margin: 0 1rem 0.75rem 4rem;
}
.en-card__tools {
  flex: 1 1 auto;
  min-width: 0;
}
.en-card__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.75rem;
  justify-content: flex-end;
  padding: 0.5rem 1rem 0.6rem;
  border-top: 1px solid oklch(var(--bc) / 0.06);
}
.en-card__tools :deep(.team-tools__label) {
  display: none;
}
.en-card__foot > :last-child {
  min-height: 2.25rem;
}
.en-member + .en-member {
  border-top: 1px solid oklch(var(--bc) / 0.06);
}
/* face · name · chip · caret */
.en-row {
  display: grid;
  grid-template-columns: 2.25rem minmax(0, 1fr) auto 1rem;
  grid-template-areas: "face who chip caret";
  align-items: center;
  column-gap: 0.75rem;
  row-gap: 0.45rem;
  width: 100%;
  padding: 0.65rem 1rem;
  text-align: left;
  color: inherit;
}
button.en-row {
  cursor: pointer;
}
button.en-row:hover {
  background: oklch(var(--bc) / 0.04);
}
button.en-row:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: -2px;
}
.en-row__face { grid-area: face; }
.en-row__who { grid-area: who; }
.en-row__chip { grid-area: chip; }
.en-row__caret { grid-area: caret; }
.en-row__face {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 9999px;
  object-fit: cover;
  background: oklch(var(--b3));
}
.en-row__who {
  display: grid;
  min-width: 0;
}
.en-row__name {
  font-weight: 600;
  font-size: 0.9rem;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
/* whole on a phone too: the end of the line is what says the weapon is a stand-in */
.en-row__gear {
  font-size: var(--plus-fs-micro);
  line-height: 1.4;
  color: var(--en-ink-2);
  overflow-wrap: anywhere;
}
.en-row__caret {
  width: 1rem;
  height: 1rem;
  color: var(--en-ink-3);
  transition: transform 0.15s;
}
.en-member--open .en-row__caret {
  transform: rotate(180deg);
}
.en-member__detail {
  padding: 0.25rem 1rem 1rem 4rem;
  background: oklch(var(--bc) / 0.025);
}
/* under the row, in line with the name: the page's secondary ink, which holds AA on every theme */
.en-member__ceiling {
  margin: 0;
  padding: 0 1rem 0.7rem 4rem;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--en-ink-2);
  overflow-wrap: anywhere;
}
@media (max-width: 767px) {
  .en-card__head.team-row {
    padding: 0.7rem 0.85rem;
  }
  /* face · name on the first line, the chip under the name */
  .en-row {
    grid-template-columns: 2.25rem minmax(0, 1fr) 1rem;
    grid-template-areas: "face who caret" "face chip chip";
    row-gap: 0.25rem;
    column-gap: 0.65rem;
    padding-block: 0.5rem;
  }
  .en-row__chip { justify-self: start; }
  .en-member__detail {
    padding: 0.25rem 1rem 1rem;
  }
  .en-member__ceiling {
    padding: 0 1rem 0.7rem;
  }
  .en-member__regear {
    margin: 0 1rem 0.75rem;
  }
}
</style>
