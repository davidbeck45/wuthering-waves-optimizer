<template>
  <StatTile
    v-if="variant === 'tile'"
    label="Energy check"
    to="/energy"
    :value="figure"
    :unit="figureUnit"
    :sub="detail"
    :tone="state === 'short' ? 'error' : undefined"
    :title="title"
    :data-test-energy-summary-tile="state" />
  <RouterLink v-else to="/energy" class="en-ui en-sum" :data-test-energy-summary-tile="state" :title="title">
    <span v-if="state === 'loading'" class="plus-spin" aria-hidden="true"></span>
    <EnergyStatusIcon v-else :status="icon" class="en-sum__icon" :class="`en-sum__icon--${icon}`" />
    <span class="en-sum__words">{{ headline }}</span>
    <span class="plus-link en-sum__go">Energy check</span>
  </RouterLink>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the energy check in one line for an account page: "3 resonators short on Energy Regen",
// linking to /energy. `tile` is a StatTile on /account, `inline` one line on /my-rankings: icon,
// sentence, link. Self-contained: activates the shared check (useEnergyNeeds) while mounted.
import { computed, onBeforeUnmount, onMounted } from "vue";
import StatTile from "../ui/StatTile.vue";
import EnergyStatusIcon from "./EnergyStatusIcon.vue";
import { nameOf, NO_BUILD_TEXT, unmeasuredDetail } from "./energyFormat";
import { useEnergyNeeds } from "./useEnergyNeeds";
import "./energy.css";

withDefaults(defineProps<{ variant?: "tile" | "inline" }>(), { variant: "tile" });

const energy = useEnergyNeeds();
onMounted(() => energy.activate());
onBeforeUnmount(() => energy.release());

const s = computed(() => energy.summary.value);
const state = computed<"loading" | "none" | "unbuilt" | "short" | "overcap" | "ok">(() => {
  const teams = energy.savedTeams.value;
  if (!teams.length) return "none";
  if (energy.busy.value && !s.value.measured) return "loading";
  if (!s.value.measured) return "none";
  if (s.value.shortCharacters.length) return "short";
  if (s.value.overcapCharacters.length) return "overcap";
  if (s.value.members && !s.value.built) return "unbuilt"; // teams measured, no build to compare: no all-clear
  return "ok";
});
const icon = computed(() => (state.value === "short" ? "short" : state.value === "overcap" ? "tight" : state.value === "ok" ? "ok" : "muted"));
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const SHORT_WORDS = (n: number): string => `${n === 1 ? "resonator" : "resonators"} short on Energy Regen`;
const headline = computed(() => {
  const v = s.value;
  if (state.value === "loading") return "Checking your teams…";
  if (state.value === "none") return energy.savedTeams.value.length ? "Not measured" : "No saved team";
  if (state.value === "unbuilt") return NO_BUILD_TEXT.charAt(0).toUpperCase() + NO_BUILD_TEXT.slice(1);
  const short = v.shortCharacters.length;
  if (short) return `${short} ${SHORT_WORDS(short)}`;
  return "Nobody short on Energy Regen";
});
/** the tile shows the count as its figure and the words beside it */
const figure = computed(() => (state.value === "short" ? s.value.shortCharacters.length : headline.value));
const figureUnit = computed(() => (state.value === "short" ? SHORT_WORDS(s.value.shortCharacters.length) : undefined));
const detail = computed(() => {
  const v = s.value;
  if (state.value === "loading") return "wuwa_calc plays each of your saved teams.";
  if (state.value === "none") return energy.savedTeams.value.length ? unmeasuredDetail(energy.savedTeams.value.map((t) => t.state)) : "Save a team to see how much Energy Regen it needs.";
  if (state.value === "unbuilt") return "Give your resonators a weapon and echoes to compare them with what the team needs.";
  const bits: string[] = [];
  if (v.shortCharacters.length) bits.push(`${v.shortCharacters.map(nameOf).join(", ")}.`);
  if (v.overcapCharacters.length) bits.push(`Crit Rate past 100%: ${v.overcapCharacters.map(nameOf).join(", ")}.`);
  if (!bits.length) bits.push(`${plural(v.measured, "team", "teams")} checked${v.tight ? `, ${v.tight} close` : ""}.`);
  return bits.join(" ");
});
const title = computed(() => `Energy Regen each member of your saved teams needs, against their build. ${detail.value}`);
</script>

<style scoped>
.en-sum {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.15rem 0.45rem;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}
.en-sum:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.en-sum__words {
  min-width: 0;
}
.en-sum__icon {
  width: 1rem;
  height: 1rem;
  flex: none;
}
.en-sum__icon--short {
  color: oklch(var(--er));
}
.en-sum__icon--tight {
  color: oklch(var(--wa));
}
.en-sum__icon--ok {
  color: oklch(var(--su));
}
@media (pointer: coarse) {
  .en-sum {
    min-height: var(--plus-tap);
  }
}
</style>
