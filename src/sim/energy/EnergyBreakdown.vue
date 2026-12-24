<template>
  <div v-if="check" class="en-ui en-bd" :data-test-energy-breakdown="characterId">
    <!-- headline: need, have, verdict -->
    <div v-if="!inline" class="en-bd__head">
      <div class="en-bd__fig">
        <span class="en-bd__fig-label">Needs</span>
        <span class="en-bd__fig-value">{{ check.need == null ? "—" : needText(check.need) }}</span>
      </div>
      <div class="en-bd__fig">
        <span class="en-bd__fig-label">{{ check.buildName ? `Has (${check.buildName})` : "Has" }}</span>
        <span class="en-bd__fig-value">{{ check.have == null ? "—" : haveText(check.have) }}</span>
      </div>
      <EnergyChip :check="check" class="en-bd__chip" />
    </div>
    <EnergyMeter v-if="check.need != null && check.status !== 'noGate'" :have="check.have" :need="check.need" :status="check.status" :need-word="needLabel(m)" />
    <p class="en-bd__lead">
      <template v-if="check.status === 'noGate'">{{ who }}'s Liberation costs no energy in this team's rotation, so there is no Energy Regen to reach.</template>
      <template v-else-if="m.setBy === 'kit'">
        {{ who }}'s kit turns Energy Regen into buffs, so wuwa_calc keeps it at <b>{{ needText(m.minEr) }}</b> or more.
        This team's rotation alone would ask {{ m.bar == null ? "nothing" : needText(m.bar) }}.
      </template>
      <template v-else>
        At <b>{{ needText(m.need) }}</b> Energy Regen every Liberation of {{ energyText(m.cost) }} energy in this team's rotation is ready on
        time.
      </template>
      <template v-if="check.status === 'short'"> {{ check.short.toFixed(1) }}% short: about {{ check.rolls }} Energy Regen roll{{ check.rolls === 1 ? "" : "s" }} ({{ erRollText }} each).</template>
      <template v-else-if="check.status === 'unknown'"> {{ who }} is not set up in the calculator (no weapon), so there is no build to compare.</template>
      <span v-else-if="spare" data-test-energy-breakdown-spare> {{ spare }}</span>
    </p>
    <!-- the member's own team buffs grow with Energy Regen past this need (Lily, Suisui, Shorekeeper): said here in full -->
    <p v-if="ceiling" class="en-bd__lead" data-test-energy-breakdown-ceiling>{{ ceiling.text }} The need above is what the Liberation costs, not what the buffs ask.</p>

    <!-- where the energy comes from -->
    <section v-if="breakdown" class="en-bd__section" aria-labelledby="en-bd-sources">
      <h3 id="en-bd-sources" class="en-bd__h">
        Where the {{ energyText(breakdown.spend) }} energy comes from <span class="en-bd__h-note">at {{ needText(breakdown.bar) }} Energy Regen</span>
      </h3>
      <div class="en-stack" role="img" :aria-label="stackLabel">
        <div
          v-for="(p, i) in breakdown.parts"
          :key="i"
          class="en-stack__seg"
          :class="fillOf(p)"
          :style="{ flexGrow: Math.max(p.paid, 0.0001), flexBasis: 0 }"
          :title="`${partLabel(p)}: ${energyText(p.paid)} energy (${pctOf(p)})`"></div>
      </div>
      <div class="en-bd__axis" aria-hidden="true">
        <span>0</span>
        <span>{{ energyText(breakdown.spend) }} energy = one Liberation</span>
      </div>
      <ul class="en-bd__legend">
        <li class="en-bd__item en-bd__item--head" aria-hidden="true" data-test-energy-breakdown-head>
          <span class="en-swatch en-swatch--blank"></span>
          <span>From</span>
          <span class="en-bd__item-value">Energy</span>
          <span class="en-bd__item-share">Share</span>
        </li>
        <li v-for="(p, i) in breakdown.parts" :key="i" class="en-bd__item">
          <span class="en-swatch" :class="fillOf(p)" aria-hidden="true"></span>
          <span class="en-bd__item-name">{{ partLabel(p) }}</span>
          <span class="en-bd__item-value">{{ energyText(p.paid) }}</span>
          <span class="en-bd__item-share">{{ pctOf(p) }}</span>
        </li>
      </ul>
      <p class="en-bd__note">{{ sourcesNote }}</p>
    </section>
    <p v-else-if="check.status !== 'noGate'" class="en-bd__note">Only the kit's own minimum asks for Energy Regen here, so there is no breakdown.</p>

    <!-- crit overcap from the same run -->
    <section v-if="m.overcap && m.overcap.share > 0.0005" class="en-bd__section" aria-labelledby="en-bd-crit" data-test-energy-overcap>
      <h3 id="en-bd-crit" class="en-bd__h">Crit Rate past 100%</h3>
      <p class="en-bd__text">
        <b>{{ Math.round(m.overcap.share * 100) }}%</b> of {{ who }}'s damage lands at 100% Crit Rate or more, where more Crit Rate does
        nothing<template v-if="m.overcap.top[0]">, mostly <i>{{ actionText(m.overcap.top[0].action) }}</i> ({{ pctText(m.overcap.top[0].critRate) }})</template>.
        <template v-if="m.overcap.rest != null"> The rest reads {{ pctText(m.overcap.rest) }}.</template>
      </p>
    </section>

    <!-- what it means for scores -->
    <p v-if="check.status === 'short'" class="en-bd__note">
      Until {{ who }} reaches the need, a score counts {{ check.short.toFixed(1) }}% lower, and the next Energy Regen roll is worth {{ rollWorthText }}.
    </p>

    <footer class="en-bd__foot">
      {{ gearText(m) }}, {{ m.spread }}. From this team's rotation in Riley31415's wuwa_calc, at your account.
    </footer>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one member's energy, explained: the need and what sets it (the loop's slowest charge, or the
