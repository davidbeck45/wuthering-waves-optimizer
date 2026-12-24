<template>
  <article class="en-card" :class="{ 'en-card--folded': !unfolded }" :data-test-energy-team="view.name" :data-test-energy-team-id="view.id" :data-test-energy-team-state="stateKind">
    <!-- a team with nothing to fix is this one line until it is opened -->
    <component
      :is="view.checks ? 'button' : 'div'"
      :type="view.checks ? 'button' : undefined"
      class="en-card__head"
      :aria-expanded="view.checks ? unfolded : undefined"
      :aria-controls="view.checks ? `en-body-${uid}` : undefined"
      :data-test-energy-team-fold="view.checks ? '' : undefined"
      @click="view.checks && (chosen = !unfolded)">
      <TeamFaces class="en-card__faces" :ids="view.characterIds" :size="34" :dots="false" aria-hidden="true" />
      <span class="en-card__titles">
        <span class="en-card__title" role="heading" aria-level="3" :title="view.name">{{ teamTitle(view.name, view.characterIds) }}</span>
        <span v-if="view.energy" class="en-card__meta"><span class="plus-num">{{ intText(view.energy.total) }}</span> DPS in wuwa_calc on your echoes</span>
      </span>
      <span v-if="shortCount" class="plus-tag plus-tag--error en-card__badge" data-test-energy-team-short>{{ shortCount }} short</span>
      <span v-else-if="view.checks" class="plus-tag en-card__badge" :class="closeCount ? 'plus-tag--warn' : unset ? '' : 'plus-tag--ok'">{{ closeCount ? `${closeCount} close` : unset ? "not set up" : "all paid" }}</span>
      <svg v-if="view.checks" class="en-card__caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6l4 4 4-4" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </component>

    <!-- what a member wears that wuwa_calc has no build for: the figure and the needs above counted the nearest -->
    <p v-for="l in offLines" :key="l.appKey" class="en-card__off" :data-test-energy-off="l.appKey">{{ l.text }}</p>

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
      <p v-if="heldBack" class="en-card__why" data-test-energy-holds-back>{{ heldBack }}</p>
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
          <!-- a bar where there is a gap to see: a member with enough says so in figures -->
          <EnergyMeter v-if="!isFine(c)" class="en-row__meter" :have="c.have" :need="c.need" :status="c.status" :need-word="needLabel(c.member)" :max="scaleTop" />
          <EnergyChip :check="c" class="en-row__chip" />
          <svg class="en-row__caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6l4 4 4-4" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <!-- short or close: the way to fix it, one member re-geared for this team, the teammates keeping theirs -->
        <RouterLink
          v-if="c.status === 'short' || c.status === 'tight'"
          :to="buildTeamLinkOf(view.characterIds, { savedTeamId, only: c.characterId })"
          class="plus-btn en-member__regear"
          :data-test-energy-regear="c.characterId"
          >Re-gear {{ nameOf(c.characterId) }}</RouterLink
        >
        <!-- a kit whose own team buffs grow with Energy Regen past the need: "ok" on the Liberation is not the whole story -->
        <p v-if="ceilings.get(c.characterId)?.below" class="en-member__ceiling" :data-test-energy-buff-ceiling="c.characterId">{{ ceilings.get(c.characterId)!.text }}</p>
        <div v-if="open === c.characterId" :id="`en-bd-${uid}-${c.characterId}`" class="en-member__detail">
          <EnergyBreakdown :view="view" :character-id="c.characterId" inline />
        </div>
      </div>
      <div class="en-card__foot">
        <!-- the same team on the other team tools (src/sim/teamLinks/): this page left out -->
        <TeamPlusLinks :character-ids="view.characterIds" :team-id="savedTeamId" omit="energy" links-only class="en-card__tools" />
        <ExplainButton :request="() => explainEnergyTeam(view)" :what="`the Energy Regen needs of ${view.name}`" :test-id="`energy:${view.name}`" size="xs" label="Explain these needs" />
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one team on /energy: three members, each with a chip saying how their build's ER stands against the need
// of the team's wuwa_calc loop, and a meter where it is short or close; a member opens into the full breakdown. A team
// with nothing to fix is one line until it is opened (seven teams were 12.9 phone screens: batch 31). Loading, failed and
// not-measured states say why and what to do.
import { computed, ref } from "vue";
import { teamTitle } from "../display/teamName";
import { TRY_AGAIN } from "../display/terms";
import TeamFaces from "../ui/TeamFaces.vue";
import { characterPortraitUrl } from "../../characters/characters";
import { rankingsMineHash } from "../account/accountState";
import EnergyBreakdown from "./EnergyBreakdown.vue";
import EnergyChip from "./EnergyChip.vue";
import EnergyMeter from "./EnergyMeter.vue";
import ExplainButton from "../ai/explain/ExplainButton.vue";
import { explainEnergyTeam } from "../ai/explain/explainPayloads";
import { buildTeamLinkOf } from "../teamLinks/teamLinks";
import TeamPlusLinks from "../teamLinks/TeamPlusLinks.vue";
import { buffCeilingNote, erBuffCeiling, type BuffCeilingNote } from "./buffCeiling";
import { gearText, holdsBackText, intText, measureNote, meterTop, nameOf, needLabel } from "./energyFormat";
import { wornOffLines } from "../engine/wornWords";
import type { TeamView } from "./useEnergyNeeds";
import "./energy.css";

