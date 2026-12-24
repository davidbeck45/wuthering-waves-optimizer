<template>
  <section aria-labelledby="mr-teams">
    <SectionHead id="mr-teams" title="Teams" :count="counts[filter] || null" :sub="teams.length ? 'Team damage per rotation. The bar shows who deals it.' : undefined">
      <template #actions>
        <RouterLink v-if="teams.length" :to="{ path: '/rankings', hash: rankingsMineHash() }" class="plus-btn plus-btn--ghost mr-open-mine" data-test-my-rankings-teams-open>Open Team rankings</RouterLink>
        <MyRankingsSwitch v-model="autoTeamBuffs" label="Team buffs from members" :running="running" data-test-auto-team-buffs />
        <SegControl v-if="teams.length" v-model="filter" label="Which teams" :options="filterOptions" />
      </template>
    </SectionHead>

    <!-- the list counts teams with a member who has no weapon (scored on the rest); the tiles and /account count only
         teams you can field, so the difference is said here -->
    <p v-if="unarmedCount" class="plus-section-sub mr-note" data-test-my-rankings-unarmed-count>
      {{ unarmedCount }} of these {{ unarmedCount === 1 ? "has a member" : "have a member" }} with no weapon yet, so you can't field {{ unarmedCount === 1 ? "it" : "them" }} as {{ unarmedCount === 1 ? "it stands" : "they stand" }}.
    </p>
    <EmptyState
      v-if="!teams.length && !pending"
      compact
      title="No team to rank yet"
      text="A team needs a rotation and all three members set up. Add one from Team rankings, then rank again."
      data-test-my-rankings-no-teams>
      <template #actions><RouterLink :to="{ path: '/rankings', hash: rankingsMineHash() }" class="plus-btn">Open Team rankings</RouterLink></template>
    </EmptyState>
    <div v-else class="plus-table-wrap">
      <table class="plus-table table--cards mr-teams" data-test-my-rankings-teams>
        <colgroup>
          <col class="mr-tcol-rank" />
          <col />
          <col class="mr-tcol-dmg" />
          <col class="mr-tcol-chev" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" class="mr-center"><span aria-hidden="true">#</span><span class="sr-only">Rank</span></th>
            <th scope="col">Team</th>
            <th scope="col" class="plus-table__num">{{ DMG_ROT_HEAD }}</th>
            <th scope="col"><span class="sr-only">Details</span></th>
          </tr>
        </thead>
        <tbody>
          <template v-for="(t, i) in visible" :key="t.id">
            <tr class="mr-trow plus-table__go" :class="{ 'mr-trow--open': open[t.id] }" :data-test-my-rankings-team="t.name" @click="onRowClick($event, t)">
              <td class="tcell--rank mr-center plus-num plus-muted">{{ i + 1 }}</td>
              <td class="tcell--team">
                <div class="mr-team">
                  <TeamFaces :ids="sharesOf(t).map((s) => s.id)" :size="34" :dots="false" :rings="sharesOf(t).map((s) => s.color)" aria-hidden="true" />
                  <div class="min-w-0 flex-1">
                    <RotationLine class="mr-team__name" :name="t.name" :source="t.source" :owned="owned" :note="t.others.length ? `best of ${t.others.length + 1}` : ''" />
                    <div v-if="t.unarmed.length" class="mr-team__notes">
                      <span class="plus-tag plus-tag--warn">No weapon: {{ t.unarmed.map((cid) => characterDisplayName(cid)).join(", ") }}</span>
                    </div>
                  </div>
                </div>
              </td>
              <td class="tcell--dmg plus-table__num">
                <span class="mr-tdmg__value">{{ fmtInt(t.avgDamage) }}</span>
                <span class="mr-stack" aria-hidden="true">
                  <span class="mr-stack__fill" :style="{ width: `${maxDamage > 0 ? Math.max(2, (t.avgDamage / maxDamage) * 100) : 0}%` }">
                    <span v-for="s in sharesOf(t)" :key="s.id" class="mr-stack__seg" :style="{ width: `${s.share * 100}%`, background: s.color }"></span>
                  </span>
                </span>
              </td>
              <td class="tcell--chev">
                <button type="button" class="mr-chev" :aria-expanded="!!open[t.id]" :aria-label="`${open[t.id] ? 'Hide' : 'Show'} details for ${t.name}`" :data-test-my-rankings-team-expand="t.name" @click.stop="toggle(t)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </button>
              </td>
            </tr>
            <tr v-if="open[t.id]" class="row--panel" :data-test-my-rankings-team-details="t.name">
              <td colspan="4" class="cell--panel">
                <div class="mr-panel">
                  <ul class="mr-shares">
                    <li v-for="s in sharesOf(t)" :key="s.id">
                      <span class="mr-shares__dot" :style="{ background: s.color }" aria-hidden="true"></span>
                      <span>{{ characterDisplayName(s.id) }}</span>
                      <span class="plus-num mr-shares__n">{{ fmtInt(s.value) }} <span class="plus-muted">{{ fmtPct(s.share, 0) }}</span></span>
                    </li>
                  </ul>
                  <!-- each member's Energy Regen against this team's need -->
                  <EnergyTeamChips :character-ids="t.characterIds" :name="t.name" />
                  <div v-if="t.others.length || t.duplicates.length" class="mr-others">
                    <p class="mr-others__title">Other rotations for these three</p>
                    <ul>
                      <li v-for="o in t.others" :key="o.id"><RotationLine :name="o.name" :source="o.source" :owned="owned" detail /><span class="plus-num">{{ fmtInt(o.avgDamage) }}</span></li>
                      <li v-for="o in t.duplicates" :key="o.id"><RotationLine :name="o.name" :source="o.source" :owned="owned" detail /><span class="plus-muted">the same damage</span></li>
                    </ul>
                  </div>
                  <div class="mr-panel__actions">
                    <RouterLink :to="buildTeamLink(t)" class="plus-btn" :data-test-my-rankings-team-build="t.name">Re-gear this team</RouterLink>
                    <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash(t.characterIds) }" class="plus-btn" :data-test-my-rankings-team-mine-link="t.name">Open in Team rankings</RouterLink>
                    <!-- a stock team has no saved team to share -->
                    <ShareButton v-if="t.source === 'yours'" :source="{ kind: 'team', teamId: t.id }" label="Share" />
                    <ExplainButton
                      :request="() => explainTeamRank(t, { rank: rows.indexOf(t) + 1, of: rows.length, page: 'my-rankings' })"
                      :what="`the team ${t.name}`"
                      :test-id="`my-rankings-team:${t.name}`"
                      label="Explain" />
                  </div>
                </div>
              </td>
            </tr>
          </template>
          <tr v-for="n in pending" :key="`tsk-${n}`" class="mr-trow" aria-hidden="true" data-test-my-rankings-team-skeleton>
            <td class="tcell--rank"></td>
            <td class="tcell--team">
              <div class="mr-team">
                <span class="plus-skel mr-tsk-face"></span>
                <div class="grid min-w-0 flex-1 gap-1.5"><span class="plus-skel mr-tsk" style="width: min(11rem, 100%)"></span><span class="plus-skel mr-tsk" style="width: min(5rem, 100%)"></span></div>
              </div>
            </td>
            <td class="tcell--dmg"><span class="plus-skel mr-tsk ml-auto" style="width: 5rem"></span></td>
            <td class="tcell--chev"></td>
          </tr>
        </tbody>
      </table>
    </div>

    <button v-if="filtered.length > LIMIT" type="button" class="plus-btn mr-more" data-test-my-rankings-teams-more @click="showAll = !showAll">
      {{ showAll ? `Show the top ${LIMIT}` : `Show all ${filtered.length} teams` }}
    </button>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the /my-rankings teams: portraits ringed in each member's colour, the team's damage as one bar split