// kit's floor), the ER the build has, a stacked bar of where the energy for one Liberation comes from (own hits, each
// ally's share, flat gains, ER buffs on their own hits) at the ER that pays it exactly, the crit overcap of the same
// run, and what being short costs a score. Used in the /energy cards and in the sheet the chips open.
import { computed } from "vue";
import EnergyChip from "./EnergyChip.vue";
import EnergyMeter from "./EnergyMeter.vue";
import { buffCeilingNote, erBuffCeiling } from "./buffCeiling";
import { checkOfOwn } from "./energyCheck";
import { actionText, energyText, gearText, haveText, nameOf, needLabel, needText, pctText, spareText } from "./energyFormat";
import { erRoll, erWeight, memberBreakdown, type BreakdownPart } from "./energyNeed";
import type { TeamView } from "./useEnergyNeeds";
import "./energy.css";

const props = withDefaults(defineProps<{ view: TeamView; characterId: string; /** inside a card row that already shows the numbers */ inline?: boolean }>(), { inline: false });

// a line of the team names its member as the team does; My roster's row names the form of a Rover the figures are of
const check = computed(() => checkOfOwn(props.view.checks, props.characterId) ?? props.view.checks?.find((c) => c.characterId === props.characterId) ?? null);
const m = computed(() => check.value!.member);
const who = computed(() => nameOf(props.characterId));
const ceiling = computed(() => (check.value ? buffCeilingNote(who.value, erBuffCeiling(props.characterId), check.value.need, check.value.have) : null));
const spare = computed(() => (check.value ? spareText({ margin: check.value.margin, setBy: m.value.setBy }, !!erBuffCeiling(props.characterId)) : ""));
const breakdown = computed(() => (check.value ? memberBreakdown(m.value) : null));
const hasBuffs = computed(() => breakdown.value?.parts.some((p) => p.kind === "buffs") ?? false);
const erRollText = computed(() => pctText(erRoll()));
const sourcesNote = computed(() => {
  const bar = breakdown.value ? needText(breakdown.value.bar) : "";
  const buffs = hasBuffs.value ? `; the striped part is what Energy Regen buffs during the fight added on ${who.value}'s own hits` : "";
  return `Own hits and each ally's share are energy before Energy Regen, scaled by the ${bar} that pays exactly${buffs}. This is the Liberation that asks the most.`;
});
const rollWorthText = computed(() => {
  const c = check.value;
  if (!c) return "";
  return `+${(erWeight(c.need, c.have) * 100).toFixed(1)}%`;
});

