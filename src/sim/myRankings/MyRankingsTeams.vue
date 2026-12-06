<template>
  <section class="mr-teams-section">
    <div class="mr-section-head">
      <h2 class="mr-h2">
        Teams
        <span v-if="rows.length" class="mr-count">{{ rows.length }}</span>
      </h2>
      <div v-if="teams.length" class="mr-seg" role="group" aria-label="Which teams">
        <button
          v-for="f in FILTERS"
          :key="f.id"
          type="button"
          class="mr-seg__btn"
          :class="{ 'mr-seg__btn--on': filter === f.id }"
          :aria-pressed="filter === f.id"
          :data-test-my-rankings-team-filter="f.id"
          @click="filter = f.id">
          {{ f.label }} <span class="mr-seg__n">{{ counts[f.id] }}</span>
        </button>
      </div>
    </div>

    <!-- the list counts teams with a member who has no weapon (scored on the rest); the KPIs and /account count only
         teams you can field, so the difference is said here -->
    <p v-if="unarmedCount" class="mr-note" data-test-my-rankings-unarmed-count>
      {{ unarmedCount }} of these {{ unarmedCount === 1 ? "includes a member" : "include a member" }} with no weapon yet (marked "no weapon"), so
      you can't field {{ unarmedCount === 1 ? "it" : "them" }} as {{ unarmedCount === 1 ? "it stands" : "they stand" }}.
    </p>
    <p v-if="!teams.length && !pending" class="mr-note" data-test-my-rankings-no-teams>
      No team to rank yet: a team needs actions and all three members present in your data. Import one from the
      wuwa_calc rankings page or Teams › List Presets, then recompute.
    </p>
    <table v-else class="table table--cards mr-teams" data-test-my-rankings-teams>
      <colgroup>
        <col class="mr-tcol-rank" />
        <col />
        <col class="mr-tcol-dmg" />
        <col class="mr-tcol-link" />
      </colgroup>
      <thead>
        <tr>
          <th class="text-center">#</th>
          <th>Team</th>
          <th class="text-right" title="average damage per rotation, every member's share in their colour">Team avg DMG / rotation</th>
          <th><span class="sr-only">Rankings</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(t, i) in visible" :key="t.id" class="mr-trow" :data-test-my-rankings-team="t.name">
          <td class="tcell--rank"><span class="mr-trank">{{ i + 1 }}</span></td>
          <td class="tcell--team">
            <div class="mr-team">
              <div class="mr-trio">
                <CharacterAvatar
                  v-for="s in sharesOf(t)"
                  :id="s.id"
                  :key="s.id"
                  :size="34"
                  :ring="s.color"
                  :title="`${characterDisplayName(s.id)}: ${fmt(s.value)} (${Math.round(s.share * 100)}%)`" />
              </div>
              <div class="min-w-0 flex-1">
                <PresetNameLabel :name="t.name" :source="t.source" :owned="owned" :max-chips="2" />
                <div v-if="t.duplicates.length || t.unarmed.length" class="mr-team__notes">
                  <span v-if="t.duplicates.length" class="mr-team__dup" :title="`Same three members, same damage:\n${t.duplicates.map((d) => d.name).join('\n')}`">
                    +{{ t.duplicates.length }} identical {{ t.duplicates.length === 1 ? "preset" : "presets" }}
                  </span>
                  <span v-if="t.unarmed.length" class="text-warning">no weapon: {{ t.unarmed.map((cid) => characterDisplayName(cid)).join(", ") }}</span>
                </div>
                <!-- Wuthering Tools+ energy check: each member's ER against this team's wuwa_calc need -->
                <EnergyTeamChips :character-ids="t.characterIds" :name="t.name" class="mt-1" />
              </div>
            </div>
          </td>
          <td class="tcell--dmg">
            <div class="mr-tdmg">
              <span class="mr-tdmg__value">{{ fmt(t.avgDamage) }}<span class="mr-tdmg__unit md:hidden"> team avg DMG / rotation</span></span>
              <span class="mr-stack" aria-hidden="true">
                <span class="mr-stack__fill" :style="{ width: `${maxDamage > 0 ? Math.max(2, (t.avgDamage / maxDamage) * 100) : 0}%` }">
                  <span
                    v-for="s in sharesOf(t)"
                    :key="s.id"
                    class="mr-stack__seg"
                    :style="{ width: `${s.share * 100}%`, background: s.color }"
                    :title="`${characterDisplayName(s.id)}: ${fmt(s.value)} (${Math.round(s.share * 100)}%)`"></span>
                </span>
              </span>
            </div>
          </td>
          <td class="tcell--link">
            <!-- Wuthering Tools+: ask Claude about this team; share a saved team as a card / link (a preset row has no
                 saved team to share) -->
            <ExplainButton
              :request="() => explainTeamRank(t, { rank: rows.indexOf(t) + 1, of: rows.length, page: 'my-rankings' })"
              :what="`the team ${t.name}`"
              :test-id="`my-rankings-team:${t.name}`"
              phone-label
              label="Explain" />
            <ShareButton v-if="t.source === 'yours'" :source="{ kind: 'team', teamId: t.id }" variant="ghost" phone-label label="Share" />
            <!-- Wuthering Tools+ build-my-team: re-gear this team from the echo inventory -->
            <RouterLink
              :to="buildTeamLink(t)"
              class="btn btn-ghost btn-sm btn-square"
              title="Build my team: re-gear these three from your echoes"
              :aria-label="`Build ${t.name} from your echoes`"
              :data-test-my-rankings-team-build="t.name">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" stroke-linejoin="round" /></svg>
            </RouterLink>
            <RouterLink
              :to="{ path: '/rankings', hash: rankingsMineHash(t.characterIds) }"
              class="btn btn-ghost btn-sm btn-square"
              title="wuwa_calc's teams with these three, at your account's sequences and weapons"
              :aria-label="`wuwa_calc rankings for ${t.name}`"
              :data-test-my-rankings-team-mine-link="t.name">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </RouterLink>
          </td>
        </tr>
        <tr v-for="n in pending" :key="`tsk-${n}`" class="mr-trow" aria-hidden="true" data-test-my-rankings-team-skeleton>
          <td class="tcell--rank"><span class="skeleton block mx-auto" style="width: 1.3rem; height: 1.3rem; border-radius: 0.4rem"></span></td>
          <td class="tcell--team">
            <div class="mr-team">
              <div class="mr-trio"><span v-for="k in 3" :key="k" class="skeleton block rounded-full" style="width: 34px; height: 34px"></span></div>
              <!-- min(…, 100%) and min-w-0: at 130 % text an 11 rem bar is 229 px, which beside three avatars pushed a
                   412 px phone page to 418 px while the teams were still scoring -->
              <div class="grid min-w-0 flex-1 gap-1.5"><span class="skeleton block h-3 rounded" style="width: min(11rem, 100%)"></span><span class="skeleton block h-2 rounded" style="width: min(5rem, 100%)"></span></div>
            </div>
          </td>
          <td class="tcell--dmg"><div class="mr-tdmg min-w-0"><span class="skeleton block h-3 rounded ml-auto" style="width: min(5.5rem, 100%)"></span><span class="skeleton block h-2 rounded"></span></div></td>
          <td class="tcell--link"></td>
        </tr>
      </tbody>
    </table>

    <div v-if="filtered.length > LIMIT || teamsSkipped" class="mr-teams-foot">
      <button v-if="filtered.length > LIMIT" type="button" class="btn btn-sm btn-ghost" data-test-my-rankings-teams-more @click="showAll = !showAll">
        {{ showAll ? `Show the top ${LIMIT}` : `Show all ${filtered.length} teams` }}
      </button>
      <span v-if="teamsSkipped" class="text-xs opacity-60">{{ teamsSkipped }} team{{ teamsSkipped === 1 ? "" : "s" }} skipped (no actions, or a member not set up).</span>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the /my-rankings teams table: three portraits side by side ringed in each member's colour,