// by member share (the team editor's colours), one row per trio with its best rotation on top (rows.ts foldTeams), the
// top 10 first. A row opens into who deals what, their Energy Regen, the other rotations and what to do with the team.
import { computed, ref } from "vue";
import EmptyState from "../ui/EmptyState.vue";
import SectionHead from "../ui/SectionHead.vue";
import SegControl from "../ui/SegControl.vue";
import TeamFaces from "../ui/TeamFaces.vue";
import MyRankingsSwitch from "./MyRankingsSwitch.vue";
import RotationLine from "./RotationLine.vue";
import { DMG_ROT_HEAD } from "../display/terms";
import { fmtInt, fmtPct } from "../display/format";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { characterDisplayName } from "../display/names";
import { rankingsMineHash } from "../account/accountState";
import { dedupeTeams, foldTeams, memberShares, type FoldedTeam, type MemberShare, type TeamRow } from "./rows";
import type { TeamRank } from "./rankRoster";
import EnergyTeamChips from "../energy/EnergyTeamChips.vue";
import ExplainButton from "../ai/explain/ExplainButton.vue";
import { explainTeamRank } from "../ai/explain/explainPayloads";
import ShareButton from "../share/ShareButton.vue";

const props = withDefaults(defineProps<{ teams: TeamRank[]; pending?: number; running?: boolean; owned?: string[] }>(), {
  pending: 0,
  running: false,
  owned: () => [],
});