/** each member's colour slot, in the team's order (the same in all three breakdowns of a team) */
const slotOf = (rileyName: string): number => Math.max(0, props.view.checks?.findIndex((c) => c.member.name === rileyName) ?? 0);
const fillOf = (p: BreakdownPart): string => {
  if (p.kind === "flat") return "en-fill--flat";
  if (p.kind === "buffs") return "en-fill--buffs";
  return `en-fill--m${slotOf(p.who) % 3}`;
};
const partLabel = (p: BreakdownPart): string => {
  if (p.kind === "own") return `${who.value}'s own hits`;
  if (p.kind === "ally") return `${nameOf(props.view.checks?.find((c) => c.member.name === p.who)?.characterId ?? p.who)}'s hits (shared)`;
  if (p.kind === "flat") return "Flat gains (not raised by Energy Regen)";
  return "Energy Regen buffs on own hits";
};
const pctOf = (p: BreakdownPart): string => (breakdown.value && breakdown.value.spend > 0 ? `${Math.round((p.paid / breakdown.value.spend) * 100)}%` : "");
const stackLabel = computed(() =>
  breakdown.value ? `Energy for one Liberation: ${breakdown.value.parts.map((p) => `${partLabel(p)} ${energyText(p.paid)}`).join(", ")} of ${energyText(breakdown.value.spend)}` : "",
);
</script>

<style scoped>
.en-bd {
  display: grid;
  gap: 0.85rem;
  min-width: 0;
}
.en-bd__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.5rem 1.5rem;
}
.en-bd__fig {
  display: grid;
  gap: 0.1rem;
}
.en-bd__fig-label {
  font-size: var(--plus-fs-micro);
  font-weight: 600;
  color: var(--en-ink-3);
}
.en-bd__fig-value {
  font-size: 1.6rem;
  font-weight: 650;
  line-height: 1.1;
}
.en-bd__chip {
  margin-bottom: 0.2rem;
}
.en-bd__lead,
.en-bd__text {
  font-size: 0.875rem;
  line-height: 1.5;
}
.en-bd__section {
  display: grid;
  gap: 0.45rem;
}
.en-bd__h {
  font-size: 0.8rem;
  font-weight: 650;
}
.en-bd__h-note {
  font-weight: 400;
  color: var(--en-ink-3);
}
.en-bd__axis {
  display: flex;
  justify-content: space-between;
  font-size: var(--plus-fs-micro);
  color: var(--en-ink-3);
  margin-top: -0.15rem;
}
.en-bd__legend {
  display: grid;
  gap: 0.25rem;
  font-size: 0.8rem;
}
.en-bd__item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto 2.6rem;
  align-items: center;
  gap: 0.5rem;
}
.en-bd__item-name {
  min-width: 0;
}
.en-bd__item--head {
  font-size: var(--plus-fs-micro);
  font-weight: 600;
  color: var(--en-ink-3);
}
.en-bd__item--head .en-bd__item-share {
  color: inherit;
}
.en-swatch--blank {
  visibility: hidden;
}
.en-bd__item-value,
.en-bd__item-share {
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.en-bd__item-share {
  color: var(--en-ink-3);
}
.en-bd__note {
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--en-ink-2);
}
.en-bd__foot {
  font-size: var(--plus-fs-micro);
  line-height: 1.45;
  color: var(--en-ink-3);
  border-top: 1px solid oklch(var(--bc) / 0.1);
  padding-top: 0.6rem;
}
</style>
