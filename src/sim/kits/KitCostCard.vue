<template>
  <details class="kit-card kit-cost" :open="open" :data-test-kit-cost="c.cost">
    <summary class="kit-cost__head">
      <h3 class="kit-cost__label">{{ c.label }}<span v-if="nearest" class="kit-chip kit-chip--own ml-2">nearest to yours</span></h3>
      <span v-if="c.teams[0]" class="kit-cost__best" :data-test-kit-cost-best="c.cost">{{ bestLabel }} · <b>{{ dpsText(c.teams[0].dps) }}</b> team DPS</span>
      <span v-else class="kit-cost__best">No team this app can field</span>
      <svg v-if="c.teams[0]" class="kit-cost__bar" aria-hidden="true" focusable="false" width="100%" height="100%" :data-test-kit-cost-bar="c.cost">
        <rect x="0" y="0" :width="`${(bar * 100).toFixed(2)}%`" height="100%" rx="2" />
      </svg>
    </summary>
    <p class="kit-muted">{{ c.label }} means: {{ c.means }}.</p>
    <div v-if="c.teams.length" class="kit-list">
      <KitTeamRow :team="c.teams[0]!" :subject="subject" :cost="c.cost" :characters="characters" />
      <details v-if="c.teams.length > 1" class="kit-more" :data-test-kit-more-teams="c.cost">
        <summary>{{ c.teams.length - 1 }} more {{ c.teams.length === 2 ? "team" : "teams" }} at {{ c.label }}</summary>
        <div class="kit-list">
          <KitTeamRow v-for="(t, n) in c.teams.slice(1)" :key="n" :team="t" :subject="subject" :cost="c.cost" :characters="characters" />
        </div>
      </details>
    </div>
  </details>
</template>

<script setup lang="ts">
// Wuthering Tools+ — a resonator brief's best teams at one Team Cost: one line that opens (KitBriefView.vue shows the one
// that fits the account and the first of the others, and folds the rest away).
import KitTeamRow from "./KitTeamRow.vue";
import { dpsText, type teamsByCost } from "./kits";

defineProps<{
  c: ReturnType<typeof teamsByCost>[number];
  /** it stands open: the Team Cost the account's own team was read at */
  open: boolean;
  nearest: boolean;
  /** the best team's name */
  bestLabel: string;
  /** its DPS against the highest Team Cost's, 0 to 1 */
  bar: number;
  subject: string;
  /** the character store's records, as the team row takes them */
  characters: Record<string, any>;
}>();
</script>