// the name as title + chips, the team's damage as one bar split by member share (the team editor's colours),
// identical rows (a saved team and the stock preset it came from) folded together, top 10 first.
import { computed, ref } from "vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import PresetNameLabel from "../display/PresetNameLabel.vue";
import { characterDisplayName } from "../display/names";
import { rankingsMineHash } from "../account/accountState";
import { dedupeTeams, memberShares, type MemberShare, type TeamRow } from "./rows";
import type { TeamRank } from "./rankRoster";
import { fmt } from "./format";
import EnergyTeamChips from "../energy/EnergyTeamChips.vue";
import ExplainButton from "../ai/explain/ExplainButton.vue";
import { explainTeamRank } from "../ai/explain/explainPayloads";
import ShareButton from "../share/ShareButton.vue";

const props = withDefaults(defineProps<{ teams: TeamRank[]; pending?: number; teamsSkipped?: number; owned?: string[] }>(), {
  pending: 0,
  teamsSkipped: 0,
  owned: () => [],
});

const LIMIT = 10;
type Filter = "all" | "yours" | "presets";
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "yours", label: "Yours" },
  { id: "presets", label: "Presets" },
];
const filter = ref<Filter>("all");
const showAll = ref(false);

const rows = computed<TeamRow[]>(() => dedupeTeams([...props.teams].sort((a, b) => b.avgDamage - a.avgDamage)));
const counts = computed<Record<Filter, number>>(() => ({
  all: rows.value.length,
  yours: rows.value.filter((t) => t.source === "yours").length,
  presets: rows.value.filter((t) => t.source !== "yours").length,
}));
const unarmedCount = computed(() => filtered.value.filter((t) => t.unarmed.length).length);
const filtered = computed(() => rows.value.filter((t) => filter.value === "all" || (filter.value === "yours" ? t.source === "yours" : t.source !== "yours")));
const visible = computed(() => (showAll.value ? filtered.value : filtered.value.slice(0, LIMIT)));
const maxDamage = computed(() => Math.max(0, ...rows.value.map((t) => t.avgDamage)));