const LIMIT = 10;
type Filter = "all" | "yours" | "presets";
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "yours", label: "Yours" },
  { id: "presets", label: "Ready-made" },
];
const filter = ref<Filter>("all");
const showAll = ref(false);

const ranked = computed<TeamRow[]>(() => dedupeTeams([...props.teams].sort((a, b) => b.avgDamage - a.avgDamage)));
const of = (f: Filter): FoldedTeam[] => foldTeams(ranked.value.filter((t) => f === "all" || (f === "yours") === (t.source === "yours")));
const rows = computed<FoldedTeam[]>(() => of("all"));
const filtered = computed(() => (filter.value === "all" ? rows.value : of(filter.value)));
const counts = computed<Record<Filter, number>>(() => ({ all: rows.value.length, yours: of("yours").length, presets: of("presets").length }));
const filterOptions = computed(() => FILTERS.map((f) => ({ value: f.id, label: f.label, count: counts.value[f.id], attrs: { "data-test-my-rankings-team-filter": f.id } })));
const unarmedCount = computed(() => filtered.value.filter((t) => t.unarmed.length).length);
const visible = computed(() => (showAll.value ? filtered.value : filtered.value.slice(0, LIMIT)));

const open = ref<Record<string, boolean>>({});
const toggle = (t: FoldedTeam): void => {
  open.value = { ...open.value, [t.id]: !open.value[t.id] };
};
function onRowClick(event: MouseEvent, t: FoldedTeam): void {
  if ((event.target as Element | null)?.closest("a, button, input, select, label, summary, dialog")) return;
  if (window.getSelection?.()?.toString()) return; // selecting a number to copy it
  toggle(t);
}
const maxDamage = computed(() => Math.max(0, rows.value[0]?.avgDamage ?? 0));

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