const props = defineProps<{ view: TeamView; /** opened by a link to this team */ expanded?: boolean; /** no team could be measured: the page says so once */ pageFailed?: boolean }>();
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
/** one scale for the card's meters, so the three bars can be compared */
const scaleTop = computed(() => meterTop((props.view.checks ?? []).filter((c) => c.status !== "noGate").flatMap((c) => [c.have, c.need])));
const isFine = (c: { status: string }): boolean => c.status === "ok" || c.status === "noGate";
const closeCount = computed(() => props.view.checks?.filter((c) => c.status === "tight").length ?? 0);
const unset = computed(() => props.view.checks?.some((c) => c.status === "unknown") ?? false);
const heldBack = computed(() => holdsBackText(props.view.checks ?? []));
/** open while there is something to fix; the player's own press wins */
const chosen = ref<boolean | null>(null);
const unfolded = computed(() => chosen.value ?? (props.expanded || !(props.view.checks ?? []).every(isFine)));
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
.en-card__head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.75rem 1rem;
  text-align: left;
  color: inherit;
}
button.en-card__head {
  cursor: pointer;
}
button.en-card__head:hover {
  background: oklch(var(--bc) / 0.04);
}
button.en-card__head:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: -2px;
  border-radius: var(--plus-r-card);
}
.en-card__faces {
  flex: none;
}
.en-card__titles {
  display: grid;
  gap: 0.1rem;
  min-width: 0;
  flex: 1 1 auto;
}
.en-card__title {
  font-size: var(--plus-fs-body);
  font-weight: 650;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.en-card__meta {
  font-size: var(--plus-fs-small);
  line-height: 1.4;
  color: var(--en-ink-2);
}
.en-card__off {
  margin: 0;
  padding: 0 1rem 0.7rem;
  font-size: var(--plus-fs-small);
  line-height: 1.4;
  color: var(--en-ink-2);
  overflow-wrap: anywhere;
}
.en-card__badge {
  flex: none;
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
.en-card__why {
  padding: 0.7rem 1rem 0.3rem;
  font-size: var(--plus-fs-small);
  font-weight: 600;
  line-height: 1.45;
}
.en-card__body {
  border-top: 1px solid oklch(var(--bc) / 0.08);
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
  flex: 1 1 18rem;
  min-width: 0;
}
.en-card__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end; /* on the links' last line: centred, it floated between two rows of them */
  gap: 0.4rem 0.75rem;
  justify-content: flex-end;
  padding: 0.5rem 1rem 0.6rem;
  border-top: 1px solid oklch(var(--bc) / 0.06);
}
.en-card__foot > :last-child {
  min-height: 2.25rem;
}
.en-member + .en-member {
  border-top: 1px solid oklch(var(--bc) / 0.06);
}
/* face · name · chip · caret on the first line, the meter under the name */
.en-row {
  display: grid;
  grid-template-columns: 2.25rem minmax(0, 1fr) auto 1rem;
  grid-template-areas: "face who chip caret" "face meter meter .";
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
/* enough Energy Regen: one line, the figures without a bar */
.en-row--fine {
  grid-template-areas: "face who chip caret";
}
.en-row__face { grid-area: face; }
.en-row__who { grid-area: who; }
.en-row__chip { grid-area: chip; }
.en-row__meter { grid-area: meter; }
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
.en-row__gear {
  font-size: var(--plus-fs-micro);
  color: var(--en-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.en-row__meter {
  min-width: 0;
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
:deep(.en-meter__need-label) {
  background: transparent;
}
@media (max-width: 767px) {
  /* four cards of seven links are a screen of buttons: the fight timeline is a tab of the cue card, the other two are
     in the menu */
  .en-card__tools :deep(.team-tools__link--rest) {
    display: none;
  }
  .en-card__head {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: "faces badge caret" "titles titles titles";
    gap: 0.5rem 0.6rem;
    padding: 0.7rem 0.85rem;
  }
  .en-card__faces { grid-area: faces; }
  .en-card__titles { grid-area: titles; }
  .en-card__badge { grid-area: badge; justify-self: end; }
  .en-card__caret { grid-area: caret; }
  /* face · name · chip on the first line, the meter across the card under them */
  .en-row {
    grid-template-columns: 2.25rem minmax(0, 1fr) 1rem;
    grid-template-areas: "face who caret" "chip chip chip" "meter meter meter";
    row-gap: 0.55rem;
    column-gap: 0.65rem;
  }
  .en-row__chip { justify-self: start; }
  .en-row--fine {
    grid-template-areas: "face who caret" "face chip chip";
    row-gap: 0.25rem;
    padding-block: 0.5rem;
  }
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