/** /build-team for this row: the saved team itself, or a preset's three members (the page uses a saved team of the
 *  same three when there is one). */
function buildTeamLink(t: TeamRow): { path: string; query: Record<string, string> } {
  return t.source === "yours" ? { path: "/build-team", query: { team: t.id } } : { path: "/build-team", query: { members: t.characterIds.join(",") } };
}

const shareCache = new WeakMap<object, MemberShare[]>();
function sharesOf(t: TeamRow): MemberShare[] {
  let s = shareCache.get(t);
  if (!s) {
    s = memberShares(t);
    shareCache.set(t, s);
  }
  return s;
}
</script>

<style scoped lang="scss">
.mr-teams {
  table-layout: fixed;
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
}
.mr-tcol-rank {
  width: 3rem;
}
.mr-tcol-dmg {
  width: 20rem;
}
.mr-tcol-link {
  width: 9.5rem;
}
.tcell--link {
  white-space: nowrap;
  text-align: right;
}
/* by the page's width (the `mr` container on .my-rankings), so the docked assistant narrows it like a tablet would */
@container mr (width < 61rem) {
  .mr-tcol-dmg {
    width: 14rem;
  }
}
/* a tablet (under the phone header) or a page beside the docked assistant: the team cell is about 300 px, and beside the
   three portraits the members' ER chips ("ER 110.8 % · need 115.2 % · 4.4 short") ran over the damage figure and its
   bar (2026-11-02 desktop audit, D6). When the name column would be under 12 rem it goes under the portraits and takes
   the cell's width. Phones are cards (below 768 px). */