<style scoped>
/* on a wide screen the "Saved teams ready" tile opens Team rankings */
@media (min-width: 768px) {
  .mr-open-mine {
    display: none;
  }
}
.mr-teams {
  table-layout: fixed;
}
.mr-center {
  text-align: center;
}
.mr-tcol-rank {
  width: 3.25rem;
}
.mr-tcol-dmg {
  width: 20rem;
}
.mr-tcol-chev {
  width: 3.25rem;
}
/* by the page's width (the `mr` container on .my-rankings), so the docked assistant narrows it like a tablet would */
@container mr (width < 61rem) {
  .mr-tcol-dmg {
    width: 13rem;
  }
}
.mr-note {
  margin-bottom: 0.5rem;
}
.mr-trow--open,
.mr-trow--open:hover {
  background: oklch(var(--bc) / 0.05);
}
.mr-team {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-width: 0;
}
.mr-team__name :deep(.mr-rot__title) {
  font-size: var(--plus-fs-body);
  font-weight: 600;
}
.mr-team__notes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin-top: 0.2rem;
}
.mr-tdmg__value {
  font-size: var(--plus-fs-body);
  font-weight: 700;
}
.mr-stack {
  display: block;
  height: 0.4rem;
  margin-top: 0.3rem;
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
.mr-chev {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--plus-r-control);
  color: oklch(var(--bc) / 0.7);
}
.mr-chev:hover {
  background: oklch(var(--bc) / 0.08);
}
.mr-chev:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.mr-chev svg {
  transition: transform 0.15s ease;
}
.mr-trow--open .mr-chev svg {
  transform: rotate(180deg);
}
.mr-teams > tbody > .row--panel > .cell--panel {
  padding: 0 0.75rem 0.75rem;
  border-top: 0;
  background: oklch(var(--bc) / 0.05);
}
.mr-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--plus-gap-block);
  padding: 0.9rem;
  border-radius: var(--plus-r-card);
  background: oklch(var(--b1));
}
.mr-panel__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.mr-shares {
  display: grid;
  gap: 0.3rem;
  max-width: 28rem;
  font-size: var(--plus-fs-small);
}
.mr-shares > li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.mr-shares__dot {
  flex: none;
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 9999px;
}
.mr-shares__n {
  margin-left: auto;
  font-weight: 600;
}
.mr-others {
  max-width: 44rem;
  font-size: var(--plus-fs-small);
}
.mr-others__title {
  margin-bottom: 0.3rem;
  font-weight: 650;
}
.mr-others li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.35rem 0;
  border-top: 1px solid oklch(var(--bc) / 0.08);
}
.mr-tsk {
  display: block;
  height: 0.7rem;
  border-radius: 0.3rem;
}
.mr-tsk-face {
  display: block;
  flex: none;
  width: 80px;
  height: 34px;
  border-radius: 9999px;
}
.mr-more {
  margin-top: 0.6rem;
}
@media (max-width: 767px) {
  .mr-teams > tbody > .mr-trow {
    display: grid;
    grid-template-columns: 1.3rem minmax(0, 1fr) 1.6rem;
    align-items: center;
    column-gap: 0.45rem;
    row-gap: 0.35rem;
    padding: 0.6rem 0.5rem 0.6rem 0.6rem;
  }
  .mr-teams > tbody > .mr-trow > td {
    padding: 0;
    border: 0;
  }
  .tcell--rank,
  .tcell--chev {
    grid-row: 1 / 3;
  }
  .tcell--rank {
    grid-column: 1;
  }
  .tcell--team {
    grid-column: 2;
    grid-row: 1;
    min-width: 0;
  }
  /* the bar takes what the number leaves */
  .tcell--dmg {
    display: flex;
    grid-column: 2;
    grid-row: 2;
    align-items: center;
    gap: 0.6rem;
    min-width: 0;
  }
  .mr-stack {
    order: -1;
    flex: 1 1 0;
    margin: 0;
  }
  .tcell--chev {
    grid-column: 3;
  }
  .mr-chev {
    position: relative;
    width: 1.6rem;
  }
  .mr-chev::after {
    content: "";
    position: absolute;
    inset: 50% -0.5rem auto auto;
    width: var(--plus-tap);
    height: var(--plus-tap);
    transform: translateY(-50%);
  }
  .mr-teams > tbody > .row--panel {
    padding: 0;
  }
  .mr-teams > tbody > .row--panel > .cell--panel {
    flex: 1 1 100%;
    min-width: 0;
    padding: 0 0.4rem 0.5rem;
  }
  .mr-panel {
    padding: 0.75rem;
  }
  /* three names fit beside the faces at the small size; where the rotation comes from keeps to one line */
  .mr-team__name :deep(.mr-rot__text) {
    font-size: var(--plus-fs-small);
  }
  .mr-team__name :deep(.mr-rot__sub) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
@media (max-width: 379px) {
  .mr-teams > tbody > .mr-trow {
    grid-template-columns: 1.1rem minmax(0, 1fr) 1.3rem;
    column-gap: 0.3rem;
    padding-inline: 0.35rem 0.3rem;
  }
  .mr-chev {
    width: 1.3rem;
  }
  .tcell--dmg {
    gap: 0.45rem;
  }
}
</style>
