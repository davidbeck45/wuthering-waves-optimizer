<template>
  <section class="mr-next" :aria-label="`What to do next for ${name}`" :data-test-my-rankings-next="rank.id">
    <h3 class="mr-next__title">What to do next</h3>
    <ul class="mr-next__list">
      <li v-for="s in steps" :key="s.label">
        <RouterLink :to="s.to" class="mr-next__link" v-bind="s.attrs">
          <span class="mr-next__words">
            <span class="mr-next__label">{{ s.label }}</span>
            <span class="mr-next__text">{{ s.text }}</span>
          </span>
          <span v-if="s.gain != null" class="mr-next__gain plus-num" :class="gainClass(s.gain)">{{ fmtSignedPct(s.gain) }}</span>
          <svg class="mr-next__go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the first thing in an opened /my-rankings row: what a player can do about this resonator, the
// larger gain first, each step a link to the page that does it (batch 31).
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";
import { fmtInt, fmtPct, fmtSignedPct } from "../display/format";
import { characterShortName } from "../display/names";
import type { BuildScore } from "../account/buildScore";
import { regearTarget, upgradeOf, type Upgrade } from "./rows";
import type { CharacterRank, TeamRank } from "./rankRoster";
import { gainClass } from "./format";

const props = defineProps<{
  rank: CharacterRank;
  /** every ranked team, best first or not: the re-gear opens on this resonator's strongest */
  teams: TeamRank[];
  grade: BuildScore | null;
  /** their page in the kit briefs, when wuwa_calc has one */
  kitPath: string | null;
}>();
const name = computed(() => characterShortName(props.rank.id) || props.rank.name);

interface Step {
  label: string;
  text: string;
  to: RouteLocationRaw;
  gain?: number;
  attrs?: Record<string, unknown>;
}
const steps = computed<Step[]>(() => {
  const out: Step[] = [];
  const u = upgradeOf(props.rank);
  const weapons = { path: "/weapons", query: { focus: props.rank.id } };
  const now = props.rank.best?.avgDamage;
  const upgrade = (x: Upgrade): Step => ({
    label: x.kind === "sequence" ? `Unlock ${x.label}` : "Weapon to R5",
    text: `Own damage ${fmtInt(now)} to ${fmtInt(x.avgDamage)}`,
    gain: x.gain,
    to: x.kind === "sequence" && props.kitPath ? props.kitPath : weapons,
  });
  if (u.best) out.push(upgrade(u.best));
  if (u.other) out.push(upgrade(u.other));
  const target = regearTarget(props.rank.id, props.teams);
  const g = props.grade;
  const mates = target.mates.map((id) => characterShortName(id) || id).join(" and ");
  out.push({
    label: "Re-gear from your echoes",
    text: [g ? `Build now ${g.grade}, ${fmtPct(g.percent / 100, 0)}` : "No echoes worn yet", mates ? `in the team with ${mates}` : ""].filter(Boolean).join(", "),
    to: { path: "/build-team", query: target.query },
    attrs: { "data-test-my-rankings-regear": props.rank.id },
  });
  return out;
});
</script>

<style scoped>
.mr-next__title {
  margin-bottom: 0.4rem;
  font-size: var(--plus-fs-small);
  font-weight: 650;
}
.mr-next__list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 0.5rem;
}
.mr-next__link {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 3.25rem;
  padding: 0.5rem 0.75rem;
  color: oklch(var(--bc));
  border-radius: var(--plus-r-control);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.08);
  transition: box-shadow 0.15s ease;
}
.mr-next__link:hover {
  color: oklch(var(--bc));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.28);
}
.mr-next__link:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.mr-next__words {
  display: grid;
  flex: 1 1 0;
  min-width: 0;
}
.mr-next__label {
  font-size: var(--plus-fs-small);
  font-weight: 650;
}
.mr-next__text {
  font-size: var(--plus-fs-micro);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.7);
}
.mr-next__gain {
  font-size: var(--plus-fs-body);
  font-weight: 700;
}
.mr-next__go {
  flex: none;
  width: 1rem;
  height: 1rem;
  color: oklch(var(--bc) / 0.6);
}
</style>