@media (min-width: 768px) {
  .mr-team {
    flex-wrap: wrap;
    row-gap: 0.4rem;
  }
  .mr-team > .min-w-0 {
    flex: 1 1 12rem;
  }
}
.mr-teams thead th {
  font-size: 0.65rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: oklch(var(--bc) / 0.55);
  padding: 0.5rem 0.6rem;
  border-bottom: 1px solid oklch(var(--bc) / 0.1);
}
.mr-trow > td {
  padding: 0.5rem 0.6rem;
  vertical-align: middle;
  border-bottom: 1px solid oklch(var(--bc) / 0.06);
}
.mr-trow:hover > td {
  background: oklch(var(--bc) / 0.03);
}
.tcell--rank {
  text-align: center;
}
.mr-trank {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.75rem;
  font-weight: 700;
  color: oklch(var(--bc) / 0.5);
}
.mr-team {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-width: 0;
  font-size: 0.88rem;
}
.mr-trio {
  display: flex;
  gap: 0.4rem;
  flex-shrink: 0;
  padding: 2px;
}
.mr-team__notes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-top: 0.15rem;
  font-size: 0.7rem;
}
.mr-team__dup {
  opacity: 0.55;
  cursor: help;
  text-decoration: underline dotted;
  text-underline-offset: 2px;
}
.mr-tdmg {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.mr-tdmg__value {
  text-align: right;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  font-size: 0.92rem;
}
.mr-stack {
  display: block;
  height: 0.4rem;
  border-radius: 9999px;
  overflow: hidden;
  background: oklch(var(--bc) / 0.08);
}
.mr-stack__fill {
  display: flex;
  height: 100%;
  border-radius: 9999px;
  overflow: hidden;
}
.mr-stack__seg {
  display: block;
  height: 100%;
}
.mr-stack__seg + .mr-stack__seg {
  box-shadow: inset 1px 0 0 oklch(var(--b1) / 0.6);
}
.mr-teams-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.5rem;
}
@media (max-width: 767px) {
  .mr-teams {
    table-layout: auto;
  }
  .mr-teams .mr-trow {
    padding: 0.65rem 0.35rem;
    column-gap: 0.55rem;
    row-gap: 0.45rem;
  }
  .mr-trow > td {
    padding: 0;
    border: 0;
  }
  .tcell--rank {
    order: 0;
    flex: 0 0 1.35rem;
  }
  .tcell--team {
    order: 0;
    flex: 1 1 calc(100% - 2.5rem);
    min-width: 0;
  }
  .mr-team {
    align-items: flex-start;
    gap: 0.55rem;
  }
  .mr-trio {
    gap: 0.2rem;
  }
  .mr-trio :deep(.wt-avatar) {
    width: 28px !important;
    height: 28px !important;
  }
  /* the name may take two lines here rather than lose its teammates to an ellipsis */
  .mr-team :deep(.wt-preset__text) {
    white-space: normal;
  }
  /* and a chip may wrap too: at 160 % text "supports S1R1 / S6R1" ran 59 px past a 360 px screen */
  .mr-team :deep(.wt-chip) {
    height: auto;
    min-height: 1.1rem;
    max-width: 100%;
    white-space: normal;
  }
  /* line 1 is the team's (portraits, name, chips); line 2 the bar, the number and the link */
  .tcell--link {
    order: 2;
    flex: 0 0 auto;
  }
  .mr-trow > td.tcell--dmg {
    order: 1;
    flex: 1 0 calc(100% - 3.2rem);
    min-width: 0;
    padding-left: 1.9rem;
  }
  .tcell--link .btn {
    height: 2rem;
    min-height: 2rem;
  }
  .tcell--link .btn-square {
    width: 2rem;
  }
  /* line 3: the row's actions, words first (Explain, Share), then the two icon links. The whole row wide and wrapping:
     at its content width the four buttons ran 21 px past a 360 px phone at 130 % text */
  .mr-trow > td.tcell--link {
    flex: 1 1 100%;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
    padding-left: 1.9rem;
    text-align: left;
  }
  /* the number and its unit on one line, the member-share bar under them: beside a number with its unit (350 px at
     130 % text in a 327 px cell) the bar got 0 px. The unit is body text, and the number may wrap before it would
     spill out of the cell */
  .mr-tdmg {
    flex-direction: row-reverse;
    flex-wrap: wrap;
    align-items: center;
    row-gap: 0.3rem;
    column-gap: 0.6rem;
  }
  .mr-tdmg__value {
    flex: 0 1 auto;
    min-width: 0;
    font-size: 0.85rem;
  }
  .mr-tdmg__unit {
    font-family: "Figtree", sans-serif;
    font-weight: 400;
    font-size: 0.75rem;
    opacity: 0.7;
  }
  .mr-stack {
    flex: 1 1 100%;
  }
}
</style>
